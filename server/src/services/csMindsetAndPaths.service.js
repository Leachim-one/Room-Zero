import { CsMindsetSnapshot } from '../models/CsMindsetSnapshot.js';
import { CsEntrepreneurIdea } from '../models/CsEntrepreneurIdea.js';
import { CsFocusedTrackProgress } from '../models/CsFocusedTrackProgress.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CsDailySchedule } from '../models/CsDailySchedule.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsBuildReview } from '../models/CsBuildReview.js';
import { CsQuest } from '../models/CsQuest.js';
import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsDirectionPlan } from '../models/CsDirectionPlan.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsFounderBook } from '../models/CsFounderBook.js';
import { USER_AMBITION_VERBATIM } from '../config/csMentorPrompt.js';
import { getOrCreateProfile, buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { getMoneyOverviewAndLedger } from './csCurrency.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { callGroqJson } from './groqService.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

export const CORE_MINDSET_BELIEFS = [
  'Life is unfair — effort never guarantees an easy break, yet giving up guarantees leaving your full potential untested.',
  'Aim at the very top (2B.A), measure every day strictly by moving one concrete rung upward.',
  'Consistency compounds exponentially across years; one protected 1h Learn -> 2h Build rhythm beats 2 days of burnout hype.',
];

export const FOCUSED_TRACKS_CATALOG = {
  investing_stocks: {
    id: 'investing_stocks',
    title: 'Investing Fundamentals (Stocks — Educational Only)',
    disclaimer:
      'EDUCATIONAL ONLY — NOT FINANCIAL ADVICE OR INVESTMENT SOLICITATION. Stock prices fluctuate and capital is always at risk. Never invest rent, food, or emergency money; build stable skills and active cashflow (Horizon 1) first.',
    connectionToDirection:
      'In Horizons 2 & 3, surplus business & software cashflow needs smart capital allocation rather than sitting idle or disappearing into get-rich-quick traps.',
    lessons: [
      {
        id: 'inv_1',
        title: '1. Ownership Economics: What a Stock Actually Is',
        summary:
          'A share is fractional ownership in a real business — NOT a lottery ticket or crypto pump chart. Long-term stock returns follow real business earnings growth and cash generation.',
        keyConcept: 'Intrinsic Business Value vs Short-Term Market Price Noise',
        practiceTask: 'Pick one public company you already understand (e.g. Microsoft or MTN Nigeria) and write 2 lines on how it earns money.',
      },
      {
        id: 'inv_2',
        title: '2. Why Beginners Lose Money (Risk, Volatility & Hype)',
        summary:
          'Chasing green candles, borrowed leverage, Telegram "guaranteed ROI" channels, or putting money you need next month into volatile single stocks forces panic selling at a loss.',
        keyConcept: 'Permanent Capital Loss vs Temporary Drawdowns',
        practiceTask: 'List the 3 psychological traps that wipe out first-time retail investors.',
      },
      {
        id: 'inv_3',
        title: '3. Emergency Runway First & Index Funds vs Single Stocks',
        summary:
          'Before buying a single stock: clear high-interest debt, hold an emergency liquid buffer, and understand why broad low-fee market index ETFs (e.g., S&P 500 tracking funds) exist for passive diversification.',
        keyConcept: 'Margin of Safety & Diversification (Buffett / Bogle Foundations)',
        practiceTask: 'Calculate what 6 months of personal essential expenses equals as your pre-investing cash buffer target.',
      },
      {
        id: 'inv_4',
        title: '4. Reading Simple Business Financials',
        summary:
          'Understand 4 plain numbers: Revenue (sales), Net Profit Margin, Debt vs Cash, and Free Cash Flow — the actual fuel behind compounding.',
        keyConcept: 'Competitive Moat & Cash Generation Quality',
        practiceTask: 'Look up public revenue and net profit margin for 1 tech company using Yahoo Finance or company investor relations.',
      },
      {
        id: 'inv_5',
        title: '5. Regulated Nigerian (NGX) & USD Access Awareness',
        summary:
          'Compare NGX local equities (naira dividends vs currency inflation) vs SEC/FINRA-regulated global brokers. Always verify regulatory licensing independently before depositing anywhere.',
        keyConcept: 'Counterparty Safety, Currency Hedging & Fee Drag',
        practiceTask: 'Verify regulatory license wording on any broker you study (never trust unverified social DM brokers).',
      },
    ],
  },
  cloud_zero_to_one: {
    id: 'cloud_zero_to_one',
    title: 'Cloud Infrastructure Zero-to-One (Mapped to Direction 3.3)',
    disclaimer: 'Practical engineering foundation aligned with deploying Horizon 1 remote & SaaS apps cleanly from Nigeria.',
    connectionToDirection:
      'Turns local localhost MERN code into globally reachable, monitored, SSL-secured production systems clients can test and pay for.',
    lessons: [
      {
        id: 'cld_1',
        title: '1. How Clients Reach Your App (DNS, HTTPS, Ports & Reverse Proxies)',
        summary:
          'Understand what actually happens when someone opens your domain: DNS A/CNAME records -> TLS/SSL encryption -> Nginx/Cloudflare proxy -> Node server listening on a port.',
        keyConcept: 'HTTP Lifecycle, TLS Termination & Production Ports',
        practiceTask: 'Trace DNS lookup & TLS headers of an existing live site using curl -I.',
      },
      {
        id: 'cld_2',
        title: '2. Managed Platforms vs VPS vs Serverless Economics',
        summary:
          'Learn when to ship on Render/Railway/Vercel/Cloudflare Workers (free tier to ~₦7,500/mo at ~₦1,500/$) vs managing a Hetzner/DigitalOcean Linux Ubuntu VPS (~₦6,000–₦9,000/mo for full control).',
        keyConcept: 'Naira Cost vs Operational Overhead for Solo Builders',
        practiceTask: 'Write down how you deploy both React static frontend and Express API cleanly with zero exposed secrets.',
      },
      {
        id: 'cld_3',
        title: '3. Containers & Docker Without Fear',
        summary:
          'A Dockerfile packages OS runtime + Node + dependencies so your app stops breaking with "worked on my machine". Learn multi-stage builds, EXPOSE, and `.dockerignore`.',
        keyConcept: 'Reproducible Build Environments',
        practiceTask: 'Write a minimal 12-line Dockerfile for a Node Express health endpoint.',
      },
      {
        id: 'cld_4',
        title: '4. Environment Variables, Secrets & Automated Backups',
        summary:
          'Keep `MONGO_URI`, `JWT_SECRET`, and payment keys out of git forever; enable MongoDB Atlas automated snapshots and health alerts.',
        keyConcept: 'Zero-Leak Deployment & Recovery Hygiene',
        practiceTask: 'Audit your own project README + `.env.example` using Build Verifier (`3.9`).',
      },
      {
        id: 'cld_5',
        title: '5. Logs, Uptime Alerts & CI Checks Before Merge',
        summary:
          'A 10-line GitHub Actions workflow running `npm test` + `vite build` on every push catches broken code before real paying users hit a 500 error.',
        keyConcept: 'Reliability as a Competitive Advantage',
        practiceTask: 'Run a full build + test checklist prior to every deployment.',
      },
    ],
  },
  ai_zero_to_one: {
    id: 'ai_zero_to_one',
    title: 'Applied AI Engineering & Agents Zero-to-One (Mapped to Direction 3.3)',
    disclaimer: 'Honest path answering your fear of AI: master reliable integration on top of real software engineering fundamentals.',
    connectionToDirection:
      'Turns your MERN web skills into AI-capable workflow systems (tool calling, structured JSON, streaming UI, evaluation) clients happily pay for.',
    lessons: [
      {
        id: 'ai_1',
        title: '1. How LLM APIs, Tokens, Latency & Context Windows Really Work',
        summary:
          'Demystifies AI completely: LLMs are stateless HTTP prediction APIs predicting next tokens from the prompt messages array you send. Your backend owns memory, auth, DB state, and permissions.',
        keyConcept: 'Stateless Inference + App-Owned Memory & Guardrails',
        practiceTask: 'Inspect Room Zero’s `groqService.js` to see timeouts, retry pools, and cost/token caps.',
      },
      {
        id: 'ai_2',
        title: '2. Structured JSON Outputs & Schema Validation (Zod)',
        summary:
          'Never trust raw prose from a model inside business workflows. Enforce strict JSON mode + Zod parsing + deterministic fallbacks when a provider returns bad data or hits a 429 rate limit.',
        keyConcept: 'AI Output as Untrusted External Input',
        practiceTask: 'Design a Zod schema enforcing `{ category, priority, actionSteps }` on user text.',
      },
      {
        id: 'ai_3',
        title: '3. How Real "AI Agents" & Tool Calling Actually Work Under the Hood',
        summary:
          'An agent is simply a loop: Model picks a backend function/tool -> your server validates authorization & runs safe deterministic code -> returns tool result -> model responds. Zero magic!',
        keyConcept: 'Bounded Agent Loops + Human-in-the-Loop Safety',
        practiceTask: 'List 2 safe read-only tools and 1 permission-gated write tool for an SME customer support assistant.',
      },
      {
        id: 'ai_4',
        title: '4. Streaming UX (SSE) & Grounded Retrieval (RAG Basics)',
        summary:
          'Why users tolerate latency when tokens stream smoothly via Server-Sent Events, and how injecting retrieved database facts prevents hallucination.',
        keyConcept: 'Grounding Over Prompt Guessing',
        practiceTask: 'Test how Room Zero’s Mentor Drawer streams tokens & injects live DuckDuckGo/Wiki citations.',
      },
      {
        id: 'ai_5',
        title: '5. When NOT to Use AI (Determinism, Money, Security)',
        summary:
          'Never use an LLM to do math, check permissions, compute account balances, or validate Paystack webhook signatures. Keep financial & security logic 100% deterministic code.',
        keyConcept: 'AI for Judgment & Language; Code for State & Money',
        practiceTask: 'Identify 3 places in an e-commerce app that MUST stay deterministic code.',
      },
    ],
  },
};

export function detectBurnoutRisk({
  profile = null,
  sessions = [],
  ledgers = [],
} = {}) {
  const reasons = [];
  const checkIns = Array.isArray(profile?.dailyCheckIns) ? profile.dailyCheckIns : [];
  const latestCheckIn = checkIns[checkIns.length - 1];
  if (latestCheckIn?.sleepHours !== undefined && Number(latestCheckIn.sleepHours) < 6) {
    reasons.push(`Low sleep logged (${latestCheckIn.sleepHours}h < 6h threshold).`);
  }

  const reflections = Array.isArray(profile?.weeklyReflections) ? profile.weeklyReflections : [];
  const latestReflection = reflections[reflections.length - 1];
  if (latestReflection?.burnoutSignals) {
    reasons.push('Weekly reflection flagged active exhaustion/burnout signals.');
  }

  const recentTiredAbandons = sessions
    .slice(0, 12)
    .filter((s) => s.status === 'abandoned' && s.abandonReason === 'tired');
  if (recentTiredAbandons.length >= 3) {
    reasons.push(`${recentTiredAbandons.length} recent sessions stopped early due to fatigue.`);
  }

  const last7Hours = ledgers.slice(0, 7).map((l) => ((l.secondsLearned || 0) + (l.secondsBuilt || 0)) / 3600);
  const heavyDays = last7Hours.filter((h) => h >= 7.5).length;
  if (heavyDays >= 5) {
    reasons.push(`${heavyDays} heavy 7.5h+ grind days in the last week — recovery window needed.`);
  }

  return {
    burnoutFlagged: reasons.length > 0,
    reasons,
    advice:
      reasons.length > 0
        ? 'Section 2B.B Longevity Guard: Elon & Kobe lasted decades through recovery. Cap today at 1–2 light blocks, guard >=7h sleep, and protect your health & relationship cleanly.'
        : '',
  };
}

/**
 * Pure deterministic Menace Score & Rank engine (Section 3.14).
 */
export function computeMenaceScoreAndRank({
  streakDays = 0,
  activeDaysLast30 = 0,
  totalHoursLearned = 0,
  totalHoursBuilt = 0,
  verifiedBuildsCount = 0,
  completedQuestsCount = 0,
  sellingOutreachCount = 0,
  adoptedOppsCount = 0,
  currentRungIndex = 0,
  booksAppliedCount = 0,
  curriculumPercent = 0,
  focusedModulesCompleted = 0,
} = {}) {
  const breakdown = {
    consistencyPoints: Math.round(streakDays * 12 + activeDaysLast30 * 5),
    hoursPoints: Math.round((totalHoursLearned + totalHoursBuilt * 1.35) * 6),
    verifiedBuildsPoints: Math.round(verifiedBuildsCount * 90),
    questsPoints: Math.round(completedQuestsCount * 35),
    incomeActionsPoints: Math.round(sellingOutreachCount * 55 + adoptedOppsCount * 25),
    wealthLadderPoints: Math.round(currentRungIndex * 110),
    booksPoints: Math.round(booksAppliedCount * 45),
    skillLevelsPoints: Math.round(curriculumPercent * 2.5 + focusedModulesCompleted * 15),
  };

  const score = Object.values(breakdown).reduce((sum, v) => sum + v, 0);

  let rank = 'Initiate Builder';
  let nextChallenge =
    'Clear 7 consecutive daily quotas and pass your first verified build in Build Verifier (3.9).';
  let nextRankThreshold = 100;

  if (score >= 850) {
    rank = 'Continental Architect';
    nextRankThreshold = score + 250;
    nextChallenge =
      'Compound Horizon 2 owned SaaS/product cashflow while mentoring or hiring your first collaborator.';
  } else if (score >= 500) {
    rank = 'Lagos Menace';
    nextRankThreshold = 850;
    nextChallenge =
      'Ship weekly verified product iterations + push past Rung 3 (₦100,000+ net engineering income) from Nigeria.';
  } else if (score >= 250) {
    rank = 'Compound Operator';
    nextRankThreshold = 500;
    nextChallenge =
      'Earn your first verified online Naira (Rung 1+) and sustain a 14-day streak without burnout.';
  } else if (score >= 100) {
    rank = 'Relentless Apprentice';
    nextRankThreshold = 250;
    nextChallenge =
      'Ship 2 verified portfolio builds and complete 10 specific founder/SME outreach messages.';
  }

  return { score, rank, nextRankThreshold, nextChallenge, breakdown };
}

export async function getMindsetAndMenaceOverview(
  userId,
  { timezone = DEFAULT_TZ, hypeMode = false, regenerate = false, skipAiBriefing = false } = {}
) {
  const tz = timezone || DEFAULT_TZ;
  const today = toLocalDateString(new Date(), tz);

  const [
    profile,
    currState,
    ledgers,
    sessions,
    verifiedBuildsCount,
    completedQuests,
    adoptedOppsCount,
    focusedProgress,
    history,
    booksAppliedCount,
  ] = await Promise.all([
    getOrCreateProfile(userId),
    getCurrentCurriculumState(userId, tz).catch(() => null),
    CsDayLedger.find({ userId }).sort({ date: -1 }).limit(30).lean(),
    CsStudySession.find({ userId }).sort({ startAt: -1 }).limit(45).lean(),
    CsBuildReview.countDocuments({ userId, 'verdict.status': 'verified' }),
    CsQuest.find({ userId, status: 'completed' }).lean(),
    CsOpportunity.countDocuments({ userId, status: 'adopted' }),
    CsFocusedTrackProgress.findOne({ userId }).lean(),
    CsMindsetSnapshot.find({ userId }).sort({ date: 1 }).limit(30).lean(),
    CsFounderBook.countDocuments({ userId, appliedCompleted: true }),
  ]);

  const totalSecLearned = ledgers.reduce((s, l) => s + (l.secondsLearned || 0), 0);
  const totalSecBuilt = ledgers.reduce((s, l) => s + (l.secondsBuilt || 0), 0);
  const activeDaysLast30 = ledgers.filter(
    (l) => (l.secondsLearned || 0) + (l.secondsBuilt || 0) > 0 || (l.topicsStudied?.length || 0) > 0
  ).length;
  const sellingOutreachCount = completedQuests.filter((q) =>
    ['selling', 'networking', 'adopted_opportunity'].includes(q.category)
  ).length;

  const menace = computeMenaceScoreAndRank({
    streakDays: currState?.quota?.csStreak || 0,
    activeDaysLast30,
    totalHoursLearned: Math.round((totalSecLearned / 3600) * 100) / 100,
    totalHoursBuilt: Math.round((totalSecBuilt / 3600) * 100) / 100,
    verifiedBuildsCount,
    completedQuestsCount: completedQuests.length,
    sellingOutreachCount,
    adoptedOppsCount,
    currentRungIndex: profile?.wealthLadder?.currentRungIndex || 0,
    booksAppliedCount,
    curriculumPercent: currState?.overallProgress?.percent || 0,
    focusedModulesCompleted: focusedProgress?.completedLessonIds?.length || 0,
  });

  const burnout = detectBurnoutRisk({ profile, sessions, ledgers });
  const effectiveHype = Boolean(hypeMode && !burnout.burnoutFlagged);

  // Sync profile cached score
  await CsMentorProfile.updateOne(
    { userId },
    { $set: { 'menaceStats.score': menace.score, 'menaceStats.rank': menace.rank } }
  );

  let existingToday = history.find((h) => h.date === today);
  let dailyBriefing = existingToday?.dailyBriefing;

  if (!dailyBriefing?.message || regenerate || Boolean(dailyBriefing?.hypeMode) !== effectiveHype) {
    const whyExcerpt = `"${(profile?.ambitionStatement || USER_AMBITION_VERBATIM).slice(0, 180)}..."`;
    dailyBriefing = {
      headline: burnout.burnoutFlagged
        ? 'Recovery Protocol Active — Protect Longevity Today'
        : effectiveHype
        ? `Mamba Mode Locked In: Menace Score ${menace.score} (${menace.rank})`
        : `Daily Lock-In Briefing: ${menace.rank} (${menace.score} pts)`,
      principleApplied: burnout.burnoutFlagged
        ? 'Longevity & Compounding Discipline: Champions last decades; pushing through exhaustion ruins compounding.'
        : effectiveHype
        ? 'Kobe 4AM Mamba Standard + Elon First-Principles Execution: Outwork your excuses gently and ship verifiable code.'
        : 'Compounding Hope Philosophy: Life isn’t fair and outcomes aren’t guaranteed, yet quitting guarantees zero potential — daily reps raise your odds.',
      message: burnout.burnoutFlagged
        ? `${burnout.advice}\n\nYour Why (2B.A): ${whyExcerpt}`
        : effectiveHype
        ? `Nobody is coming to rescue a half-hearted week. You hold ${menace.score} Menace points (${menace.rank}). Next bar: ${menace.nextChallenge}\n\nYour Why (2B.A): ${whyExcerpt}`
        : `Step onto the court today with full effort regardless of external noise. Menace Score: ${menace.score} (${menace.rank}). Today’s edge: ${menace.nextChallenge}\n\nYour Why (2B.A): ${whyExcerpt}`,
      hypeMode: effectiveHype,
      burnoutFlagged: burnout.burnoutFlagged,
      burnoutAdvice: burnout.advice,
    };

    try {
      if (!burnout.burnoutFlagged && !skipAiBriefing) {
        const aiB = await callGroqJson({
          feature: 'general_json',
          systemPrompt:
            `Write a grounded daily lock-in briefing for a young Nigerian founder-in-training channeling Elon Musk's engineering drive and Kobe Bryant's Mamba Mentality.\n` +
            `Rules: NO fake billionaire promises, NO guilt/fear/mortality tactics, honest about effort vs fairness, MUST quote the user's exact 2B.A ambition snippet warmly as their compass, and set tone=${effectiveHype ? 'direct tough-love hype' : 'calm steady relentless'}.\n` +
            `Strict JSON: { "headline": string, "principleApplied": string, "message": string }`,
          userPrompt: JSON.stringify({
            menace,
            burnout,
            whyQuote: whyExcerpt,
            todayHoursLearned: Math.round((ledgers[0]?.secondsLearned || 0) / 36) / 100,
            todayHoursBuilt: Math.round((ledgers[0]?.secondsBuilt || 0) / 36) / 100,
          }),
          maxTokens: 700,
          timeoutMs: 9000,
        });
        if (aiB?.headline && aiB?.message) {
          dailyBriefing = {
            ...dailyBriefing,
            headline: aiB.headline,
            principleApplied: aiB.principleApplied || dailyBriefing.principleApplied,
            message: aiB.message,
          };
        }
      }
    } catch {
      // clean deterministic briefing already ready
    }

    const snap = await CsMindsetSnapshot.findOneAndUpdate(
      { userId, date: today },
      {
        $set: {
          score: menace.score,
          rank: menace.rank,
          nextChallenge: menace.nextChallenge,
          breakdown: menace.breakdown,
          dailyBriefing,
        },
      },
      { upsert: true, new: true }
    );
    existingToday = snap.toObject();
  }

  const scoreHistory = [...history.filter((h) => h.date !== today), existingToday].slice(-30);

  return {
    menace,
    burnout,
    dailyBriefing,
    coreBeliefs: CORE_MINDSET_BELIEFS,
    scoreHistory,
    compoundingDays: ledgers.slice(0, 30).map((l) => ({
      date: l.date,
      hours: Math.round((((l.secondsLearned || 0) + (l.secondsBuilt || 0)) / 3600) * 100) / 100,
    })),
  };
}

/**
 * Section 3.15: Entrepreneurship Idea Dump -> Mentor picks TOP candidate, zero-capital funding, cheap validation & first steps.
 */
export async function listEntrepreneurIdeas(userId) {
  const ideas = await CsEntrepreneurIdea.find({ userId })
    .sort({ isSelectedTopPick: -1, mentorPickRank: 1, createdAt: -1 })
    .limit(40)
    .lean();
  return { ideas };
}

export async function incubateIdeaDump(userId, { rawDump } = {}, timezone = DEFAULT_TZ) {
  const clean = String(rawDump || '').trim();
  if (!clean || clean.length < 4) {
    throw ApiError.badRequest('Please enter one or more startup/product ideas to evaluate.');
  }

  const lines = clean
    .split(/\r?\n|;|(?=\d+\.\s)/)
    .map((s) => s.replace(/^\d+[\).\s-]+/, '').trim())
    .filter((s) => s.length >= 4)
    .slice(0, 6);

  const candidateTitles = lines.length ? lines : [clean.slice(0, 140)];

  let evaluatedIdeas = candidateTitles.map((t, i) => ({
    title: t.slice(0, 160),
    rawPitch: t,
    problemSolved: `Solves an everyday operational, payment, or workflow bottleneck around "${t.slice(0, 80)}".`,
    targetCustomer: 'Nigerian SMEs or remote English/French-speaking solo founders already paying for clunky manual fixes.',
    upfrontCapitalNeeded: '₦0–₦25,000 domain/hosting estimate (Zero external investors needed)',
    zeroCapitalLaunchStrategy:
      'Offer manual/concierge setup or custom build to 3 paying beta clients first (service cashflow funds hosting, domain, and v1 engineering cleanly).',
    cheapValidationSteps: [
      'Message 10 real target buyers BEFORE coding full backend: verify they actively complain about this pain today.',
      'Build a clickable demo or 48h landing form and ask 1–3 customers for a small deposit / LOI.',
    ],
    firstExecutionSteps: [
      'Write a 3-sentence value pitch & send to 5 prospective users today.',
      'Define single-core workflow MVP in Room Zero Build Spec (`3.8`).',
      'Pass this idea through Opportunity Gatekeeper (`3.5`) if committing >1 week.',
    ],
    mentorPickRank: i + 1,
    isSelectedTopPick: i === 0,
    mentorVerdict:
      i === 0
        ? 'TOP STARTING WEDGE: Tightest path from your existing MERN/API skills to paid validation within days with near-zero capital risk.'
        : 'PARK FOR AFTER #1: Do not split focus across multiple startups simultaneously.',
  }));

  try {
    const aiCtx = await buildPrivacySafeAiContext(userId, timezone);
    const aiResp = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        `You are coaching a young Nigerian full-stack developer dumping startup ideas (Section 3.15).\n` +
        `Evaluate ONLY the exact ${candidateTitles.length} ideas in ideasDumped (return strictly ${candidateTitles.length} ranked entries; do NOT invent extra ideas), pick mentorPickRank 1 = BEST SINGLE WEDGE to start RIGHT NOW with zero capital, and set isSelectedTopPick=true ONLY on rank 1.\n` +
        `Strict JSON: { "ideas": [{ "title": string, "problemSolved": string, "targetCustomer": string, "upfrontCapitalNeeded": string, "zeroCapitalLaunchStrategy": string, "cheapValidationSteps": string[], "firstExecutionSteps": string[], "mentorPickRank": number, "isSelectedTopPick": boolean, "mentorVerdict": string }] }`,
      userPrompt: JSON.stringify({
        ideasDumped: candidateTitles,
        direction: aiCtx.profile.chosenDirection?.primaryPath || 'Full-Stack Web + Applied AI',
      }),
      maxTokens: 2000,
      timeoutMs: 14000,
    });

    if (Array.isArray(aiResp?.ideas) && aiResp.ideas.length > 0) {
      evaluatedIdeas = aiResp.ideas.slice(0, candidateTitles.length).map((item, idx) => ({
        title: String(item.title || candidateTitles[idx] || 'Startup Concept').slice(0, 160),
        rawPitch: clean,
        problemSolved: item.problemSolved || '',
        targetCustomer: item.targetCustomer || '',
        upfrontCapitalNeeded: item.upfrontCapitalNeeded || '₦0–₦25,000 minimal bootstrap estimate',
        zeroCapitalLaunchStrategy: item.zeroCapitalLaunchStrategy || '',
        cheapValidationSteps: Array.isArray(item.cheapValidationSteps) ? item.cheapValidationSteps : [],
        firstExecutionSteps: Array.isArray(item.firstExecutionSteps) ? item.firstExecutionSteps : [],
        mentorPickRank: Number(item.mentorPickRank || idx + 1),
        isSelectedTopPick: Boolean(item.isSelectedTopPick || Number(item.mentorPickRank) === 1 || idx === 0),
        mentorVerdict: item.mentorVerdict || '',
      }));
    }
  } catch (err) {
    console.warn('[EntrepreneurIncubator] Fallback used:', err.message);
  }

  // Ensure strictly 1 top pick among newly inserted + demote older picks cleanly
  await CsEntrepreneurIdea.updateMany({ userId }, { $set: { isSelectedTopPick: false } });
  let topMarked = false;
  const docsToInsert = evaluatedIdeas.map((e, idx) => {
    const isTop = !topMarked && (e.isSelectedTopPick || idx === 0);
    if (isTop) topMarked = true;
    return { userId, ...e, isSelectedTopPick: isTop, status: isTop ? 'shortlisted' : 'parked' };
  });

  await CsEntrepreneurIdea.insertMany(docsToInsert);
  return listEntrepreneurIdeas(userId);
}

export async function getFocusedLearningPaths(userId) {
  let progress = await CsFocusedTrackProgress.findOne({ userId }).lean();
  if (!progress) {
    progress = { completedLessonIds: [], lessonNotes: {}, stocksDisclaimerAckedAt: null };
  }
  return {
    catalog: FOCUSED_TRACKS_CATALOG,
    completedLessonIds: progress.completedLessonIds || [],
    stocksDisclaimerAckedAt: progress.stocksDisclaimerAckedAt || null,
  };
}

export async function toggleFocusedLesson(userId, lessonId, completed = true) {
  const validIds = new Set(
    Object.values(FOCUSED_TRACKS_CATALOG).flatMap((track) => track.lessons.map((l) => l.id))
  );
  if (!validIds.has(lessonId)) {
    throw ApiError.badRequest('Unknown focused learning module ID');
  }

  const update = completed
    ? { $addToSet: { completedLessonIds: lessonId } }
    : { $pull: { completedLessonIds: lessonId } };
  if (completed && lessonId.startsWith('inv_')) {
    update.$set = { stocksDisclaimerAckedAt: new Date() };
  }

  const doc = await CsFocusedTrackProgress.findOneAndUpdate({ userId }, update, {
    upsert: true,
    new: true,
  });

  return {
    completedLessonIds: doc.completedLessonIds || [],
  };
}

/**
 * Section 3.16: Consolidated CS Track Command Dashboard.
 */
export async function getCommandDashboard(userId, timezone = DEFAULT_TZ) {
  const tz = timezone || DEFAULT_TZ;
  const today = toLocalDateString(new Date(), tz);

  const [
    profile,
    currState,
    todaySchedule,
    activeQuests,
    todayLedger,
    standbyOpps,
    activeDirPlan,
    richProjects,
    mindsetData,
    readingBook,
    moneyOverview,
  ] = await Promise.all([
    getOrCreateProfile(userId),
    getCurrentCurriculumState(userId, tz).catch(() => null),
    CsDailySchedule.findOne({ userId, date: today }).lean(),
    CsQuest.find({ userId, status: 'active' }).sort({ createdAt: -1 }).limit(3).lean(),
    CsDayLedger.findOne({ userId, date: today }).lean(),
    CsOpportunity.find({ userId, status: 'standby' }).lean(),
    CsDirectionPlan.findOne({ userId, status: 'active' }).lean(),
    CsRichProject.find({ userId }).lean(),
    getMindsetAndMenaceOverview(userId, { timezone: tz, skipAiBriefing: true }),
    CsFounderBook.findOne({ userId, status: 'reading' }).lean(),
    getMoneyOverviewAndLedger(userId, tz).catch(() => null),
  ]);

  const dueStandby = standbyOpps.filter((o) => o.standbyRevisitDate && o.standbyRevisitDate <= today);
  const todayCheckIn = (profile.dailyCheckIns || []).slice().reverse().find((c) => c.date === today) || null;
  const latestReflection = (profile.weeklyReflections || []).slice(-1)[0] || null;
  const latestQuarterly = (activeDirPlan?.quarterlyReviews || []).slice(-1)[0] || null;

  return {
    date: today,
    todaysPlan: todaySchedule
      ? {
          isFreeToday: todaySchedule.isFreeToday,
          plannedHours: todaySchedule.plannedHours,
          blocksCount: todaySchedule.blocks?.length || 0,
          coachNote: todaySchedule.coachNote,
        }
      : null,
    amIFreeCheck: todaySchedule
      ? { answered: true, isFreeToday: todaySchedule.isFreeToday, hours: todaySchedule.plannedHours }
      : todayCheckIn
      ? { answered: true, isFreeToday: todayCheckIn.freeToday, hours: todayCheckIn.freeHours }
      : { answered: false, isFreeToday: null, hours: null },
    activeQuest: activeQuests[0] || null,
    timerCadence: {
      learnMin: todaySchedule?.learnMinutesPerBlock || 60,
      buildMin: todaySchedule?.buildMinutesPerBlock || 120,
    },
    streak: {
      currentQuotaStreak: currState?.quota?.csStreak || 0,
      topicsDoneToday: currState?.quota?.topicsDoneToday || 0,
      dailyQuota: currState?.quota?.dailyQuota || 2,
    },
    menace: mindsetData.menace,
    burnout: mindsetData.burnout,
    dailyBriefing: mindsetData.dailyBriefing,
    wealthLadder: profile.wealthLadder || {
      currentRungIndex: 0,
      currentRungLabel: 'Rung 0: Foundation & Proof of Work',
      nextRungLabel: 'Rung 1: First Online Naira Earned',
    },
    currentHorizon: {
      primaryPath: activeDirPlan?.primaryPath?.name || profile.chosenDirection?.primaryPath || 'Not confirmed yet (visit Direction & Audit)',
      activeHorizonLabel:
        (profile.wealthLadder?.currentRungIndex || 0) >= 5
          ? 'Horizon 2: OWN (1-4y)'
          : 'Horizon 1: EARN (0-12m)',
    },
    hoursToday: {
      learned: Math.round(((todayLedger?.secondsLearned || 0) / 3600) * 100) / 100,
      built: Math.round(((todayLedger?.secondsBuilt || 0) / 3600) * 100) / 100,
    },
    curriculumProgress: currState?.overallProgress || { percent: 0, completedItems: 0, totalItems: 0 },
    projectsSummary: {
      total: richProjects.length,
      verifiedCount: richProjects.filter((p) => p.latestVerificationStatus === 'verified').length,
      inProgressCount: richProjects.filter((p) => p.status === 'in_progress').length,
    },
    standbyDueCount: dueStandby.length,
    standbyDueItems: dueStandby.map((d) => ({ _id: d._id, title: d.title, standbyRevisitDate: d.standbyRevisitDate })),
    currentBook: readingBook
      ? {
          title: readingBook.title,
          progressNote: `${readingBook.minutesLogged || 0}m logged • Action: ${readingBook.applyThisChapterAction}`,
        }
      : {
          title: 'None active yet (Open Founder Library)',
          progressNote: `Max ${profile?.readingCapPercent || 25}% of study time allowed for reading`,
        },
    latestWeeklyVerdict: latestReflection
      ? {
          weekKey: latestReflection.weekKey,
          consistencyRating: latestReflection.consistencyRating,
          biggestWin: latestReflection.biggestWin,
          nextWeekAdjustment: latestReflection.nextWeekAdjustment,
        }
      : null,
    latestQuarterlyVerdict: latestQuarterly
      ? {
          periodLabel: latestQuarterly.periodLabel,
          verdict: latestQuarterly.verdict,
          reasoning: latestQuarterly.reasoning,
        }
      : null,
    money: moneyOverview
      ? {
          summary: moneyOverview.summary,
          rates: moneyOverview.rates,
          targets: moneyOverview.targets,
        }
      : null,
  };
}
