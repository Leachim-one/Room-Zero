import { z } from 'zod';
import { CsPortfolioReview } from '../models/CsPortfolioReview.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { resolveUserPortfolioStandard } from '../config/csPortfolioStandard.js';
import {
  decryptSecretToken,
  scanTextForExposedSecrets,
} from './csBuildVerification.service.js';
import { safeFetchPortfolioUrl } from './auditFetcher.service.js';
import { callGroqJson } from './groqService.js';
import { safeRecordProgressEvent, toLocalDateString } from './progressEvents.service.js';

const RESERVED_GITHUB_PATHS = new Set([
  'settings',
  'explore',
  'notifications',
  'login',
  'signup',
  'join',
  'marketplace',
  'topics',
  'orgs',
  'features',
  'pricing',
  'about',
  'issues',
  'pulls',
  'search',
  'sponsors',
  'enterprise',
  'team',
  'security',
  'collections',
  'solutions',
  'trending',
]);

const GENERIC_COMMIT_RE =
  /^(update|fix|wip|test|init|initial commit|changes|commit|misc|asdf|stuff|save|\.+)$/i;

const rubricLlmSchema = z.object({
  rubricNarrative: z.string().min(20).max(900),
  whatsGood: z.array(z.string().min(4)).max(5).optional(),
  whatsMissing: z.array(z.string().min(4)).max(6).optional(),
  nextThreeActions: z.array(z.string().min(6)).min(1).max(3).optional(),
});

/**
 * Parses either https://github.com/<username> (profile) or https://github.com/<owner>/<repo> (repo).
 */
export function parseGithubTargetUrl(rawUrl = '') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;

  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!['github.com', 'www.github.com'].includes(host)) {
    return null;
  }

  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) return null;

  const owner = segments[0];
  if (
    RESERVED_GITHUB_PATHS.has(owner.toLowerCase()) ||
    !/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(owner)
  ) {
    return null;
  }

  if (segments.length === 1) {
    return {
      targetType: 'profile',
      username: owner,
      owner,
      repo: null,
      fullName: owner,
    };
  }

  const repo = segments[1].replace(/\.git$/i, '');
  if (!repo || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) {
    return null;
  }

  return {
    targetType: 'repo',
    username: owner,
    owner,
    repo,
    fullName: `${owner}/${repo}`,
  };
}

async function inspectSingleGithubRepo({ owner, repo, headers, fetchFn }) {
  const fullName = `${owner}/${repo}`;
  const repoResp = await fetchFn(`https://api.github.com/repos/${fullName}`, {
    headers,
    signal: AbortSignal.timeout(8000),
  });

  if (!repoResp.ok) {
    const reason =
      repoResp.status === 404
        ? `Repository "${fullName}" was not found or is private (connect a read-only GitHub PAT in Preferences for private repos).`
        : repoResp.status === 403 || repoResp.status === 429
        ? `GitHub API rate limit reached (HTTP ${repoResp.status}). Retry shortly or add a GitHub PAT.`
        : `GitHub API returned HTTP ${repoResp.status} for "${fullName}".`;
    return {
      attempted: true,
      accessible: false,
      httpStatus: repoResp.status,
      repoFullName: fullName,
      reason,
      languages: {},
      commitsChecked: 0,
      meaningfulCommitRatio: 0,
      recentCommits: [],
      readmePresent: false,
      readmeLength: 0,
      hasSetupInstructions: false,
      hasCaseStudySignals: false,
      testFilesDetected: [],
      ciWorkflowsDetected: [],
      secretLeaks: [],
      filesInspected: 0,
    };
  }

  const repoData = await repoResp.json();
  const defaultBranch = repoData.default_branch || 'main';

  const [commitsResp, treeResp, readmeResp, langResp] = await Promise.all([
    fetchFn(`https://api.github.com/repos/${fullName}/commits?per_page=12`, {
      headers,
      signal: AbortSignal.timeout(8000),
    }).catch(() => null),
    fetchFn(`https://api.github.com/repos/${fullName}/git/trees/${defaultBranch}?recursive=1`, {
      headers,
      signal: AbortSignal.timeout(8000),
    }).catch(() => null),
    fetchFn(`https://api.github.com/repos/${fullName}/readme`, {
      headers,
      signal: AbortSignal.timeout(8000),
    }).catch(() => null),
    fetchFn(`https://api.github.com/repos/${fullName}/languages`, {
      headers,
      signal: AbortSignal.timeout(6000),
    }).catch(() => null),
  ]);

  const commitsJson = commitsResp && commitsResp.ok ? await commitsResp.json() : [];
  const recentCommits = Array.isArray(commitsJson)
    ? commitsJson.slice(0, 10).map((c) => ({
        sha: String(c.sha || '').slice(0, 7),
        message: String(c.commit?.message || '').split('\n')[0].slice(0, 120),
        date: c.commit?.author?.date || '',
      }))
    : [];

  const meaningfulCount = recentCommits.filter(
    (c) => c.message.trim().length >= 8 && !GENERIC_COMMIT_RE.test(c.message.trim())
  ).length;
  const meaningfulCommitRatio =
    recentCommits.length > 0
      ? Number((meaningfulCount / recentCommits.length).toFixed(2))
      : 0;

  const treeJson = treeResp && treeResp.ok ? await treeResp.json() : { tree: [] };
  const blobPaths = Array.isArray(treeJson?.tree)
    ? treeJson.tree.filter((n) => n.type === 'blob').map((n) => n.path)
    : [];

  let readmeText = '';
  if (readmeResp && readmeResp.ok) {
    const readmeJson = await readmeResp.json();
    if (readmeJson?.content) {
      readmeText = Buffer.from(readmeJson.content, 'base64').toString('utf8');
    }
  }

  const languages =
    langResp && langResp.ok ? await langResp.json().catch(() => ({})) : {};

  const testFilesDetected = blobPaths
    .filter((p) => /(\.test\.|\.spec\.|__tests__|\/test\/|\/tests\/|^tests\/|^test\/|pytest)/i.test(p))
    .slice(0, 12);
  const ciWorkflowsDetected = blobPaths
    .filter((p) => /(\.github\/workflows\/.*\.(yml|yaml)$|\.gitlab-ci\.yml$|\.circleci\/config\.yml$)/i.test(p))
    .slice(0, 6);
  const committedEnvFiles = blobPaths.filter((p) =>
    /(^|\/)\.env(\.local|\.prod|\.production)?$/i.test(p)
  );

  const secretLeaks = [];
  if (committedEnvFiles.length > 0) {
    secretLeaks.push(`Sensitive .env file committed: ${committedEnvFiles.join(', ')}`);
  }
  secretLeaks.push(...scanTextForExposedSecrets(readmeText, 'README.md'));

  const candidateFiles = blobPaths
    .filter((p) => /\.(js|jsx|ts|tsx|py|json)$/i.test(p) && !p.includes('lock'))
    .slice(0, 4);

  let inspectedSourceCount = 0;
  for (const filePath of candidateFiles) {
    try {
      const fResp = await fetchFn(
        `https://api.github.com/repos/${fullName}/contents/${encodeURIComponent(filePath)}`,
        { headers, signal: AbortSignal.timeout(5000) }
      );
      if (fResp.ok) {
        const fJson = await fResp.json();
        if (fJson?.content && fJson.size < 40000) {
          const decoded = Buffer.from(fJson.content, 'base64').toString('utf8');
          secretLeaks.push(...scanTextForExposedSecrets(decoded, filePath));
          inspectedSourceCount++;
        }
      }
    } catch {
      // Ignore single unreadable file cleanly
    }
  }

  const hasSetupInstructions =
    /\b(install|npm|yarn|pnpm|python|docker|setup|getting started|usage|run|env|localhost)\b/i.test(
      readmeText
    );
  const hasCaseStudySignals =
    /\b(problem|solution|why|architecture|trade-?off|decision|challenge|outcome|learned)\b/i.test(
      readmeText
    );

  return {
    attempted: true,
    accessible: true,
    httpStatus: 200,
    repoFullName: fullName,
    description: repoData.description || '',
    defaultBranch,
    stars: repoData.stargazers_count || 0,
    primaryLanguage: repoData.language || Object.keys(languages)[0] || 'Unknown',
    languages,
    commitsChecked: recentCommits.length,
    meaningfulCommitRatio,
    recentCommits,
    totalFilesCount: blobPaths.length,
    filesInspected: inspectedSourceCount + (readmeText ? 1 : 0),
    readmePresent: Boolean(readmeText),
    readmeLength: readmeText.length,
    hasSetupInstructions,
    hasCaseStudySignals,
    testFilesDetected,
    ciWorkflowsDetected,
    secretLeaks: Array.from(new Set(secretLeaks)),
  };
}

/**
 * Inspects either a GitHub profile (aggregating top repositories) or a specific GitHub repository.
 */
export async function inspectGithubTarget(
  githubUrl = '',
  { token = '', fetchFn = fetch } = {}
) {
  const cleanUrl = String(githubUrl || '').trim();
  if (!cleanUrl) {
    return {
      attempted: false,
      accessible: false,
      targetType: 'none',
      reason: '',
      secretLeaks: [],
      testFilesDetected: [],
      ciWorkflowsDetected: [],
      topRepos: [],
      languages: {},
    };
  }

  const parsed = parseGithubTargetUrl(cleanUrl);
  if (!parsed) {
    return {
      attempted: true,
      accessible: false,
      targetType: 'invalid',
      reason:
        'Invalid GitHub URL. Use https://github.com/<username> or https://github.com/<owner>/<repo>.',
      secretLeaks: [],
      testFilesDetected: [],
      ciWorkflowsDetected: [],
      topRepos: [],
      languages: {},
    };
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'RoomZero-PortfolioVerifier/1.0',
  };
  const authToken = token || process.env.GITHUB_TOKEN || '';
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  try {
    if (parsed.targetType === 'repo') {
      const repoRes = await inspectSingleGithubRepo({
        owner: parsed.owner,
        repo: parsed.repo,
        headers,
        fetchFn,
      });
      return {
        ...repoRes,
        targetType: 'repo',
        username: parsed.owner,
        topRepos: repoRes.accessible
          ? [
              {
                name: parsed.repo,
                fullName: parsed.fullName,
                language: repoRes.primaryLanguage,
                stars: repoRes.stars || 0,
                readmeLength: repoRes.readmeLength || 0,
                hasTests: (repoRes.testFilesDetected || []).length > 0,
                hasCi: (repoRes.ciWorkflowsDetected || []).length > 0,
              },
            ]
          : [],
      };
    }

    // Profile inspection: fetch user info + public repositories and inspect top 3 original repos
    const [userResp, reposResp] = await Promise.all([
      fetchFn(`https://api.github.com/users/${parsed.username}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetchFn(
        `https://api.github.com/users/${parsed.username}/repos?per_page=30&sort=updated&type=owner`,
        {
          headers,
          signal: AbortSignal.timeout(8000),
        }
      ),
    ]);

    if (!userResp.ok) {
      return {
        attempted: true,
        accessible: false,
        targetType: 'profile',
        username: parsed.username,
        httpStatus: userResp.status,
        reason:
          userResp.status === 404
            ? `GitHub profile "${parsed.username}" was not found.`
            : userResp.status === 403 || userResp.status === 429
            ? `GitHub API rate limit reached (HTTP ${userResp.status}). Retry shortly or add a GitHub PAT.`
            : `GitHub API returned HTTP ${userResp.status} for user "${parsed.username}".`,
        secretLeaks: [],
        testFilesDetected: [],
        ciWorkflowsDetected: [],
        topRepos: [],
        languages: {},
      };
    }

    const userJson = await userResp.json();
    const reposJson = reposResp && reposResp.ok ? await reposResp.json() : [];
    const allRepos = Array.isArray(reposJson) ? reposJson : [];
    const originalRepos = allRepos.filter((r) => !r.fork);
    const candidates = (originalRepos.length > 0 ? originalRepos : allRepos)
      .slice(0, 3);

    const repoInspections = [];
    for (const r of candidates) {
      const ownerLogin = r.owner?.login || parsed.username;
      const insp = await inspectSingleGithubRepo({
        owner: ownerLogin,
        repo: r.name,
        headers,
        fetchFn,
      });
      repoInspections.push({
        raw: r,
        insp,
      });
    }

    const accessibleInsps = repoInspections
      .filter((x) => x.insp.accessible)
      .map((x) => x.insp);

    const combinedLanguages = {};
    for (const insp of accessibleInsps) {
      for (const [lang, bytes] of Object.entries(insp.languages || {})) {
        combinedLanguages[lang] = (combinedLanguages[lang] || 0) + Number(bytes || 0);
      }
    }

    const allTests = Array.from(
      new Set(accessibleInsps.flatMap((i) => i.testFilesDetected || []))
    ).slice(0, 15);
    const allCi = Array.from(
      new Set(accessibleInsps.flatMap((i) => i.ciWorkflowsDetected || []))
    ).slice(0, 8);
    const allLeaks = Array.from(
      new Set(accessibleInsps.flatMap((i) => i.secretLeaks || []))
    );
    const totalCommits = accessibleInsps.reduce((s, i) => s + (i.commitsChecked || 0), 0);
    const avgMeaningful =
      accessibleInsps.length > 0
        ? Number(
            (
              accessibleInsps.reduce((s, i) => s + (i.meaningfulCommitRatio || 0), 0) /
              accessibleInsps.length
            ).toFixed(2)
          )
        : 0;
    const maxReadmeLen = accessibleInsps.reduce(
      (max, i) => Math.max(max, Number(i.readmeLength || 0)),
      0
    );

    return {
      attempted: true,
      accessible: true,
      targetType: 'profile',
      username: parsed.username,
      profileBio: userJson.bio || '',
      totalPublicRepos: userJson.public_repos ?? allRepos.length,
      originalReposCount: originalRepos.length,
      inspectedReposCount: accessibleInsps.length,
      languages: combinedLanguages,
      topRepos: repoInspections.map(({ raw, insp }) => ({
        name: raw.name,
        fullName: `${raw.owner?.login || parsed.username}/${raw.name}`,
        language: raw.language || insp.primaryLanguage || 'Unknown',
        stars: raw.stargazers_count || insp.stars || 0,
        readmeLength: insp.readmeLength || 0,
        hasTests: (insp.testFilesDetected || []).length > 0,
        hasCi: (insp.ciWorkflowsDetected || []).length > 0,
      })),
      commitsChecked: totalCommits,
      meaningfulCommitRatio: avgMeaningful,
      recentCommits: accessibleInsps.flatMap((i) => i.recentCommits || []).slice(0, 8),
      readmePresent: accessibleInsps.some((i) => i.readmePresent),
      readmeLength: maxReadmeLen,
      hasSetupInstructions: accessibleInsps.some((i) => i.hasSetupInstructions),
      hasCaseStudySignals: accessibleInsps.some((i) => i.hasCaseStudySignals),
      testFilesDetected: allTests,
      ciWorkflowsDetected: allCi,
      secretLeaks: allLeaks,
      filesInspected: accessibleInsps.reduce((s, i) => s + (i.filesInspected || 0), 0),
    };
  } catch (err) {
    return {
      attempted: true,
      accessible: false,
      targetType: parsed.targetType,
      username: parsed.username,
      reason: `Network or timeout error inspecting GitHub: ${err.message}`,
      secretLeaks: [],
      testFilesDetected: [],
      ciWorkflowsDetected: [],
      topRepos: [],
      languages: {},
    };
  }
}

/**
 * Pure deterministic checklist scorer against the user's configured portfolio standard.
 */
export function computeDeterministicPortfolioChecklist({
  targetType = 'repo',
  githubEvidence = {},
  liveEvidence = {},
  notes = '',
  standard,
} = {}) {
  const std = standard || resolveUserPortfolioStandard();
  const bars = std.qualityBars || [];
  const cleanNotes = String(notes || '').trim();
  const secretLeaks = githubEvidence?.secretLeaks || [];
  const ssrfBlocked = Boolean(liveEvidence?.blockedBySsrf);

  const checklist = bars.map((bar) => {
    let passed = false;
    let earnedPoints = 0;
    let evidenceNote = '';

    switch (bar.key) {
      case 'repo_accessible': {
        if (githubEvidence?.accessible) {
          if (targetType === 'profile' && (githubEvidence.originalReposCount ?? 0) === 0) {
            passed = false;
            earnedPoints = Math.round(bar.weight * 0.4);
            evidenceNote = `Profile "${githubEvidence.username}" is reachable, but has 0 original non-fork public repositories yet.`;
          } else {
            passed = true;
            earnedPoints = bar.weight;
            evidenceNote =
              targetType === 'profile'
                ? `Inspected ${githubEvidence.inspectedReposCount || 0} original repo(s) under @${githubEvidence.username}.`
                : `Inspected public repository ${githubEvidence.repoFullName}.`;
          }
        } else {
          evidenceNote =
            githubEvidence?.reason || 'No accessible public GitHub repo or profile was provided.';
        }
        break;
      }

      case 'readme': {
        if (githubEvidence?.readmePresent && githubEvidence.readmeLength >= 250 && githubEvidence.hasSetupInstructions) {
          passed = true;
          earnedPoints = bar.weight;
          evidenceNote = `README found (${githubEvidence.readmeLength} chars) with clear run/setup instructions.`;
        } else if (githubEvidence?.readmePresent) {
          passed = false;
          earnedPoints = Math.round(bar.weight * 0.4);
          evidenceNote = `README exists (${githubEvidence.readmeLength} chars), but needs clearer what/why summary and copy-paste setup steps.`;
        } else {
          evidenceNote = 'No README.md detected explaining what the project solves and how to run it.';
        }
        break;
      }

      case 'live_demo': {
        if (liveEvidence?.reachable && !ssrfBlocked && liveEvidence.hasContentOrRoot !== false) {
          passed = true;
          earnedPoints = bar.weight;
          evidenceNote = `Live URL responded HTTP ${liveEvidence.httpStatus} (${liveEvidence.bodyBytes || 0} bytes${liveEvidence.pageTitle ? ` · "${liveEvidence.pageTitle}"` : ''}).`;
        } else if (ssrfBlocked) {
          evidenceNote = `Blocked by SSRF security check: ${liveEvidence.blockReason || liveEvidence.error}`;
        } else if (liveEvidence?.attempted) {
          evidenceNote =
            liveEvidence.error ||
            `Live URL returned HTTP ${liveEvidence.httpStatus || 'unreachable'} instead of working app content.`;
        } else {
          evidenceNote = 'No public live demo URL submitted yet.';
        }
        break;
      }

      case 'tests': {
        const count = (githubEvidence?.testFilesDetected || []).length;
        if (count > 0) {
          passed = true;
          earnedPoints = bar.weight;
          evidenceNote = `Found ${count} test file(s): ${githubEvidence.testFilesDetected.slice(0, 3).join(', ')}.`;
        } else {
          evidenceNote = 'Zero automated test files (*.test.* / *.spec.* / tests/) found in repo tree.';
        }
        break;
      }

      case 'clean_commits': {
        if (secretLeaks.length > 0) {
          passed = false;
          earnedPoints = 0;
          evidenceNote = `SECURITY BLOCKER: ${secretLeaks[0]}`;
        } else if (
          githubEvidence?.accessible &&
          (githubEvidence.commitsChecked || 0) >= 2 &&
          (githubEvidence.meaningfulCommitRatio ?? 0) >= 0.5
        ) {
          passed = true;
          earnedPoints = bar.weight;
          evidenceNote = `Checked ${githubEvidence.commitsChecked} recent commits (${Math.round((githubEvidence.meaningfulCommitRatio || 0) * 100)}% descriptive) with zero leaked secrets.`;
        } else if (githubEvidence?.accessible) {
          passed = false;
          earnedPoints = Math.round(bar.weight * 0.4);
          evidenceNote = `Only ${githubEvidence.commitsChecked || 0} commit(s) found or commit messages are mostly vague ("update"/"fix").`;
        } else {
          evidenceNote = 'Cannot verify commit history or secret safety until repo is accessible.';
        }
        break;
      }

      case 'case_study_ci': {
        const hasCi = (githubEvidence?.ciWorkflowsDetected || []).length > 0;
        const hasCase = Boolean(githubEvidence?.hasCaseStudySignals) || cleanNotes.length >= 80;
        if (hasCi || hasCase) {
          passed = true;
          earnedPoints = bar.weight;
          evidenceNote = hasCi
            ? `CI workflow detected (${githubEvidence.ciWorkflowsDetected[0]})${hasCase ? ' + problem/trade-off notes' : ''}.`
            : 'Short problem/trade-off case study notes provided.';
        } else {
          evidenceNote =
            'Missing short case study (problem, technical choices, trade-offs, outcome) and CI workflow.';
        }
        break;
      }

      default:
        break;
    }

    return {
      key: bar.key,
      label: bar.label,
      weight: bar.weight,
      passed,
      earnedPoints,
      evidenceNote,
    };
  });

  const rawScore = checklist.reduce((sum, item) => sum + item.earnedPoints, 0);
  const neitherAccessible = !githubEvidence?.accessible && !liveEvidence?.reachable;
  const deterministicScore = Math.max(
    0,
    Math.min(100, neitherAccessible ? Math.min(20, rawScore) : rawScore)
  );

  const threshold = std.passingScoreThreshold || 75;
  const isGoodYet = Boolean(
    secretLeaks.length === 0 &&
      !ssrfBlocked &&
      deterministicScore >= threshold &&
      (githubEvidence?.accessible || liveEvidence?.reachable)
  );

  const verdictLabel = isGoodYet
    ? 'Ready for Portfolio'
    : deterministicScore >= Math.max(50, threshold - 20) && secretLeaks.length === 0
    ? 'Close — Fix Missing Evidence'
    : 'Not Ready Yet';

  const whatsGood = checklist
    .filter((c) => c.passed)
    .map((c) => `${c.label}: ${c.evidenceNote}`);

  const whatsMissing = [];
  if (secretLeaks.length > 0) {
    whatsMissing.push(`CRITICAL SECRET LEAK: ${secretLeaks.join('; ')}`);
  }
  for (const item of checklist) {
    if (!item.passed) {
      whatsMissing.push(`${item.label}: ${item.evidenceNote}`);
    }
  }
  if (whatsMissing.length === 0 && !isGoodYet) {
    whatsMissing.push(`Overall evidence score (${deterministicScore}/100) sits below your ${threshold}/100 portfolio bar.`);
  }

  // Build top 3 concrete actionable next steps from missing items
  const actionMap = {
    repo_accessible:
      'Push your code to a clean public GitHub repository (or create at least 1 original non-fork repo on your profile).',
    clean_commits:
      secretLeaks.length > 0
        ? 'Rotate leaked API keys immediately, remove .env from git tracking, add .env to .gitignore, and push clean commits.'
        : 'Make clear feature-by-feature commits with descriptive messages explaining why each change exists.',
    readme:
      'Add a structured README.md showing what problem the app solves, screenshots, tech stack, and exact local run commands.',
    live_demo:
      ssrfBlocked
        ? 'Deploy your app to a real public URL (Vercel, Netlify, Render, or Railway) — localhost or private IP URLs are rejected.'
        : 'Deploy a live working demo and verify the public URL returns HTTP 200 without blank screens or crashes.',
    tests:
      'Write automated tests covering your core logic and critical edge cases (even 3–5 real assertions prove reliability).',
    case_study_ci:
      'Write a short 4-sentence case study (problem, tech choices, main bug/trade-off fixed, verified outcome) or add a GitHub Actions CI check.',
  };

  const nextThreeActions = [];
  for (const item of checklist) {
    if (!item.passed && actionMap[item.key] && nextThreeActions.length < 3) {
      nextThreeActions.push(actionMap[item.key]);
    }
  }
  while (nextThreeActions.length < 3) {
    const pad = [
      'Walk a peer or your Mentor through one core function in the repo to confirm zero blind AI copy-paste.',
      'Check mobile responsiveness at 390px width on the live URL before sharing with clients.',
      'Pin this verified project inside your Build view and move cleanly to your next archetype.',
    ][nextThreeActions.length];
    if (!nextThreeActions.includes(pad)) nextThreeActions.push(pad);
    else break;
  }

  const rubricNarrative = isGoodYet
    ? `Solid verified proof: you scored ${deterministicScore}/100 (passing your ${threshold}/100 standard) backed by real GitHub and live evidence.`
    : `Honest verdict: scored ${deterministicScore}/100 against your ${threshold}/100 portfolio bar, so this is not portfolio-ready yet. Fix the missing items below before pitching clients or hiring teams.`;

  return {
    checklist,
    deterministicScore,
    passingThreshold: threshold,
    isGoodYet,
    verdictLabel,
    whatsGood:
      whatsGood.length > 0
        ? whatsGood
        : ['No verified repo or live demo proof detected yet — start with one small working repository.'],
    whatsMissing,
    nextThreeActions: nextThreeActions.slice(0, 3),
    rubricNarrative,
  };
}

export function computePortfolioProgress(reviews = [], standard = resolveUserPortfolioStandard()) {
  const archetypes = standard.archetypes || [];
  const passedArchetypes = new Set(
    (reviews || [])
      .filter((r) => r.isGoodYet && r.archetypeKey && r.archetypeKey !== 'general')
      .map((r) => r.archetypeKey)
  );
  const totalPassingReviews = (reviews || []).filter((r) => r.isGoodYet).length;

  const matchedArchetypeCount = archetypes.filter((a) => passedArchetypes.has(a.key)).length;
  const verifiedCount = Math.min(
    standard.totalTargetCount || archetypes.length,
    Math.max(matchedArchetypeCount, totalPassingReviews)
  );

  const archetypeStatus = archetypes.map((arch) => {
    const matching = (reviews || []).filter((r) => r.archetypeKey === arch.key);
    const hasPass = matching.some((r) => r.isGoodYet);
    const latest = matching[0] || null;
    return {
      key: arch.key,
      title: arch.title,
      tier: arch.tier,
      status: hasPass ? 'verified' : latest ? 'needs_fixes' : 'not_started',
      latestScore: latest?.deterministicScore ?? null,
    };
  });

  return {
    verifiedCount,
    totalTargetCount: standard.totalTargetCount || 5,
    totalReviewsCount: (reviews || []).length,
    archetypeStatus,
  };
}

async function tryGroqPortfolioNarrative({
  projectTitle,
  githubEvidence,
  liveEvidence,
  deterministicResult,
}) {
  const systemPrompt = `You are a blunt, encouraging principal engineering reviewer evaluating a student's portfolio submission.
Never flatter or fabricate evidence. Only cite facts present in the EVIDENCE JSON. Never change the score (${deterministicResult.deterministicScore}/100) or isGoodYet (${deterministicResult.isGoodYet}).
Respond ONLY as valid JSON:
{
  "rubricNarrative": "2 concise plain-English sentences summing up whether this meets the bar and why",
  "whatsGood": ["bullet citing real passed evidence"],
  "whatsMissing": ["bullet citing real missing or failed evidence"],
  "nextThreeActions": ["action 1", "action 2", "action 3"]
}`;

  const raw = await callGroqJson({
    feature: 'cs_build_verify',
    systemPrompt,
    userPrompt: JSON.stringify({
      projectTitle,
      score: deterministicResult.deterministicScore,
      passingThreshold: deterministicResult.passingThreshold,
      isGoodYet: deterministicResult.isGoodYet,
      checklist: deterministicResult.checklist,
      github: {
        attempted: githubEvidence.attempted,
        accessible: githubEvidence.accessible,
        targetType: githubEvidence.targetType,
        reason: githubEvidence.reason,
        repoFullName: githubEvidence.repoFullName,
        username: githubEvidence.username,
        readmeLength: githubEvidence.readmeLength,
        commitsChecked: githubEvidence.commitsChecked,
        testFilesCount: (githubEvidence.testFilesDetected || []).length,
        ciCount: (githubEvidence.ciWorkflowsDetected || []).length,
        secretLeaks: githubEvidence.secretLeaks || [],
      },
      live: {
        attempted: liveEvidence.attempted,
        reachable: liveEvidence.reachable,
        blockedBySsrf: liveEvidence.blockedBySsrf,
        httpStatus: liveEvidence.httpStatus,
        error: liveEvidence.error,
      },
    }),
    maxTokens: 700,
    temperature: 0.25,
  });

  const parsed = rubricLlmSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Executes an evidence-backed GitHub Profile/Repo + SSRF-safe Live URL portfolio review.
 */
export async function runPortfolioReview(
  userId,
  {
    targetType = '',
    archetypeKey = 'general',
    projectTitle = '',
    githubUrl = '',
    liveUrl = '',
    notes = '',
    useLlm = true,
  } = {},
  { fetchFn = fetch, lookupFn = null, timezone = 'Africa/Lagos' } = {}
) {
  const profileDoc = await CsMentorProfile.findOne({ userId })
    .select('+githubIntegration.encryptedToken')
    .lean();

  const standard = resolveUserPortfolioStandard(profileDoc?.portfolioStandardOverride);
  const patToken = profileDoc?.githubIntegration?.encryptedToken
    ? decryptSecretToken(profileDoc.githubIntegration.encryptedToken)
    : '';

  const parsedGh = parseGithubTargetUrl(githubUrl);
  const resolvedTargetType =
    ['profile', 'repo', 'live_only'].includes(targetType)
      ? targetType
      : parsedGh?.targetType || (githubUrl ? 'repo' : 'live_only');

  const [githubEvidence, liveEvidence] = await Promise.all([
    inspectGithubTarget(githubUrl, { token: patToken, fetchFn }),
    safeFetchPortfolioUrl(liveUrl, { fetchFn, lookupFn, maxRedirects: 3, timeoutMs: 8000 }),
  ]);

  const det = computeDeterministicPortfolioChecklist({
    targetType: resolvedTargetType,
    githubEvidence,
    liveEvidence,
    notes,
    standard,
  });

  let reviewedBy = 'deterministic_rubric';
  let rubricNarrative = det.rubricNarrative;
  let whatsGood = det.whatsGood;
  let whatsMissing = det.whatsMissing;
  let nextThreeActions = det.nextThreeActions;

  if (useLlm) {
    try {
      const llm = await tryGroqPortfolioNarrative({
        projectTitle: projectTitle || parsedGh?.fullName || 'Portfolio Submission',
        githubEvidence,
        liveEvidence,
        deterministicResult: det,
      });
      if (llm) {
        reviewedBy = 'groq_rubric';
        rubricNarrative = llm.rubricNarrative;
        if (llm.whatsGood?.length) whatsGood = llm.whatsGood;
        if (llm.whatsMissing?.length) whatsMissing = llm.whatsMissing;
        if (llm.nextThreeActions?.length) nextThreeActions = llm.nextThreeActions.slice(0, 3);
      }
    } catch {
      // Deterministic rubric remains primary fallback transparently
    }
  }

  const finalTitle =
    String(projectTitle || '').trim() ||
    (parsedGh?.targetType === 'profile'
      ? `GitHub Profile Review (@${parsedGh.username})`
      : parsedGh?.fullName || liveUrl || 'Portfolio Review');

  const reviewDoc = await CsPortfolioReview.create({
    userId,
    targetType: resolvedTargetType,
    archetypeKey: String(archetypeKey || 'general').trim() || 'general',
    projectTitle: finalTitle.slice(0, 180),
    githubUrl: String(githubUrl || '').trim().slice(0, 500),
    liveUrl: String(liveUrl || '').trim().slice(0, 500),
    submittedNotes: String(notes || '').trim().slice(0, 4000),
    evidenceSnapshot: {
      github: {
        attempted: Boolean(githubEvidence.attempted),
        accessible: Boolean(githubEvidence.accessible),
        targetType: githubEvidence.targetType,
        username: githubEvidence.username || '',
        repoFullName: githubEvidence.repoFullName || '',
        httpStatus: githubEvidence.httpStatus || null,
        reason: githubEvidence.reason || '',
        totalPublicRepos: githubEvidence.totalPublicRepos ?? null,
        originalReposCount: githubEvidence.originalReposCount ?? null,
        inspectedReposCount: githubEvidence.inspectedReposCount ?? null,
        languages: Object.keys(githubEvidence.languages || {}).slice(0, 6),
        topRepos: githubEvidence.topRepos || [],
        commitsChecked: githubEvidence.commitsChecked || 0,
        meaningfulCommitRatio: githubEvidence.meaningfulCommitRatio ?? 0,
        readmePresent: Boolean(githubEvidence.readmePresent),
        readmeLength: githubEvidence.readmeLength || 0,
        testFilesCount: (githubEvidence.testFilesDetected || []).length,
        testFilesSample: (githubEvidence.testFilesDetected || []).slice(0, 5),
        ciWorkflowsCount: (githubEvidence.ciWorkflowsDetected || []).length,
        secretLeaks: githubEvidence.secretLeaks || [],
      },
      live: {
        attempted: Boolean(liveEvidence.attempted),
        reachable: Boolean(liveEvidence.reachable),
        blockedBySsrf: Boolean(liveEvidence.blockedBySsrf),
        blockReason: liveEvidence.blockReason || '',
        httpStatus: liveEvidence.httpStatus || null,
        finalUrl: liveEvidence.finalUrl || '',
        redirectCount: (liveEvidence.redirectChain || []).length,
        pageTitle: liveEvidence.pageTitle || '',
        bodyBytes: liveEvidence.bodyBytes || 0,
        error: liveEvidence.error || '',
      },
    },
    checklist: det.checklist,
    deterministicScore: det.deterministicScore,
    passingThreshold: det.passingThreshold,
    isGoodYet: det.isGoodYet,
    verdictLabel: det.verdictLabel,
    whatsGood,
    whatsMissing,
    nextThreeActions,
    rubricNarrative,
    reviewedBy,
  });

  await safeRecordProgressEvent(
    userId,
    {
      module: 'cs',
      page: '/cs',
      kind: 'session_completed',
      date: new Date().toISOString(),
      passed: det.isGoodYet,
      score: det.deterministicScore,
      metrics: {
        projectTitle: finalTitle,
        verificationStatus: det.verdictLabel,
        milestoneType: 'portfolio_reviewed',
      },
      dedupeKey: `cs_portfolio_review:${reviewDoc._id}`,
    },
    timezone
  );

  const allReviews = await CsPortfolioReview.find({ userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const progress = computePortfolioProgress(allReviews, standard);

  const reviewJson = reviewDoc.toJSON();
  const card = {
    type: 'portfolio_review',
    reviewId: String(reviewDoc._id),
    targetType: reviewDoc.targetType,
    projectTitle: reviewDoc.projectTitle,
    githubUrl: reviewDoc.githubUrl,
    liveUrl: reviewDoc.liveUrl,
    score: reviewDoc.deterministicScore,
    passingThreshold: reviewDoc.passingThreshold,
    isGoodYet: reviewDoc.isGoodYet,
    verdictLabel: reviewDoc.verdictLabel,
    status: reviewDoc.isGoodYet ? 'pass' : 'needs_fixes',
    checklist: reviewDoc.checklist,
    evidenceSummary: reviewDoc.evidenceSnapshot,
    whatsGood: reviewDoc.whatsGood,
    whatsMissing: reviewDoc.whatsMissing,
    nextThreeActions: reviewDoc.nextThreeActions,
    rubricNarrative: reviewDoc.rubricNarrative,
  };

  return {
    review: reviewJson,
    standard,
    progress,
    card,
  };
}

export async function getPortfolioOverviewForUser(userId) {
  const [profile, reviews] = await Promise.all([
    CsMentorProfile.findOne({ userId }).lean(),
    CsPortfolioReview.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const standard = resolveUserPortfolioStandard(profile?.portfolioStandardOverride);
  const progress = computePortfolioProgress(reviews, standard);

  return {
    standard,
    progress,
    reviews,
  };
}

export async function updatePortfolioStandardOverride(userId, patch = {}) {
  const safePatch = patch && typeof patch === 'object' ? patch : {};
  const nextOverride = {
    targetMode: ['core_plus_capstone', 'horizon1_lean', 'custom'].includes(safePatch.targetMode)
      ? safePatch.targetMode
      : 'core_plus_capstone',
    totalTargetCount:
      safePatch.totalTargetCount !== undefined && safePatch.totalTargetCount !== null
        ? Math.max(1, Math.min(8, Number(safePatch.totalTargetCount) || 5))
        : null,
    passingScoreThreshold:
      safePatch.passingScoreThreshold !== undefined && safePatch.passingScoreThreshold !== null
        ? Math.max(50, Math.min(95, Number(safePatch.passingScoreThreshold) || 75))
        : null,
    enabledArchetypeKeys: Array.isArray(safePatch.enabledArchetypeKeys)
      ? safePatch.enabledArchetypeKeys.map(String)
      : [],
    enabledQualityBarKeys: Array.isArray(safePatch.enabledQualityBarKeys)
      ? safePatch.enabledQualityBarKeys.map(String)
      : [],
    updatedAt: new Date(),
  };

  const updatedProfile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    { $set: { portfolioStandardOverride: nextOverride } },
    { upsert: true, new: true }
  ).lean();

  const standard = resolveUserPortfolioStandard(updatedProfile?.portfolioStandardOverride);
  const reviews = await CsPortfolioReview.find({ userId })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  const progress = computePortfolioProgress(reviews, standard);

  return { standard, progress };
}
