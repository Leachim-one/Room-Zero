import {
  WORLD_STANDARDS_REFERENCES,
  BUILD_RUBRIC_CRITERIA,
  STAGE_TIER_BUILD_CHECKLISTS,
  BEGINNER_STEP_BY_STEP_GUIDE,
} from '../config/csBuildStandards.js';
import { ensureUserStagesInitialized } from './csStageCatalog.service.js';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { ApiError } from '../utils/ApiError.js';

export function parseGithubOwnerRepo(repoUrl = '') {
  const raw = String(repoUrl || '').trim();
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    return null;
  }
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    return null;
  }
  return { owner, repo, htmlUrl: `https://github.com/${owner}/${repo}` };
}

/**
 * Deterministic 0-100 world-standard rubric scorer from inspected evidence flags.
 */
export function scoreBuildEvidenceWithRubric(evidence = {}) {
  const readmeChars = Number(evidence.readmeLength || 0);
  const hasSetupInstructions = Boolean(evidence.hasSetupInstructions);
  const hasTests = Boolean(evidence.hasTests);
  const hasCi = Boolean(evidence.hasCi);
  const hasGitignore = Boolean(evidence.hasGitignore);
  const hasCommittedEnvLeak = Boolean(evidence.hasCommittedEnvLeak);
  const commitCount = Number(evidence.commitCount || 0);
  const cleanCommitMessages = Boolean(evidence.cleanCommitMessages);
  const hasLiveDemo = Boolean(evidence.hasLiveDemo);
  const hasSecurityOrA11yNotes = Boolean(evidence.hasSecurityOrA11yNotes);

  const checks = [
    {
      key: 'readme_docs',
      label: BUILD_RUBRIC_CRITERIA[0].label,
      weight: 20,
      passed: readmeChars >= 250 && hasSetupInstructions,
      earnedPoints:
        readmeChars >= 250 && hasSetupInstructions ? 20 : readmeChars >= 100 ? 10 : 0,
      note:
        readmeChars >= 250 && hasSetupInstructions
          ? `README verified (${readmeChars} chars) with setup/usage notes.`
          : 'Expand README with problem overview, tech stack, and exact run/test setup steps.',
    },
    {
      key: 'automated_tests',
      label: BUILD_RUBRIC_CRITERIA[1].label,
      weight: 20,
      passed: hasTests,
      earnedPoints: hasTests ? 20 : 0,
      note: hasTests
        ? 'Automated test folder or test script detected.'
        : 'Add a deterministic unit/integration test suite (e.g. node --test or Vitest/Playwright).',
    },
    {
      key: 'ci_pipeline',
      label: BUILD_RUBRIC_CRITERIA[2].label,
      weight: 15,
      passed: hasCi,
      earnedPoints: hasCi ? 15 : 0,
      note: hasCi
        ? 'CI workflow configuration (.github/workflows) detected.'
        : 'Add a lightweight .github/workflows/ci.yml running build & tests on push.',
    },
    {
      key: 'git_hygiene_secrets',
      label: BUILD_RUBRIC_CRITERIA[3].label,
      weight: 15,
      passed: !hasCommittedEnvLeak && hasGitignore && commitCount >= 3 && cleanCommitMessages,
      earnedPoints: hasCommittedEnvLeak
        ? 0
        : (hasGitignore ? 6 : 0) + (commitCount >= 3 ? 5 : commitCount >= 1 ? 2 : 0) + (cleanCommitMessages ? 4 : 0),
      note: hasCommittedEnvLeak
        ? 'SECURITY ISSUE: .env appears committed in repository root — rotate secrets and gitignore .env immediately.'
        : commitCount >= 3 && hasGitignore
        ? `Clean history (${commitCount} recent commits inspected) + .gitignore present.`
        : 'Ensure .gitignore ignores .env/node_modules and commit clean descriptive milestones.',
    },
    {
      key: 'live_demo_proof',
      label: BUILD_RUBRIC_CRITERIA[4].label,
      weight: 15,
      passed: hasLiveDemo,
      earnedPoints: hasLiveDemo ? 15 : 0,
      note: hasLiveDemo
        ? 'Public live demo / homepage link configured.'
        : 'Deploy a live working preview (Vercel / Render / GitHub Pages) and link it in repo description.',
    },
    {
      key: 'security_accessibility',
      label: BUILD_RUBRIC_CRITERIA[5].label,
      weight: 15,
      passed: !hasCommittedEnvLeak && hasSecurityOrA11yNotes,
      earnedPoints: !hasCommittedEnvLeak ? (hasSecurityOrA11yNotes ? 15 : 8) : 0,
      note: hasSecurityOrA11yNotes
        ? 'Validation / schema / environment template (.env.example) or responsiveness notes present.'
        : 'Add .env.example (without values) and explicit input validation / WCAG 390px responsiveness notes.',
    },
  ];

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      checks.reduce((acc, item) => acc + Number(item.earnedPoints || 0), 0)
    )
  );

  const band =
    totalScore >= 75
      ? 'Portfolio-Ready'
      : totalScore >= 50
      ? 'Approaching Standard'
      : 'Needs Foundation Work';

  const topGaps = checks
    .filter((c) => !c.passed)
    .sort((a, b) => {
      const aSec = hasCommittedEnvLeak && a.key === 'git_hygiene_secrets' ? 1 : 0;
      const bSec = hasCommittedEnvLeak && b.key === 'git_hygiene_secrets' ? 1 : 0;
      return bSec - aSec;
    })
    .slice(0, 3)
    .map((c) => `${c.label}: ${c.note}`);

  return {
    totalScore,
    band,
    checks,
    topGaps,
  };
}

/**
 * Inspects a public GitHub repository URL via GitHub REST API (mockable fetchImpl, rate-limit safe).
 */
export async function inspectGithubRepository(repoUrl, { fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const parsed = parseGithubOwnerRepo(repoUrl);
  if (!parsed) {
    throw ApiError.badRequest('Provide a valid public https://github.com/owner/repo URL.');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'RoomZero-BuildInspector/1.0',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const fetchJson = async (url) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, { headers, signal: ctrl.signal });
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return { ok: false, status: 0, error: err?.message || 'network_error', data: null };
    } finally {
      clearTimeout(timer);
    }
  };

  const apiRoot = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
  const repoRes = await fetchJson(apiRoot);
  if (!repoRes.ok) {
    const rateLimited = repoRes.status === 403 || repoRes.status === 429;
    return {
      repoUrl: parsed.htmlUrl,
      inspected: false,
      reason: rateLimited
        ? 'GitHub API rate limit reached temporarily — try again shortly or submit manual evidence.'
        : repoRes.status === 404
        ? 'Repository was not found publicly (404). Make sure it exists and is set to Public.'
        : 'Could not reach GitHub API right now; local checklist guidance remains available below.',
      rubric: scoreBuildEvidenceWithRubric({}),
    };
  }

  const repoMeta = repoRes.data || {};
  const [readmeRes, contentsRes, commitsRes, languagesRes, workflowsRes] = await Promise.all([
    fetchJson(`${apiRoot}/readme`),
    fetchJson(`${apiRoot}/contents`),
    fetchJson(`${apiRoot}/commits?per_page=10`),
    fetchJson(`${apiRoot}/languages`),
    fetchJson(`${apiRoot}/contents/.github/workflows`),
  ]);

  let readmeText = '';
  if (readmeRes.ok && readmeRes.data?.content) {
    try {
      readmeText = Buffer.from(readmeRes.data.content, readmeRes.data.encoding || 'base64').toString('utf8');
    } catch {
      readmeText = '';
    }
  }

  const rootItems = Array.isArray(contentsRes.data) ? contentsRes.data : [];
  const rootNames = new Set(rootItems.map((f) => String(f?.name || '').toLowerCase()));

  const hasTests =
    rootNames.has('test') ||
    rootNames.has('tests') ||
    rootNames.has('__tests__') ||
    rootItems.some((f) => /\.test\.(js|ts|jsx|tsx|mjs)$/i.test(String(f?.name || '')));
  const hasCi =
    workflowsRes.ok &&
    Array.isArray(workflowsRes.data) &&
    workflowsRes.data.some((f) => /\.ya?ml$/i.test(String(f?.name || '')));
  const hasGitignore = rootNames.has('.gitignore');
  const hasCommittedEnvLeak = rootNames.has('.env');
  const hasEnvExample = rootNames.has('.env.example') || rootNames.has('server');

  const commits = Array.isArray(commitsRes.data) ? commitsRes.data : [];
  const meaningfulCommitCount = commits.filter((c) => {
    const msg = String(c?.commit?.message || '').trim();
    return msg.length >= 8 && !/^(wip|fix|update|test|\.+)$/i.test(msg);
  }).length;

  const languages = languagesRes.ok && languagesRes.data ? Object.keys(languagesRes.data) : [];
  const liveUrl = String(repoMeta.homepage || '').trim();

  const evidence = {
    readmeLength: readmeText.length,
    hasSetupInstructions: /\b(install|npm\s+install|npm\s+start|setup|usage|getting\s+started)\b/i.test(readmeText),
    hasTests,
    hasCi,
    hasGitignore,
    hasCommittedEnvLeak,
    commitCount: commits.length,
    cleanCommitMessages: commits.length > 0 && meaningfulCommitCount >= Math.min(2, commits.length),
    hasLiveDemo: /^https?:\/\/.+/i.test(liveUrl),
    hasSecurityOrA11yNotes:
      hasEnvExample || /\b(security|env|validation|accessibility|wcag|responsive|mobile)\b/i.test(readmeText),
  };

  const rubric = scoreBuildEvidenceWithRubric(evidence);

  return {
    repoUrl: parsed.htmlUrl,
    inspected: true,
    inspectedAt: new Date().toISOString(),
    repoSummary: {
      fullName: repoMeta.full_name || `${parsed.owner}/${parsed.repo}`,
      description: repoMeta.description || '',
      defaultBranch: repoMeta.default_branch || 'main',
      stars: Number(repoMeta.stargazers_count || 0),
      languages,
      liveDemoUrl: liveUrl || null,
      license: repoMeta.license?.spdx_id || null,
      recentCommitsInspected: commits.length,
    },
    evidence,
    rubric,
  };
}

/**
 * Returns authoritative Build Standards, per-stage tier checklists, beginner guide, and live Portfolio-Readiness Meter.
 */
export async function getBuildStandardsAndReadiness(userId, timezone = 'Africa/Lagos') {
  const [{ stageDocs }, reviews] = await Promise.all([
    ensureUserStagesInitialized(userId, timezone),
    CsPortfolioReview.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const completedStages = stageDocs.filter((s) =>
    ['completed', 'passed', 'tested_out'].includes(s.status)
  ).length;
  const activeStage =
    stageDocs.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stageDocs[0];
  const currentStageOrder = Number(activeStage?.order || 1);

  const currentTier =
    STAGE_TIER_BUILD_CHECKLISTS.find(
      (t) => currentStageOrder >= t.minStageOrder && currentStageOrder <= t.maxStageOrder
    ) || STAGE_TIER_BUILD_CHECKLISTS[0];

  const totalStages = Math.max(1, stageDocs.length);
  const stageFraction = completedStages / totalStages;
  const passedReviews = reviews.filter((r) => r.isGoodYet === true).length;
  const targetBuilds = 5;
  const buildFraction = Math.min(1, passedReviews / targetBuilds);

  // Readiness Meter blends curriculum foundations (55%) + portfolio-ready verified builds (45%)
  const readinessPct = Math.round(stageFraction * 55 + buildFraction * 45);
  const readinessBand =
    readinessPct >= 75
      ? 'Job / Client Portfolio Ready'
      : readinessPct >= 40
      ? 'Building Momentum'
      : 'Foundations First (Cross Early JS Stages)';

  return {
    readinessMeter: {
      readinessPct,
      readinessBand,
      completedStages,
      totalStages,
      currentStageOrder,
      currentStageTitle: activeStage?.title || 'JavaScript Basics I',
      verifiedBuildsCount: passedReviews,
      targetBuildsCount: targetBuilds,
    },
    currentTier,
    allTiers: STAGE_TIER_BUILD_CHECKLISTS,
    rubricCriteria: BUILD_RUBRIC_CRITERIA,
    beginnerGuide: BEGINNER_STEP_BY_STEP_GUIDE,
    standardsReferences: WORLD_STANDARDS_REFERENCES,
  };
}
