import { z } from 'zod';
import { CS_CONFIG } from '../config/csConfig.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsFriendNote } from '../models/CsFriendNote.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import {
  getAuthoritativeNow,
  addDaysToLocalDate,
  sanitizeTimezone,
} from './csClock.service.js';
import { ensureUserStagesInitialized } from './csStageCatalog.service.js';
import { performWebResearch } from './csWebResearch.service.js';
import { screenIllegalOrScamOpportunity } from './csOpportunity.service.js';
import { callGroqJson } from './groqService.js';
import { ApiError } from '../utils/ApiError.js';
import { evaluateAllM8SideHustles } from './csCareerNavigator.service.js';
import { HONEST_FIVE_YEAR_SCENARIOS } from '../config/careerRubricConfig.js';

export const VALID_BRANCH_FOCUSES = [
  'fullstack_ai_core',
  'cloud_devops',
  'appsec_security',
  'data_engineering',
  'ai_engineering',
  'qa_automation',
];

export const CAREER_PATHS_CATALOG = {
  corePath: {
    key: 'fullstack_ai_core',
    name: 'Full-Stack Web + Applied AI Workflows (Recommended Core)',
    summary:
      'Strong foundational choice when paired with fundamentals and product thinking — not bare syntax alone.',
    keepSkills: [
      'Problem decomposition',
      'Systematic debugging & tests',
      'System & database design',
      'Security & auth hygiene',
      'User/client communication',
      'Domain knowledge (payments/workflows)',
      'Reviewing & directing AI output',
    ],
    aiMultiplierTips: [
      'Use AI to explain error stack traces and suggest edge-case tests you still verify in a real sandbox.',
      'Never paste unreviewed AI code straight to production — read every line, state flow, and security check yourself.',
      'Master fundamentals (variables, functions, async, DOM, HTTP, SQL/NoSQL) first so you can catch when AI hallucinates.',
    ],
  },
  adjacentPaths: [
    {
      key: 'cloud_devops',
      name: 'Cloud & DevOps',
      reason:
        'AI apps and SaaS tools still depend on reliable servers, Docker containers, Linux, networking, and CI/CD pipelines.',
      overlapWithJs: 'Node tooling, Linux CLI, Git, environment variables, API health checks',
      whenToExplore: 'After Stage 8 (DOM & DevTools) + basic Node/Express backend deploy.',
    },
    {
      key: 'appsec_security',
      name: 'Cybersecurity & AppSec',
      reason:
        'AI lets beginners ship code faster, which multiplies injection bugs, auth leaks, and exposed secrets — defenders are scarcer.',
      overlapWithJs: 'Strict equality, input validation, HTTP auth headers, secret hygiene',
      whenToExplore: 'After mastering API authentication and database queries in Core stages.',
    },
    {
      key: 'data_engineering',
      name: 'Data Engineering',
      reason:
        'Clean data pipelines, schemas, and reliable ETL jobs power analytics and AI models alike; AI cannot guess messy business tables.',
      overlapWithJs: 'Arrays/Objects transforms (map/filter/reduce), JSON schemas, APIs',
      whenToExplore: 'After JavaScript Arrays/Objects + PostgreSQL/MongoDB foundations.',
    },
    {
      key: 'ai_engineering',
      name: 'Applied AI Engineering',
      reason:
        'Wiring LLM APIs, tool calling, Zod validation, evaluation harnesses, and fallback logic into reliable web products.',
      overlapWithJs: 'Async/await, fetch JSON APIs, schema validation, error handling',
      whenToExplore: 'After Stage 7 (Async & Fetch) + core backend routing.',
    },
    {
      key: 'qa_automation',
      name: 'QA & Test Automation',
      reason:
        'End-to-end Playwright scripts and API test suites catch bugs AI-written code misses and are often a faster entry lane.',
      overlapWithJs: 'Functions, assertions, DOM selectors, async timing',
      whenToExplore: 'Right after Stage 8 (Interactive Pages & Chrome DevTools).',
    },
  ],
};

export const EARNING_ROUTES_CATALOG = [
  {
    key: 'small_business_sites',
    title: 'Small-business websites & booking/payment tools',
    minStageOrder: 8,
    ngnRangeEstimate: 'Roughly ₦120,000–₦450,000 per verified site/integration (estimate only)',
    realisticNote: 'Requires solid DOM/CSS, mobile responsiveness, and deployed sample links.',
  },
  {
    key: 'automation_scripts',
    title: 'Automation scripts & repetitive workflow tools',
    minStageOrder: 6,
    ngnRangeEstimate: 'Roughly ₦50,000–₦250,000 per utility script or spreadsheet cleaner',
    realisticNote: 'Requires functions, arrays/objects, and basic Node/file handling.',
  },
  {
    key: 'maintenance_retainers',
    title: 'Site & app maintenance retainers',
    minStageOrder: 8,
    ngnRangeEstimate: 'Roughly ₦40,000–₦180,000/month per small business retainer',
    realisticNote: 'Focuses on uptime, dependency updates, bug fixes, and small UI tweaks.',
  },
  {
    key: 'freelance_bug_fixes',
    title: 'Freelance bug fixes & scoped feature tickets',
    minStageOrder: 7,
    ngnRangeEstimate: 'Roughly ₦35,000–₦200,000 per scoped ticket once you can debug cleanly',
    realisticNote: 'Depends on direct proof of work, GitHub history, and DevTools debugging.',
  },
  {
    key: 'internships',
    title: 'Paid internships & junior apprenticeships (Nigeria / remote)',
    minStageOrder: 9,
    ngnRangeEstimate: 'Roughly ₦80,000–₦350,000+/month locally (competitive; requires portfolio)',
    realisticNote: 'Do not apply half-ready; ship 3–5 clean projects with tests first.',
  },
  {
    key: 'open_source_bounties',
    title: 'Open-source contributions & small OSS bounties',
    minStageOrder: 6,
    ngnRangeEstimate: 'Varies widely — treat primarily as public proof of work, not steady rent',
    realisticNote: 'Builds verifiable commit history with real reviewers.',
  },
];

const EXTRA_SCAM_AND_HYPE_PATTERNS = [
  {
    re: /\b(make|earn|get)\s*(?:₦|ngn|\$|usd)?\s*[\d,.]+[km]?\s*(?:in|within|every)\s*(?:\d+\s*)?(?:hours?|days?|nights?|week)\b.*\b(?:easy|no skill|zero coding|sleeping|fast)\b/i,
    flag: 'Unrealistic fast-money claim',
  },
  {
    re: /\b(?:100%|guaranteed|sure|risk[- ]?free)\s*(?:profit|returns?|roi|wins?|odds|payout|daily income)\b/i,
    flag: 'Guaranteed return / risk-free income claim',
  },
  {
    re: /\b(?:double your money|ponzi|pyramid|mmm|hyip|refer\s*\d+\s*people|bring\s*\d+\s*people|matrix plan|registration fee to earn|pay to unlock)\b/i,
    flag: 'Ponzi / pyramid / fee-to-earn pattern',
  },
  {
    re: /\b(?:forex signal|binary option|crypto pump|arbitrage bot|sure odds|betting hack|100x memecoin|airdrop farm)\b/i,
    flag: 'High-risk speculative / predatory signal scheme',
  },
  {
    re: /\b(?:yahoo|carding|phishing|bypass kyc|stolen card|fake review|click farm|view bot|hack account|sell verified account|spam bot)\b/i,
    flag: 'Illegal fraud or platform Terms-of-Service abuse',
  },
];

const DISTRACTION_OR_SPECULATION_PATTERN =
  /\b(drop coding|quit coding|stop coding|forget javascript|memecoin|day trad|forex trad|sports bet|dropship|faceless tiktok|youtube automation|survey site|paid survey|switch to rust|switch to c\+\+|learn blockchain instead|buy crypto|stock tip|gambling|betting)\b/i;

const FINANCIAL_SPECULATION_PATTERN =
  /\b(memecoin|day trad|forex trad|sports bet|buy crypto|stock tip|gambling|betting|coin pump)\b/i;

const INTERMEDIATE_EARNING_PATTERN =
  /\b(charge|clients?|freelance|upwork|fiverr|saas|paystack|flutterwave|stripe|dashboard|retainer|agency|contract|remote job|internship|full[- ]?stack app|build websites? for businesses?|e-?commerce store|sell websites?|paid project)\b/i;

const AUTOMATION_SCRIPT_PATTERN =
  /\b(automation script|scrape|cli tool|node script|api script|workflow script)\b/i;

const BEGINNER_ALIGNED_PATTERN =
  /\b(javascript|\bjs\b|variables?|const\b|let\b|strings?|types?|github|readme|practice scripts?|study group|pair program|debug|small scripts?|document what you learn|build in public|open[- ]?source beginner|coding exercises?|console\.log|problem solving|portfolio notes|write code daily|tiny exercises?)\b/i;

const FRIEND_NOTE_POLISH_SCHEMA = z.object({
  stageFitReasoning: z.string().min(10).max(1200),
  suggestedAction: z.string().min(4).max(400),
});

export function detectFriendNoteRedFlags(rawText = '') {
  const base = screenIllegalOrScamOpportunity(rawText, rawText, '');
  const flags = [...(base.flags || [])];

  for (const rule of EXTRA_SCAM_AND_HYPE_PATTERNS) {
    if (rule.re.test(rawText) && !flags.includes(rule.flag)) {
      flags.push(rule.flag);
    }
  }

  return {
    isRedFlag: flags.length > 0,
    flags,
    explanation:
      flags.length > 0
        ? `Red flag detected (${flags.join('; ')}). This pattern puts your reputation, savings, and focus at risk and will NEVER be added to your study plan.`
        : 'Passed preliminary legitimacy & safety check.',
  };
}

/**
 * Generates an honest, balanced, dated AI-era Career Counsellor assessment with strict source provenance.
 */
export async function buildCareerAssessment({
  userId,
  user = null,
  concern = '',
  focusArea = '',
  timezone = CS_CONFIG.DEFAULT_TZ,
  explicitNow = null,
  useLiveSearch = true,
  searchFn = null,
  proactiveReason = '',
} = {}) {
  const tz = sanitizeTimezone(timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const nowDate = new Date(nowObj.epochMs);
  const asOfDate = nowObj.localDate;

  let currentStageOrder = 1;
  let currentStageTitle = 'JavaScript Basics I: Variables, Types & Strings';
  let stageSummaryNote = 'Starting right at Stage 1 fundamentals.';

  if (userId) {
    try {
      const [{ stageDocs }, profile] = await Promise.all([
        ensureUserStagesInitialized(userId, tz, nowDate),
        CsMentorProfile.findOne({ userId }).lean(),
      ]);
      const activeStage =
        stageDocs.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
        stageDocs[0];
      if (activeStage) {
        currentStageOrder = Number(activeStage.order || 1);
        currentStageTitle = activeStage.title || currentStageTitle;
        stageSummaryNote = `You are currently on Stage ${currentStageOrder}: ${currentStageTitle}.`;
      }
      if (profile) {
        await CsMentorProfile.updateOne(
          { userId },
          { $set: { 'careerCounsellorState.lastAssessmentDate': asOfDate } }
        ).catch(() => {});
      }
    } catch {
      // Keep safe defaults if stage init is skipped in standalone assessment tests
    }
  }

  let liveSources = [];
  if (useLiveSearch !== false) {
    const query =
      focusArea && String(focusArea).trim().length >= 3
        ? `software engineer ${focusArea} AI coding entry level demand`
        : 'AI coding tools junior full stack software engineer job market demand';
    try {
      const res = await (searchFn || performWebResearch)(query, { maxResults: 4 });
      if (Array.isArray(res?.results)) {
        liveSources = res.results
          .filter((r) => r?.url && r?.title)
          .slice(0, 4)
          .map((r) => ({
            title: String(r.title).slice(0, 140),
            url: String(r.url),
            snippet: String(r.snippet || '').slice(0, 260),
            provider: String(r.provider || 'web'),
          }));
      }
    } catch {
      liveSources = [];
    }
  }

  const knowledgeSource = liveSources.length > 0 ? 'live_search' : 'general_knowledge';
  const knowledgeLabel =
    liveSources.length > 0
      ? `As of ${asOfDate} · Live public web search (${liveSources.length} source${liveSources.length === 1 ? '' : 's'}). Core Groq chat model itself has no built-in browsing.`
      : `As of ${asOfDate} · General engineering knowledge (live search unavailable or returned no links; Groq has no built-in real-time market feed).`;

  const honestAiVerdict =
    concern && /replace|afraid|scared|obsolete|improves?/i.test(concern)
      ? `As of ${asOfDate}, AI tools are raising the bar for shallow syntax-only beginners — copying tutorials alone is harder to get hired with now. Full-stack is still a strong foundation if you learn decomposition, debugging, security, data modeling, and how to review AI code instead of skipping basics.`
      : `As of ${asOfDate}, full-stack engineering stays relevant as a base when paired with strong fundamentals, testing, system design, security, and practical AI tooling. AI speeds up boilerplate, so your real edge comes from owning problems end-to-end.`;

  const whatIDoNotKnow = [
    `I cannot verify live ${asOfDate} hiring conversion rates or local Nigerian agency pricing without you checking active job boards and client quotes.`,
    'I do not know which specific AI model releases will ship 12–24 months from now, so building transferable fundamentals matters more than chasing one tool.',
    'No mentor can predict guaranteed freelance turnaround time until you have deployed working demos and tested outreach directly.',
  ];

  const earningRoutes = EARNING_ROUTES_CATALOG.map((r) => {
    const stageReady = currentStageOrder >= r.minStageOrder;
    return {
      key: r.key,
      title: r.title,
      minStageOrder: r.minStageOrder,
      stageReady,
      stageHint: stageReady
        ? `Ready to explore (Stage ${r.minStageOrder}+ met)`
        : `Unlocks after Stage ${r.minStageOrder} (currently Stage ${currentStageOrder})`,
      ngnRangeEstimate: r.ngnRangeEstimate,
      realisticNote: r.realisticNote,
    };
  });

  const disclaimers = [
    'No income guarantees: Naira figures are rough estimates based on typical beginner-to-junior project scope, not promised earnings.',
    'Zero tolerance for scams or shortcuts — avoid any scheme promising fast guaranteed returns.',
    'Career & technical educational guidance only — not licensed financial, legal, or tax advice.',
  ];

  const card = {
    type: 'paths_and_earning',
    asOfDate,
    knowledgeSource,
    knowledgeLabel,
    proactiveReason: proactiveReason || '',
    currentStageOrder,
    currentStageTitle,
    stageSummaryNote,
    honestAiVerdict,
    corePath: CAREER_PATHS_CATALOG.corePath,
    aiMultiplierTips: CAREER_PATHS_CATALOG.corePath.aiMultiplierTips,
    whatIDoNotKnow,
    adjacentPaths: CAREER_PATHS_CATALOG.adjacentPaths,
    earningRoutes,
    m8Evaluations: evaluateAllM8SideHustles(),
    fiveYearView: HONEST_FIVE_YEAR_SCENARIOS,
    sources: liveSources,
    disclaimers,
  };

  return {
    assessment: card,
    card,
  };
}

/**
 * Pure trigger detector for proactive in-chat Career Counsellor check-ins.
 */
export function evaluateProactiveCareerCheckInTrigger(profile = null, stateSnapshot = null, nowObj = null) {
  if (!profile) {
    return { shouldSend: false, reason: 'no_profile' };
  }
  const ccs = profile.careerCounsellorState || {};
  if (ccs.proactiveOptOut) {
    return { shouldSend: false, reason: 'opt_out' };
  }

  const nowMs = nowObj?.epochMs || Date.now();
  if (ccs.lastProactiveCheckInAt) {
    const elapsedMs = nowMs - new Date(ccs.lastProactiveCheckInAt).getTime();
    const cooldownMs = CS_CONFIG.CAREER_COUNSELLOR.PROACTIVE_COOLDOWN_DAYS * 86400000;
    if (elapsedMs < cooldownMs) {
      return { shouldSend: false, reason: 'cooldown' };
    }
  }

  // Trigger 1: learner explicitly voiced AI/career fear during onboarding
  const fearsText = String(profile?.onboarding?.fears || '').trim();
  if (
    profile.onboardingCompleted === true &&
    fearsText &&
    /(ai|replace|fear|scared|behind|future|obsolete|worth learning)/i.test(fearsText) &&
    ccs.lastProactiveReason !== 'fear_in_onboarding'
  ) {
    return { shouldSend: true, reason: 'fear_in_onboarding' };
  }

  // Trigger 2: passed a real stage test (not diagnostic test-out)
  const stages = Array.isArray(stateSnapshot?.stages) ? stateSnapshot.stages : [];
  const passedRealStage = stages.some(
    (s) => s.status === 'passed' && s.lastTestScore !== null && s.lastTestScore !== undefined
  );
  if (passedRealStage && !ccs.lastProactiveCheckInAt) {
    return { shouldSend: true, reason: 'stage_milestone' };
  }

  // Trigger 3: been on an active stage >= PROACTIVE_MIN_DAYS_ON_STAGE days without a proactive check-in
  const daysElapsed = Number(stateSnapshot?.currentStage?.daysElapsed || 0);
  if (daysElapsed >= CS_CONFIG.CAREER_COUNSELLOR.PROACTIVE_MIN_DAYS_ON_STAGE) {
    return { shouldSend: true, reason: 'time_cadence' };
  }

  return { shouldSend: false, reason: 'not_due' };
}

/**
 * Emits a proactive Career Counsellor check-in message + paths card inside the primary thread when due.
 */
export async function maybeEmitProactiveCareerCheckIn(
  userId,
  user = null,
  stateSnapshot = null,
  opts = {}
) {
  const profile = await CsMentorProfile.findOne({ userId });
  if (!profile) {
    return { sent: false, reason: 'no_profile' };
  }

  const tz = sanitizeTimezone(profile.timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, opts.explicitNow);
  const trigger = opts.force
    ? { shouldSend: true, reason: opts.reason || 'manual_checkin' }
    : evaluateProactiveCareerCheckInTrigger(profile.toObject(), stateSnapshot, nowObj);

  if (!trigger.shouldSend) {
    return { sent: false, reason: trigger.reason };
  }

  let primaryThread = await CsMentorThread.findOne({
    userId,
    archived: { $ne: true },
    isPrimary: true,
  }).sort({ lastMessageAt: -1 });

  if (!primaryThread) {
    primaryThread = await CsMentorThread.findOne({
      userId,
      archived: { $ne: true },
    }).sort({ lastMessageAt: -1 });
  }

  if (!primaryThread) {
    // Wait until initial primary thread exists so welcome flow runs cleanly
    return { sent: false, reason: 'no_thread_yet' };
  }

  const { card } = await buildCareerAssessment({
    userId,
    user,
    concern:
      trigger.reason === 'fear_in_onboarding'
        ? 'Will AI replace full-stack developers as I start out?'
        : 'Honest career direction & earning routes check-in',
    timezone: tz,
    explicitNow: opts.explicitNow,
    useLiveSearch: opts.useLiveSearch === true,
    searchFn: opts.searchFn || null,
    proactiveReason: trigger.reason,
  });

  const leadByReason = {
    fear_in_onboarding:
      `You mentioned worrying about fast-moving AI while starting out (${nowObj.localDate}), so I put an honest breakdown here before you waste energy guessing.`,
    stage_milestone:
      `Since you cleared a real stage test cleanly (${nowObj.localDate}), here is how full-stack and adjacent paths fit where you are right now.`,
    time_cadence:
      `Quick career check-in (${nowObj.localDate}): as you put in steady days, here is what holds value against AI and what routes open up next.`,
    manual_checkin:
      `Here is an updated, grounded check-in (${nowObj.localDate}) on full-stack in the AI era, adjacent tech branches, and realistic earning routes.`,
  };

  const content =
    `${leadByReason[trigger.reason] || leadByReason.manual_checkin}\n\n` +
    `Short version: full-stack stays solid **if** you build problem-solving, debugging, security, and AI-review habits instead of only copying syntax. Explore the options in the card below or tap one to preview how it fits your plan — no income promises, and no need to leave Stage ${card.currentStageOrder} today.`;

  const nowDate = new Date(nowObj.epochMs);
  const message = await CsMentorMessage.create({
    userId,
    threadId: primaryThread._id,
    role: 'assistant',
    content,
    sources: card.sources || [],
    cards: [card],
    voiceUsed: 'mentor',
    createdAt: nowDate,
  });

  primaryThread.lastMessageAt = nowDate;
  primaryThread.messageCount = (primaryThread.messageCount || 0) + 1;
  await primaryThread.save();

  await CsMentorProfile.updateOne(
    { userId },
    {
      $set: {
        'careerCounsellorState.lastProactiveCheckInAt': nowDate,
        'careerCounsellorState.lastProactiveReason': trigger.reason,
        'careerCounsellorState.lastAssessmentDate': nowObj.localDate,
      },
    }
  );

  return {
    sent: true,
    reason: trigger.reason,
    message: message.toObject(),
    card,
  };
}

async function createProposedPlanFromSnapshot(userId, tz, nowObj, threadId, {
  summaryPrefix,
  nextAction,
  changeReason,
  branchFocus = null,
}) {
  const { stageDocs } = await ensureUserStagesInitialized(userId, tz, new Date(nowObj.epochMs));
  const [profile, latestVer] = await Promise.all([
    CsMentorProfile.findOne({ userId }).lean(),
    CsPlanVersion.findOne({ userId }).sort({ version: -1 }).lean(),
  ]);

  const dailyHours = profile?.onboarding?.dailyAvailableHours || 2.5;
  const nextVer = (latestVer?.version || 0) + 1;

  await CsPlanVersion.updateMany(
    { userId, status: 'proposed' },
    { $set: { status: 'superseded' } }
  );

  let cursorDate = nowObj.localDate;
  const activeOrUpcoming = stageDocs.filter((s) => s.status !== 'passed').slice(0, 5);
  const stagesSnapshot = activeOrUpcoming.map((s) => {
    const plannedDays = Math.max(1, Number(s.plannedDays || 4));
    const startLocalDate = cursorDate;
    const targetEndLocalDate = addDaysToLocalDate(cursorDate, Math.max(1, plannedDays - 1));
    cursorDate = addDaysToLocalDate(targetEndLocalDate, 1);
    return {
      stageId: s.stageId,
      title: s.title,
      plannedDays,
      plannedHours: Number(s.plannedHours || 6),
      startLocalDate,
      targetEndLocalDate,
    };
  });

  const proposed = await CsPlanVersion.create({
    userId,
    version: nextVer,
    status: 'proposed',
    summary: summaryPrefix,
    dailyHours,
    scheduleConstraints: profile?.onboarding?.commitments || '',
    stagesSnapshot,
    nextAction:
      nextAction ||
      `Continue ${stagesSnapshot[0]?.title || 'Stage 1'} while applying this focused habit.`,
    changeReason,
    sourceThreadId: threadId || null,
    acceptedAt: null,
  });

  const planCard = {
    type: 'plan',
    planId: String(proposed._id),
    version: proposed.version,
    status: 'proposed',
    requiresApproval: true,
    summary: proposed.summary,
    dailyHours: proposed.dailyHours,
    scheduleConstraints: proposed.scheduleConstraints,
    changeReason: proposed.changeReason,
    stagesSnapshot: proposed.stagesSnapshot,
    nextAction: proposed.nextAction,
    branchFocus: branchFocus || profile?.careerCounsellorState?.preferredBranchFocus || 'fullstack_ai_core',
  };

  return { proposed, planCard };
}

/**
 * Evaluates a friend's suggestion or money tip strictly against red flags, distractions, and active stage prerequisites.
 * Proposes a CsPlanVersion ONLY when relevanceVerdict === 'relevant_now'.
 */
export async function evaluateAndSaveFriendNote({
  userId,
  user = null,
  noteText,
  sourceLabel = 'Friend',
  threadId = null,
  timezone = CS_CONFIG.DEFAULT_TZ,
  explicitNow = null,
  useLlm = true,
} = {}) {
  const rawText = String(noteText || '').trim();
  if (rawText.length < 3) {
    throw ApiError.badRequest('Share at least a short sentence about what your friend suggested.');
  }

  const tz = sanitizeTimezone(timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const [{ stageDocs }, redFlag] = await Promise.all([
    ensureUserStagesInitialized(userId, tz, nowDate),
    Promise.resolve(detectFriendNoteRedFlags(rawText)),
  ]);

  const activeStage =
    stageDocs.find((s) => ['active', 'ready_for_test', 'testing', 'revision'].includes(s.status)) ||
    stageDocs[0];
  const stageId = activeStage?.stageId || 's1_js_vars';
  const stageOrder = Number(activeStage?.order || 1);
  const stageTitle = activeStage?.title || 'JavaScript Basics I: Variables, Types & Strings';

  let relevanceVerdict = 'save_for_later';
  let category = 'early_but_valid';
  let stageFitReasoning = '';
  let unlockStageHint = '';
  let suggestedAction = '';
  let disclaimer = '';
  let planProposalAction = 'none';
  let proposedPlan = null;
  let planCard = null;

  if (redFlag.isRedFlag) {
    relevanceVerdict = 'red_flag_scam';
    category = 'get_rich_quick_scam';
    stageFitReasoning =
      `This triggers red flags (${redFlag.flags.join('; ')}). Real software leverage never comes with guaranteed overnight returns or bypass tricks — keeping this completely out of your study plan protects your money, time, and reputation.`;
    suggestedAction = 'Skip this completely and stay focused on verifiable programming skills.';
    disclaimer = 'Zero tolerance for scams, Ponzi patterns, or guaranteed-return pitches.';
  } else if (DISTRACTION_OR_SPECULATION_PATTERN.test(rawText)) {
    const isSpeculation = FINANCIAL_SPECULATION_PATTERN.test(rawText);
    relevanceVerdict = 'off_track';
    category = isSpeculation ? 'financial_speculation' : 'distraction';
    stageFitReasoning = isSpeculation
      ? `Chasing short-term ${rawText.slice(0, 60)} trades or bets pulls focus away from building durable engineering skills you control. Keeping your active ${stageTitle} plan untouched.`
      : `Switching lanes right now would fracture your momentum in Stage ${stageOrder} (${stageTitle}) without compounding toward real full-stack capability. Logged for reference, not added to your plan.`;
    suggestedAction = `Ignore the detour and put your next focused block into ${stageTitle}.`;
    disclaimer = isSpeculation
      ? 'Career focus check only — not licensed financial or investment advice.'
      : '';
  } else {
    const needsIntermediate = INTERMEDIATE_EARNING_PATTERN.test(rawText);
    const needsAutomation = AUTOMATION_SCRIPT_PATTERN.test(rawText);
    const fitsBeginner = BEGINNER_ALIGNED_PATTERN.test(rawText);

    let requiredStageOrder = 8;
    if (needsIntermediate) {
      requiredStageOrder = 8;
    } else if (needsAutomation) {
      requiredStageOrder = 6;
    } else if (fitsBeginner) {
      requiredStageOrder = 1;
    }

    if (stageOrder >= requiredStageOrder && (fitsBeginner || needsAutomation || needsIntermediate)) {
      relevanceVerdict = 'relevant_now';
      category = 'legitimate_skill_aligned';
      stageFitReasoning =
        `This lines up well with where you are right now on Stage ${stageOrder} (${stageTitle}). Practicing concrete skills like this reinforces fundamentals cleanly, so I proposed an updated plan draft below for your OK.`;
      suggestedAction =
        'Review the proposed Plan Card below and hit Accept Plan if you want to fold this habit into your weekly focus.';

      const planRes = await createProposedPlanFromSnapshot(userId, tz, nowObj, threadId, {
        summaryPrefix: `Incorporate your friend's practical tip into your current stage: "${rawText.slice(0, 180)}" alongside ${stageTitle}.`,
        nextAction: `Pair ${stageTitle} practice with this concrete habit: ${rawText.slice(0, 140)}`,
        changeReason: `Incorporated relevant friend note (${String(sourceLabel || 'Friend').slice(0, 40)})`,
      });
      proposedPlan = planRes.proposed;
      planCard = planRes.planCard;
      planProposalAction = 'proposed_plan';
    } else {
      relevanceVerdict = 'save_for_later';
      category = 'early_but_valid';
      unlockStageHint = `Revisit once you reach Stage ${requiredStageOrder} (currently on Stage ${stageOrder}: ${stageTitle}).`;
      stageFitReasoning =
        `Not a scam — it is a real avenue once core JavaScript and interactive web apps click. On Stage ${stageOrder} (${stageTitle}), jumping into client apps/freelancing right now will feel overwhelming and stall fundamentals, so I saved it for later without changing your plan.`;
      suggestedAction = `Keep practicing ${stageTitle} first; re-check this tip after Stage ${requiredStageOrder}.`;
    }
  }

  // Optional Groq explanation polish (never mutates verdict, redFlags, or plan decisions)
  if (
    useLlm !== false &&
    process.env.GROQ_API_KEY &&
    relevanceVerdict !== 'red_flag_scam'
  ) {
    try {
      const polished = await callGroqJson({
        feature: 'general_json',
        systemPrompt:
          'Refine this friend-advice verdict into warm, clear plain English (no hype, no emojis, no income guarantees). Output JSON { "stageFitReasoning": string, "suggestedAction": string }.',
        userPrompt: JSON.stringify({
          rawText,
          sourceLabel,
          currentStage: { stageId, stageOrder, stageTitle },
          verdict: relevanceVerdict,
          unlockStageHint,
          baselineReasoning: stageFitReasoning,
          baselineAction: suggestedAction,
        }),
        maxTokens: 320,
      });
      const valid = FRIEND_NOTE_POLISH_SCHEMA.safeParse(polished);
      if (valid.success) {
        stageFitReasoning = valid.data.stageFitReasoning;
        suggestedAction = valid.data.suggestedAction;
      }
    } catch {
      // Keep deterministic wording safely
    }
  }

  const friendNoteDoc = await CsFriendNote.create({
    userId,
    rawText,
    sourceLabel: String(sourceLabel || 'Friend').trim().slice(0, 100) || 'Friend',
    relevanceVerdict,
    category,
    evaluatedAtStageId: stageId,
    evaluatedAtStageOrder: stageOrder,
    unlockStageHint,
    suggestedAction,
    planProposalAction,
    disclaimer,
    redFlags: redFlag.flags || [],
    stageFitReasoning,
    incorporatedIntoPlanVersionId: proposedPlan ? proposedPlan._id : null,
  });

  await CsDecisionJournal.create({
    userId,
    localDate: nowObj.localDate,
    category: 'opportunity_gatekeeper',
    decisionTitle: `Friend Note (${sourceLabel}): ${rawText.slice(0, 80)}`,
    verdict: relevanceVerdict.toUpperCase(),
    reasoning: stageFitReasoning,
    expectedOutcome: suggestedAction,
    mentalModelApplied: 'Circle of Competence & Stage Prerequisites',
  }).catch(() => {});

  const friendNote = friendNoteDoc.toObject();
  const card = {
    type: 'friend_note_verdict',
    noteId: String(friendNote._id),
    sourceLabel: friendNote.sourceLabel,
    verdict: relevanceVerdict,
    category,
    evaluatedAtStageOrder: stageOrder,
    unlockStageHint,
    redFlags: friendNote.redFlags || [],
    reasoning: stageFitReasoning,
    suggestedAction,
    disclaimer,
    planProposalAction,
    incorporatedIntoPlan: Boolean(proposedPlan),
    proposedPlanId: proposedPlan ? String(proposedPlan._id) : null,
  };

  return {
    friendNote,
    proposedPlan: proposedPlan ? proposedPlan.toObject() : null,
    card,
    planCard,
  };
}

/**
 * Manually proposes a Plan Version for an already-evaluated legitimate friend note.
 * Strictly blocks red_flag_scam and off_track notes with HTTP 400.
 */
export async function incorporateFriendNoteIntoPlan(
  userId,
  noteId,
  { timezone = CS_CONFIG.DEFAULT_TZ, explicitNow = null } = {}
) {
  const note = await CsFriendNote.findOne({ _id: noteId, userId });
  if (!note) {
    throw ApiError.notFound('Friend note not found.');
  }

  if (['red_flag_scam', 'off_track'].includes(note.relevanceVerdict)) {
    throw ApiError.badRequest(
      'Red-flag or off-track advice cannot be incorporated into your study plan.'
    );
  }

  const tz = sanitizeTimezone(timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, explicitNow);

  const planRes = await createProposedPlanFromSnapshot(userId, tz, nowObj, null, {
    summaryPrefix: `Incorporate saved friend note (${note.sourceLabel}): "${note.rawText.slice(0, 180)}".`,
    nextAction: note.suggestedAction || `Apply "${note.rawText.slice(0, 120)}" carefully alongside your active stage.`,
    changeReason: `Incorporated friend note (${note.sourceLabel})`,
  });

  note.incorporatedIntoPlanVersionId = planRes.proposed._id;
  note.planProposalAction = 'proposed_plan';
  await note.save();

  return {
    friendNote: note.toObject(),
    plan: planRes.proposed.toObject(),
    card: planRes.planCard,
  };
}

/**
 * Updates preferred adjacent branch focus and emits a proposed Plan Card inside the chat thread.
 * Active stage durations stay intact until the user hits Accept Plan.
 */
export async function proposeAdjacentPathPlan(
  userId,
  { pathKey, timezone = CS_CONFIG.DEFAULT_TZ, threadId = null, explicitNow = null } = {}
) {
  if (!VALID_BRANCH_FOCUSES.includes(pathKey)) {
    throw ApiError.badRequest(`Invalid career path key "${pathKey}".`);
  }

  const tz = sanitizeTimezone(timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const pathInfo =
    pathKey === 'fullstack_ai_core'
      ? CAREER_PATHS_CATALOG.corePath
      : CAREER_PATHS_CATALOG.adjacentPaths.find((p) => p.key === pathKey);

  await CsMentorProfile.findOneAndUpdate(
    { userId },
    {
      $set: { 'careerCounsellorState.preferredBranchFocus': pathKey },
      $setOnInsert: { userId },
    },
    { upsert: true, new: true }
  );

  let targetThread = threadId
    ? await CsMentorThread.findOne({ _id: threadId, userId })
    : await CsMentorThread.findOne({ userId, archived: { $ne: true }, isPrimary: true }).sort({
        lastMessageAt: -1,
      });

  const { proposed, planCard } = await createProposedPlanFromSnapshot(
    userId,
    tz,
    nowObj,
    targetThread?._id || null,
    {
      summaryPrefix: `Keep core JavaScript Stages 1–8 intact, with your next specialization aimed toward ${pathInfo?.name || pathKey}.`,
      nextAction: `Finish your current active JS stage cleanly; after fundamentals click, explore ${pathInfo?.name || pathKey}.`,
      changeReason: `Career branch focus: ${pathInfo?.name || pathKey}`,
      branchFocus: pathKey,
    }
  );

  let savedMessage = null;
  if (targetThread) {
    const msgText =
      `I drafted an updated plan keeping your core JavaScript foundation first, with **${pathInfo?.name || pathKey}** set as your target branch after fundamentals.\n\n` +
      `${pathInfo?.overlapWithJs ? `Why it fits: ${pathInfo.overlapWithJs}. ` : ''}` +
      `Tap **Accept Plan** on the card below to pin this focus.`;

    const doc = await CsMentorMessage.create({
      userId,
      threadId: targetThread._id,
      role: 'assistant',
      content: msgText,
      cards: [planCard],
      voiceUsed: 'mentor',
      createdAt: nowDate,
    });
    savedMessage = doc.toObject();
    targetThread.lastMessageAt = nowDate;
    targetThread.messageCount = (targetThread.messageCount || 0) + 1;
    await targetThread.save();
  }

  return {
    preferredBranchFocus: pathKey,
    pathInfo,
    plan: proposed.toObject(),
    card: planCard,
    message: savedMessage,
  };
}

export async function listFriendNotes(userId) {
  return CsFriendNote.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
}

export async function updateCareerCounsellorSettings(userId, patch = {}) {
  const updates = {};
  if (typeof patch.proactiveOptOut === 'boolean') {
    updates['careerCounsellorState.proactiveOptOut'] = patch.proactiveOptOut;
  }
  if (patch.preferredBranchFocus && VALID_BRANCH_FOCUSES.includes(patch.preferredBranchFocus)) {
    updates['careerCounsellorState.preferredBranchFocus'] = patch.preferredBranchFocus;
  }
  const profile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    {
      ...(Object.keys(updates).length > 0 ? { $set: updates } : {}),
      $setOnInsert: { userId },
    },
    { upsert: true, new: true }
  );
  return {
    careerCounsellorState: profile?.careerCounsellorState || null,
  };
}
