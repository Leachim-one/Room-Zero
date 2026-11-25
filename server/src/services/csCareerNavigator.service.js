import zlib from 'zlib';
import { z } from 'zod';
import {
  RUBRIC_DIMENSIONS,
  VERDICT_VALUES,
  CERTAINTY_VALUES,
  UNVERIFIED_M8_TAG,
  CORE_FOCUS_LANES,
  M8_USER_SUPPLIED_HUSTLES,
  HONEST_FIVE_YEAR_SCENARIOS,
} from '../config/careerRubricConfig.js';
import { ensureUserStagesInitialized } from './csStageCatalog.service.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { callGroqJson } from './groqService.js';
import { ApiError } from '../utils/ApiError.js';

export const LINKEDIN_SCRAPE_DISCLOSURE =
  'Automatic checking of logged-in LinkedIn profiles is not possible because LinkedIn blocks automated access behind a login wall and its Terms of Service prohibit scraping. Save your URL as a reference link here and paste your profile sections or upload a LinkedIn PDF export for a full, honest review.';

function clampScore(val, fallback = 50) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function computeWeightedRubricScore(scores = {}) {
  let weighted = 0;
  const breakdown = [];
  for (const dim of RUBRIC_DIMENSIONS) {
    const raw = clampScore(scores?.[dim.key], 50);
    const points = Number((raw * dim.weight).toFixed(2));
    weighted += points;
    breakdown.push({
      key: dim.key,
      label: dim.label,
      weight: dim.weight,
      score: raw,
      weightedPoints: points,
    });
  }
  return {
    totalScore: Math.round(weighted),
    breakdown,
  };
}

export function deriveRubricVerdict({ totalScore, scores = {}, forcedVerdict = null }) {
  if (forcedVerdict && VERDICT_VALUES.includes(forcedVerdict)) {
    return forcedVerdict;
  }
  const skill = clampScore(scores.skillCompounding, 50);
  const safety = clampScore(scores.scamAndLowQualityRisk, 50);
  if (safety <= 35 || (skill < 30 && totalScore < 55)) {
    return 'Do not do';
  }
  if (totalScore >= 72 && skill >= 65) {
    return 'Learn now';
  }
  if (totalScore >= 50) {
    return 'Park';
  }
  return 'Do not do';
}

/**
 * Evaluates any opportunity or matches an existing M8/core lane deterministically.
 * Honest when certainty is Unknown or evidence is thin.
 */
export function evaluateOpportunityWithRubric({ title = '', description = '', customScores = null } = {}) {
  const cleanTitle = String(title || '').trim();
  const cleanDesc = String(description || '').trim();
  if (!cleanTitle && !cleanDesc) {
    throw ApiError.badRequest('Provide an opportunity or side hustle title to evaluate.');
  }
  const hay = `${cleanTitle} ${cleanDesc}`.toLowerCase();

  // Exact/near match against M8 list first
  const m8Match = M8_USER_SUPPLIED_HUSTLES.find((item) => {
    const key = item.title.toLowerCase();
    return hay.includes(key) || key.split(/\s+/).every((w) => w.length <= 2 || hay.includes(w));
  });

  if (m8Match) {
    const { totalScore, breakdown } = computeWeightedRubricScore(m8Match.scores);
    const verdict = deriveRubricVerdict({
      totalScore,
      scores: m8Match.scores,
      forcedVerdict: m8Match.forcedVerdict,
    });
    return {
      title: m8Match.title,
      totalScore,
      verdict,
      certainty: m8Match.certainty,
      sourceTag: m8Match.sourceTag,
      reason: m8Match.reason,
      devCareerImpact: m8Match.devCareerImpact,
      breakdown,
      honestCaveat:
        verdict === 'Do not do'
          ? 'Poor fit for your CS/MERN trajectory — skipping protects focus.'
          : 'Park strictly after core daily CS progress; never promise quick riches.',
    };
  }

  // Known core engineering / legitimate web build paths
  const coreMatch = CORE_FOCUS_LANES.find(
    (c) =>
      hay.includes(c.title.toLowerCase()) ||
      (c.id === 'local_sme_web_builds' && /\b(sme|local\s+business|website\s+(?:audit|fix)|cotonou|lagos)\b/i.test(hay)) ||
      (c.id === 'core_fullstack_mern' && /\b(mern|full[\s-]?stack|react|express|node|javascript)\b/i.test(hay)) ||
      (c.id === 'cloud_devops_foundations' && /\b(cloud|aws|devops|docker|linux)\b/i.test(hay))
  );
  if (coreMatch) {
    const { totalScore, breakdown } = computeWeightedRubricScore(coreMatch.scores);
    return {
      title: coreMatch.title,
      totalScore,
      verdict: coreMatch.verdict,
      certainty: coreMatch.certainty,
      sourceTag: coreMatch.sourceNote,
      reason: coreMatch.why,
      devCareerImpact: 'Directly reinforces core software engineering capability.',
      breakdown,
      honestCaveat: 'General market synthesis (Nov 2026) — income depends on execution and shipped proof.',
    };
  }

  // Custom heuristic rubric evaluation for new user inputs (honest Unknown certainty when ambiguous)
  if (customScores && typeof customScores === 'object') {
    const { totalScore, breakdown } = computeWeightedRubricScore(customScores);
    const verdict = deriveRubricVerdict({ totalScore, scores: customScores });
    return {
      title: cleanTitle || 'Custom Opportunity',
      totalScore,
      verdict,
      certainty: 'Low',
      sourceTag: 'Scored from supplied criteria (unverified externally)',
      reason: cleanDesc || 'Evaluated strictly using supplied dimension weights.',
      devCareerImpact:
        customScores.skillCompounding >= 65
          ? 'Reinforces practical coding/systems craft.'
          : 'Weak direct compounding toward software engineering depth.',
      breakdown,
      honestCaveat: 'Custom inputs require real market validation before investing serious weeks.',
    };
  }

  // Red-flag / scam / hype detection
  if (/\b(guaranteed|passive\s+income|overnight|get\s+rich|zero\s+skill|forex\s+bot|crypto\s+signal|ponzi|betting|referral\s+pyramid)\b/i.test(hay)) {
    const scores = {
      skillCompounding: 5,
      aiResilience: 10,
      demandBeninNigeriaRemote: 15,
      timeToFirstEthicalIncome: 10,
      scamAndLowQualityRisk: 8,
      scheduleAndStartupFit: 20,
    };
    const { totalScore, breakdown } = computeWeightedRubricScore(scores);
    return {
      title: cleanTitle || cleanDesc.slice(0, 50),
      totalScore,
      verdict: 'Do not do',
      certainty: 'High',
      sourceTag: 'Deterministic scam/hype risk screening',
      reason: 'Triggers guaranteed-return, speculative hype, or zero-skill red flags. Protects your savings, reputation, and family goals.',
      devCareerImpact: 'Destructive distraction from real software engineering skills.',
      breakdown,
      honestCaveat: 'Zero tolerance for get-rich-quick pitches.',
    };
  }

  const hasEngineeringSignals =
    /\b(code|software|web|api|backend|frontend|database|testing|qa|debug|devops|cloud|audit|accessibility|react|node|python|typescript|automation)\b/i.test(
      hay
    );
  const hasHustleSpamSignals =
    /\b(dropship|clipping|faceless|shorts|tiktok\s+repost|cold\s+dm\s+agency|prompt\s+pack|ai\s+avatar|ugc)\b/i.test(
      hay
    );

  const scores = hasEngineeringSignals
    ? {
        skillCompounding: 76,
        aiResilience: 70,
        demandBeninNigeriaRemote: 68,
        timeToFirstEthicalIncome: 62,
        scamAndLowQualityRisk: 88,
        scheduleAndStartupFit: 80,
      }
    : hasHustleSpamSignals
    ? {
        skillCompounding: 14,
        aiResilience: 22,
        demandBeninNigeriaRemote: 38,
        timeToFirstEthicalIncome: 34,
        scamAndLowQualityRisk: 32,
        scheduleAndStartupFit: 50,
      }
    : {
        skillCompounding: 42,
        aiResilience: 45,
        demandBeninNigeriaRemote: 45,
        timeToFirstEthicalIncome: 45,
        scamAndLowQualityRisk: 60,
        scheduleAndStartupFit: 60,
      };

  const { totalScore, breakdown } = computeWeightedRubricScore(scores);
  const verdict = deriveRubricVerdict({ totalScore, scores });
  const certainty = hasEngineeringSignals || hasHustleSpamSignals ? 'Medium' : 'Unknown';

  return {
    title: cleanTitle || cleanDesc.slice(0, 60),
    totalScore,
    verdict,
    certainty,
    sourceTag:
      certainty === 'Unknown'
        ? 'Uncertain / unverified — not enough concrete evidence yet'
        : 'Rubric-based engineering & market screening (general knowledge, Nov 2026)',
    reason:
      certainty === 'Unknown'
        ? 'Not enough verified details on buyer demand, delivery scope, and how much actual engineering work it involves. Do not commit serious weeks until concrete proof exists.'
        : hasEngineeringSignals
        ? 'Involves real technical problem-solving that aligns with software engineering practice; verify stage readiness before pausing core study.'
        : 'Low engineering leverage and heavily commoditized competition.',
    devCareerImpact: hasEngineeringSignals
      ? 'Compounds transferable technical skill.'
      : 'Minimal or uncertain impact on BSc CS + MERN/Cloud capability.',
    breakdown,
    honestCaveat:
      'Certainty is explicitly bounded; validate real paying demand locally before betting major time.',
  };
}

export function evaluateAllM8SideHustles() {
  return M8_USER_SUPPLIED_HUSTLES.map((item) => {
    const { totalScore, breakdown } = computeWeightedRubricScore(item.scores);
    const verdict = deriveRubricVerdict({
      totalScore,
      scores: item.scores,
      forcedVerdict: item.forcedVerdict,
    });
    return {
      id: item.id,
      title: item.title,
      totalScore,
      verdict,
      certainty: item.certainty,
      sourceTag: item.sourceTag,
      reason: item.reason,
      devCareerImpact: item.devCareerImpact,
      breakdown,
    };
  }).sort((a, b) => b.totalScore - a.totalScore);
}

/**
 * Builds the full personalized Career Navigator payload (Focus / Skip / Next Weeks & Months + M8 11 + 5-yr view).
 */
export async function buildCareerNavigatorSnapshot(userId, timezone = 'Africa/Lagos') {
  const [{ stageDocs }, profile] = await Promise.all([
    ensureUserStagesInitialized(userId, timezone),
    CsMentorProfile.findOne({ userId }).lean(),
  ]);

  const activeStage =
    stageDocs.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stageDocs[0];
  const stageOrder = Number(activeStage?.order || 1);
  const stageTitle = activeStage?.title || 'JavaScript Basics I';

  const coreEvaluations = CORE_FOCUS_LANES.map((lane) => {
    const { totalScore, breakdown } = computeWeightedRubricScore(lane.scores);
    const stageReady = stageOrder >= lane.minStageOrder;
    return {
      id: lane.id,
      title: lane.title,
      totalScore,
      verdict: lane.verdict,
      certainty: lane.certainty,
      horizon: lane.horizon,
      minStageOrder: lane.minStageOrder,
      stageReady,
      why: lane.why,
      sourceNote: lane.sourceNote,
      breakdown,
    };
  });

  const m8Evaluations = evaluateAllM8SideHustles();

  const whatToFocusNow = [
    {
      title: `Current Core Stage (${stageOrder}): ${stageTitle}`,
      reason: 'Closing fundamental JS/MERN stages with 0 skipped exercises creates permanent leverage.',
      action: 'Daily 35–50m focused Learn blocks + tiny verification drills.',
    },
    ...(stageOrder >= 4
      ? [
          {
            title: 'Focused Local SME Website Fixes (Benin / Nigeria)',
            reason: 'Practical early income route using HTTPS, mobile layout, clean copy, and WhatsApp links.',
            action: 'Check the Online Opportunities page for real audited leads.',
          },
        ]
      : []),
  ];

  const whatToSkip = [
    ...m8Evaluations
      .filter((h) => h.verdict === 'Do not do')
      .map((h) => ({
        title: h.title,
        score: h.totalScore,
        verdict: h.verdict,
        certainty: h.certainty,
        sourceTag: h.sourceTag,
        reason: h.reason,
      })),
    {
      title: 'Copy-pasting AI apps you cannot explain or debug line-by-line',
      score: 18,
      verdict: 'Do not do',
      certainty: 'High',
      sourceTag: 'Engineering fundamentals standard',
      reason: 'Looks fast today but fails technical interviews and real client bug fixes.',
    },
  ];

  const nextWeeksPlan =
    stageOrder <= 4
      ? [
          'Weeks 1–2: Lock in JavaScript basics (variables, conditionals, loops, functions) through tiny hand-written exercises.',
          'Weeks 3–4: Move into Arrays, Objects & DOM events, building small hand-verified interactive utilities.',
          'Months 2–4: Complete Backend Express + MongoDB auth/CRUD + Git/CI portfolio proofs before taking complex freelance retainers.',
        ]
      : stageOrder <= 9
      ? [
          'Next 2–3 Weeks: Ship clean CRUD/API projects with automated tests, README & live deployment.',
          'Weeks 4–8: Pair Stage skills with real local SME web audits/builds in Benin/Nigeria for honest starter income.',
          'Months 3–6: Deepen Cloud/Docker deployment & AI tool evaluation skills cleanly.',
        ]
      : [
          'Next 2–4 Weeks: Polish 2 flagship full-stack case studies with CI, tests, and accessible responsive UI.',
          'Weeks 4–8: Apply consistently to verified remote junior roles & close audited local SME contracts.',
          'Months 3–6: Add AWS/Cloud practitioner & observability mastery on top of your BSc CS + MERN base.',
        ];

  return {
    generatedAt: new Date().toISOString(),
    currentStage: { order: stageOrder, title: stageTitle },
    profileContext: {
      hasBscCs: profile?.education?.hasBscCs !== false,
      degreeTitle: profile?.education?.degreeTitle || 'B.Sc. Computer Science (Completed)',
      linkedinUrl: profile?.education?.linkedinUrl || '',
      purposeNote: 'Real compounding skills & ethical income to support family and repay your dad.',
    },
    rubricDimensions: RUBRIC_DIMENSIONS,
    unverifiedM8Tag: UNVERIFIED_M8_TAG,
    whatToFocusNow,
    whatToSkip,
    nextWeeksPlan,
    coreEvaluations,
    m8Evaluations,
    fiveYearView: HONEST_FIVE_YEAR_SCENARIOS,
  };
}

/**
 * Pure Node PDF text extraction fallback (handles uncompressed & zlib FlateDecode text streams cleanly).
 */
export function extractTextFromPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return '';
  const rawLatin1 = buffer.toString('latin1');
  if (!rawLatin1.startsWith('%PDF')) {
    return buffer.toString('utf8').replace(/\0/g, ' ').trim();
  }

  const collected = [];
  const decodePdfTextChunks = (chunkStr) => {
    // Match (...) Tj / TJ literal text tokens cleanly
    const matches = chunkStr.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) || [];
    for (const m of matches) {
      const inner = m
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, ' ')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\')
        .replace(/[^\x20-\x7E\u00C0-\u024F\n]/g, ' ');
      if (inner.trim()) collected.push(inner.trim());
    }
  };

  // Extract and inflate compressed streams when present
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  let match;
  while ((match = streamRegex.exec(rawLatin1)) !== null) {
    const streamSlice = buffer.subarray(
      match.index + (rawLatin1.slice(match.index, match.index + 8).includes('\r\n') ? 8 : 7),
      match.index + match[0].length - 9
    );
    try {
      const inflated = zlib.inflateSync(streamSlice).toString('latin1');
      decodePdfTextChunks(inflated);
    } catch {
      decodePdfTextChunks(streamSlice.toString('latin1'));
    }
  }

  if (collected.length === 0) {
    decodePdfTextChunks(rawLatin1);
  }

  return collected.join(' ').replace(/\s+/g, ' ').trim();
}

const linkedinLlmSchema = z.object({
  headlineRewrite: z.string().min(10).max(260).optional(),
  aboutRewrite: z.string().min(20).max(1600).optional(),
  extraFixes: z.array(z.string().min(5).max(300)).max(4).optional(),
});

/**
 * Assisted LinkedIn Review (M12):
 * Stores URL as link only, explicitly explains why automated LinkedIn scraping is blocked,
 * parses pasted sections or PDF export, and outputs prioritized fixes + tailored rewrites.
 */
export async function reviewLinkedInProfile({
  userId,
  linkedinUrl = '',
  headline = '',
  about = '',
  experience = '',
  skills = '',
  projects = '',
  pastedFullText = '',
  pdfBuffer = null,
  skipLlm = false,
} = {}) {
  const cleanUrl = String(linkedinUrl || '').trim();
  if (cleanUrl && !/^https:\/\/([a-z0-9-]+\.)?linkedin\.com\/.+/i.test(cleanUrl)) {
    throw ApiError.badRequest(
      'LinkedIn profile URL must start with https://www.linkedin.com/... (link stored as reference only).'
    );
  }

  const profile = await CsMentorProfile.findOne({ userId });
  if (cleanUrl && profile) {
    profile.education = {
      ...(profile.education?.toObject?.() || profile.education || {}),
      linkedinUrl: cleanUrl,
    };
    await profile.save();
  }

  let extractedPdfText = '';
  let pdfExtractionNote = '';
  if (pdfBuffer) {
    extractedPdfText = extractTextFromPdfBuffer(pdfBuffer);
    if (extractedPdfText.length < 40) {
      pdfExtractionNote =
        'Uploaded PDF had minimal extractable text (possibly image-only or custom encoded). Paste your Headline, About, and Experience sections below for full section-by-section scoring.';
    }
  }

  const combinedText = [pastedFullText, extractedPdfText, headline, about, experience, skills, projects]
    .filter(Boolean)
    .join('\n')
    .trim();

  const savedUrl = cleanUrl || profile?.education?.linkedinUrl || '';

  if (combinedText.length < 20) {
    return {
      savedUrl,
      hasProfileContent: false,
      automaticCheckBlocked: true,
      scrapingDisclosure: LINKEDIN_SCRAPE_DISCLOSURE,
      pdfExtractionNote: pdfExtractionNote || undefined,
      prioritizedFixes: [
        {
          priority: 'high',
          section: 'Profile Input Required',
          issue: 'Only a link was provided — Room Zero cannot fetch logged-in LinkedIn pages.',
          fix: 'On LinkedIn click "More -> Save to PDF" and upload it here, or paste your Headline, About, Experience & Skills text directly.',
        },
      ],
      rewrites: {
        headline:
          'B.Sc. Computer Science | Full-Stack Developer (JavaScript, Node.js, React, MongoDB) | Bilingual (EN/FR)',
        about:
          'Computer Science graduate (B.Sc.) building dependable full-stack web applications with JavaScript, Node.js/Express, React, and MongoDB. Fluent in English and French, focused on writing maintainable, tested code and helping businesses launch reliable, mobile-friendly digital tools.',
        experienceBullets: [
          'Built and documented REST APIs with Express, Zod schema validation, and MongoDB data models.',
          'Shipped accessible, responsive React interfaces tested across desktop (1920px) and mobile (390px) viewports.',
        ],
      },
      summary: `${LINKEDIN_SCRAPE_DISCLOSURE} Your LinkedIn URL is saved as a reference link; paste profile text or upload a LinkedIn PDF for a complete audit.`,
    };
  }

  const lower = combinedText.toLowerCase();
  const hasBsc = /\b(b\.?sc|bachelor|computer\s+science|informatique|degree)\b/i.test(lower);
  const hasTechStack = /\b(javascript|react|node|express|mongodb|sql|python|docker|aws|git|api)\b/i.test(lower);
  const hasProofLinks = /\b(github\.com|live|demo|deployed|portfolio)\b/i.test(lower);
  const hasOutcomes = /\b(\d+%|\d+\+|built|shipped|reduced|improved|tested|deployed|automated)\b/i.test(lower);
  const hasBuzzwordsOnly = /\b(aspiring|passionate learner|seeking opportunities only|hardworking student)\b/i.test(lower);

  const prioritizedFixes = [];
  if (!headline && pastedFullText.length < 120) {
    prioritizedFixes.push({
      priority: 'high',
      section: 'Headline',
      issue: 'Headline missing or too vague.',
      fix: 'Lead with your B.Sc. Computer Science, core stack (JS/Node/React/MongoDB), and problem you solve rather than "Student / Aspiring".',
    });
  } else if (hasBuzzwordsOnly) {
    prioritizedFixes.push({
      priority: 'high',
      section: 'Headline / About',
      issue: 'Uses passive phrases ("aspiring" / "seeking opportunities") instead of verifiable engineering skills.',
      fix: 'Replace passive wording with specific stack + shipped deliverables + EN/FR advantage.',
    });
  }

  if (!hasBsc) {
    prioritizedFixes.push({
      priority: 'high',
      section: 'Education',
      issue: 'Completed B.Sc. in Computer Science is not highlighted clearly.',
      fix: 'Place your completed B.Sc. Computer Science prominently in Education and mention core CS foundations.',
    });
  }

  if (!hasProofLinks) {
    prioritizedFixes.push({
      priority: 'high',
      section: 'Featured / Projects',
      issue: 'No GitHub repo links or live project demos detected.',
      fix: 'Pin 2–3 public repositories with clean READMEs, automated tests, and live deployment links in LinkedIn Featured.',
    });
  }

  if (!hasOutcomes) {
    prioritizedFixes.push({
      priority: 'medium',
      section: 'Experience / Projects',
      issue: 'Descriptions lack concrete action verbs and measurable engineering proof.',
      fix: 'Rewrite bullets using Action + Tech Stack + Test/Outcome structure.',
    });
  }

  if (!hasTechStack) {
    prioritizedFixes.push({
      priority: 'high',
      section: 'Skills',
      issue: 'Missing searchable technical keywords (JavaScript, Node.js, Express, React, MongoDB, Git, REST APIs).',
      fix: 'Add your real practiced stack keywords to Skills and reorder top 3 pinned skills cleanly.',
    });
  }

  if (prioritizedFixes.length === 0) {
    prioritizedFixes.push({
      priority: 'nice_to_have',
      section: 'Proof & Consistency',
      issue: 'Solid baseline structure found.',
      fix: 'Attach fresh test screenshots/live demo links as each Room Zero Build stage completes.',
    });
  }

  const defaultRewrites = {
    headline:
      'B.Sc. Computer Science | Full-Stack Developer (JavaScript, React, Node.js, Express, MongoDB) | Bilingual EN/FR',
    about:
      'Computer Science graduate (B.Sc.) focused on full-stack web engineering with JavaScript, React, Node.js/Express, and MongoDB. Bilingual in English and French, I value tested, maintainable code over copy-pasted boilerplate and ship accessible web apps backed by clear documentation and Git history.',
    experienceBullets: [
      'Engineered modular REST endpoints with Express, Zod request validation, and MongoDB schemas with zero hardcoded secrets.',
      'Built responsive React interfaces verified across desktop and mobile viewports with clean Git commits and automated tests.',
      'Delivered plain-language bilingual documentation and practical web audit fixes for small organizations.',
    ],
  };

  let llmEnhancement = null;
  if (!skipLlm) {
    const res = await callGroqJson({
      purpose: 'chat_fast',
      schema: linkedinLlmSchema,
      systemPrompt:
        'You are a candid technical recruiter & CS mentor. Output strict JSON with keys headlineRewrite, aboutRewrite, extraFixes. Never fabricate degrees, jobs, or companies the candidate did not state. They hold a completed B.Sc. in Computer Science and are building JavaScript/MERN skills, bilingual EN/FR.',
      userPrompt: `Review this LinkedIn content cleanly:\nHeadline: ${headline || '(not separated)'}\nAbout: ${about || '(not separated)'}\nCombined profile text:\n${combinedText.slice(0, 2200)}`,
    });
    if (res?.ok && res?.data) {
      llmEnhancement = res.data;
    }
  }

  if (Array.isArray(llmEnhancement?.extraFixes)) {
    for (const fx of llmEnhancement.extraFixes.slice(0, 2)) {
      prioritizedFixes.push({ priority: 'medium', section: 'Profile Polish', issue: 'Recruiter clarity', fix: fx });
    }
  }

  const rewrites = {
    headline: llmEnhancement?.headlineRewrite || defaultRewrites.headline,
    about: llmEnhancement?.aboutRewrite || defaultRewrites.about,
    experienceBullets: defaultRewrites.experienceBullets,
  };

  if (profile) {
    profile.education = {
      ...(profile.education?.toObject?.() || profile.education || {}),
      cvStatus: profile.education?.cvStatus || 'reviewing',
    };
    await profile.save();
  }

  return {
    savedUrl,
    hasProfileContent: true,
    automaticCheckBlocked: true,
    scrapingDisclosure: LINKEDIN_SCRAPE_DISCLOSURE,
    pdfExtractionNote: pdfExtractionNote || undefined,
    prioritizedFixes,
    rewrites,
    summary: `Reviewed ${combinedText.length} characters of supplied LinkedIn text (${prioritizedFixes.length} prioritized fixes prepared).`,
  };
}
