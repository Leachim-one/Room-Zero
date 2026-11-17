import { CsQuest } from '../models/CsQuest.js';
import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { callGroqJson } from './groqService.js';
import { safeRecordProgressEvent, toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function addDays(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * 86400000).toISOString().slice(0, 10);
}

const STARTER_CAREER_QUESTS = [
  {
    questKey: 'starter_portfolio_foundation',
    cadence: 'weekly',
    category: 'portfolio',
    title: 'Build Your Proof-of-Work Engineering Portfolio (Live Demos + Case Studies)',
    fullDetails:
      'What a great engineering portfolio actually contains: NOT 10 tutorial clones, NOT fake skill percentage bars. Include 2–3 deployed real-world builds (e.g. Paystack webhook ledger, MERN SaaS workflow, AI tool), crisp problem -> architecture -> live demo URL -> GitHub link -> screenshot evidence -> what tests verify.',
    stepByStepGuide: [
      'Create a clean 1-page portfolio with hero statement solving a real problem for clients/founders.',
      'Feature 2–3 live deployed apps with working links, README architecture notes, and clear results.',
      'Verify zero broken links and submit via Build Verifier (`3.9`).',
    ],
    difficulty: 'hard',
    xpReward: 150,
    streakPoints: 10,
    wealthLadderRung: 'Rung 1: First Online Naira Earned',
    dueOffsetDays: 7,
  },
  {
    questKey: 'starter_cv_builder',
    cadence: 'weekly',
    category: 'cv',
    title: 'Craft a 1-Page Impact CV Built Around Shipped Systems',
    fullDetails:
      'Build a sharp, ATS-friendly 1-page CV listing verified full-stack builds, test coverage, payment/API integrations, and measurable outcomes — zero buzzword fluff.',
    stepByStepGuide: [
      'List 3 shipped engineering projects with live links and stack used.',
      'Highlight concrete capabilities: REST APIs, MongoDB schema design, auth, Paystack/Stripe, deployment.',
      'Export cleanly as PDF and review with AI Mentor (`Ask Help` below).',
    ],
    difficulty: 'medium',
    xpReward: 100,
    streakPoints: 7,
    wealthLadderRung: 'Rung 1: First Online Naira Earned',
    dueOffsetDays: 5,
  },
  {
    questKey: 'starter_linkedin_setup',
    cadence: 'weekly',
    category: 'linkedin',
    title: 'Optimize LinkedIn Profile for Global Remote & Nigerian Fintech Discovery',
    fullDetails:
      'Turn LinkedIn into an inbound & outbound trust asset so when clients/founders click your name after a cold message, they immediately see a serious shipping engineer.',
    stepByStepGuide: [
      'Write clear headline: e.g. "Full-Stack Web & Applied AI Engineer (React, Node.js, Payment Integrations) | Building Reliable Products from Lagos".',
      'Pin deployed projects in Featured section.',
      'Publish 1 concise build breakdown post showing real screenshots/architecture.',
    ],
    difficulty: 'easy',
    xpReward: 75,
    streakPoints: 5,
    wealthLadderRung: 'Rung 1: First Online Naira Earned',
    dueOffsetDays: 3,
  },
  {
    questKey: 'starter_twitter_x_build_in_public',
    cadence: 'weekly',
    category: 'twitter_x',
    title: 'Start Building in Public on X / Twitter (1 Real Progress Clip)',
    fullDetails:
      'Consistent short demos of what you shipped (no hype threads!) attract indie founders, agencies, and remote startup engineers.',
    stepByStepGuide: [
      'Set clean bio with stack + GitHub/portfolio link.',
      'Post one 30-second video demo or screenshot explaining what bug or feature you solved this week.',
      'Engage thoughtfully under 5 builders/founders shipping in web/AI/fintech.',
    ],
    difficulty: 'easy',
    xpReward: 60,
    streakPoints: 5,
    wealthLadderRung: 'Rung 1: First Online Naira Earned',
    dueOffsetDays: 4,
  },
  {
    questKey: 'starter_daily_outreach_sell_early',
    cadence: 'daily',
    category: 'selling',
    title: 'Send 3 Specific Value-First Outreach Messages (Network + Sell Early)',
    fullDetails:
      'Do NOT wait until you finish all 34 levels to learn selling. Message 3 founders, small Nigerian businesses, or indie builders offering a concrete small fix, automation, or Paystack/checkout integration based on skills you already have.',
    stepByStepGuide: [
      'Pick 3 local businesses/startups with broken forms, missing online payment, or slow booking flows.',
      'Send a 4-sentence specific note showing how you can fix it or prototype it in 48 hours.',
      'Log replies or adjustments cleanly — rejection is free market feedback.',
    ],
    difficulty: 'menace',
    xpReward: 120,
    streakPoints: 8,
    wealthLadderRung: 'Rung 2: First Paying Client',
    dueOffsetDays: 1,
  },
];

export async function syncAndListQuests(userId, timezone = DEFAULT_TZ) {
  const today = toLocalDateString(new Date(), timezone);

  // 1. Idempotently seed starter non-code + coding career quests if missing
  const existingKeys = new Set(
    (await CsQuest.find({ userId, questKey: { $ne: null } }).select('questKey').lean()).map(
      (q) => q.questKey
    )
  );

  const toCreate = [];
  for (const s of STARTER_CAREER_QUESTS) {
    if (!existingKeys.has(s.questKey)) {
      toCreate.push({
        userId,
        questKey: s.questKey,
        cadence: s.cadence,
        category: s.category,
        title: s.title,
        fullDetails: s.fullDetails,
        stepByStepGuide: s.stepByStepGuide,
        difficulty: s.difficulty,
        dueDate: addDays(today, s.dueOffsetDays),
        xpReward: s.xpReward,
        streakPoints: s.streakPoints,
        wealthLadderRung: s.wealthLadderRung,
      });
    }
  }

  // 2. Sync any ADOPTED opportunities from Section 3.5 directly into executable quests
  const adoptedOpps = await CsOpportunity.find({ userId, status: 'adopted' }).lean();
  for (const opp of adoptedOpps) {
    const key = `opp_${opp._id}`;
    if (!existingKeys.has(key)) {
      toCreate.push({
        userId,
        questKey: key,
        cadence: 'opportunity',
        category: 'adopted_opportunity',
        title: `Execute Adopted Opportunity: ${opp.title}`,
        fullDetails: `${opp.verdictReasoning} Action steps generated from Opportunity Gatekeeper (3.5).`,
        stepByStepGuide:
          opp.adoptedActionSteps?.length > 0
            ? opp.adoptedActionSteps
            : ['Scope 48h validation MVP', 'Ship core workflow and verify with Build Verifier'],
        difficulty: 'hard',
        dueDate: addDays(today, 7),
        xpReward: 140,
        streakPoints: 10,
        wealthLadderRung: opp.wealthLadderRung || 'Rung 1: First Online Naira Earned',
        linkedOpportunityId: opp._id,
      });
    }
  }

  if (toCreate.length > 0) {
    await CsQuest.insertMany(toCreate);
  }

  const quests = await CsQuest.find({ userId }).sort({ status: 1, createdAt: -1 }).limit(60).lean();
  return {
    activeQuests: quests.filter((q) => q.status === 'active'),
    completedQuests: quests.filter((q) => q.status === 'completed'),
    skippedQuests: quests.filter((q) => q.status === 'skipped'),
    allQuests: quests,
  };
}

export async function generateCustomQuest(
  userId,
  { cadence = 'daily', category = 'coding' } = {},
  timezone = DEFAULT_TZ
) {
  const today = toLocalDateString(new Date(), timezone);
  let draft = {
    title:
      cadence === 'weekly'
        ? `Weekly Shipping Challenge (${category}): Deploy & Document One Live Feature`
        : `Daily Menace Sprint (${category}): Ship One Verified Change Today`,
    fullDetails: `Focused ${cadence} mission directly serving Horizon 1 Earn (remote engineering & monetization readiness). Keep proof real — commit code, deploy, or message real prospects.`,
    stepByStepGuide: [
      'Pick one tiny real user problem or portfolio gap.',
      'Build or draft within 60–90 minutes with zero tutorial procrastination.',
      'Submit proof via Build Verifier or Quest Complete.',
    ],
    difficulty: cadence === 'weekly' ? 'hard' : 'medium',
    xpReward: cadence === 'weekly' ? 120 : 65,
    streakPoints: cadence === 'weekly' ? 8 : 5,
    wealthLadderRung: 'Rung 1: First Online Naira Earned',
  };

  try {
    const aiCtx = await buildPrivacySafeAiContext(userId, timezone);
    const aiQ = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        'Generate ONE concrete, actionable CS/career/outreach quest for a self-taught Nigerian software builder targeting global remote & Nigerian fintech/SaaS income. Strict JSON: { "title": string, "fullDetails": string, "stepByStepGuide": string[], "difficulty": "easy"|"medium"|"hard"|"menace", "xpReward": number, "streakPoints": number, "wealthLadderRung": string }',
      userPrompt: JSON.stringify({
        cadence,
        category,
        direction: aiCtx.profile.chosenDirection?.primaryPath || 'Full-Stack Web + Applied AI',
      }),
      maxTokens: 700,
      timeoutMs: 9000,
    });
    if (aiQ?.title && aiQ?.fullDetails) {
      draft = {
        ...draft,
        ...aiQ,
        xpReward: Math.max(15, Math.min(250, Number(aiQ.xpReward) || draft.xpReward)),
        streakPoints: Math.max(1, Math.min(20, Number(aiQ.streakPoints) || draft.streakPoints)),
      };
    }
  } catch {
    // deterministic fallback
  }

  const created = await CsQuest.create({
    userId,
    cadence: ['daily', 'weekly', 'milestone', 'opportunity'].includes(cadence) ? cadence : 'daily',
    category,
    dueDate: addDays(today, cadence === 'weekly' ? 7 : 1),
    ...draft,
  });

  return { quest: created.toObject() };
}

export async function decideQuestStatus(
  userId,
  questId,
  { action, proofNote = '', skipReason = '' } = {},
  timezone = DEFAULT_TZ
) {
  if (!['complete', 'skip'].includes(action)) {
    throw ApiError.badRequest('action must be complete or skip');
  }
  const quest = await CsQuest.findOne({ _id: questId, userId });
  if (!quest) throw ApiError.notFound('Quest not found');

  const today = toLocalDateString(new Date(), timezone);

  if (action === 'complete') {
    quest.status = 'completed';
    quest.completedAt = new Date();
    quest.proofNote = String(proofNote || '').trim();
    await quest.save();

    await CsMentorProfile.updateOne(
      { userId },
      {
        $inc: {
          'menaceStats.xpTotal': quest.xpReward,
          'menaceStats.completedQuestsCount': 1,
        },
      }
    );

    await CsDayLedger.findOneAndUpdate(
      { userId, date: today },
      {
        $setOnInsert: { userId, date: today },
        $push: {
          proofOfWork: {
            kind: 'link',
            title: `Quest Complete: ${quest.title}`,
            status: 'completed',
            notes: quest.proofNote || `+${quest.xpReward} XP (${quest.wealthLadderRung})`,
          },
        },
      },
      { upsert: true }
    );

    await safeRecordProgressEvent(
      userId,
      {
        module: 'cs',
        page: '/cs',
        kind: 'session_completed',
        date: new Date().toISOString(),
        passed: true,
        score: quest.xpReward,
        metrics: { questCategory: quest.category, title: quest.title, milestoneType: 'quest_completed' },
        dedupeKey: `cs_quest_done:${quest._id}`,
      },
      timezone
    );
  } else {
    quest.status = 'skipped';
    quest.skippedAt = new Date();
    quest.skipReason = String(skipReason || 'Skipped by trainee').trim();
    await quest.save();
  }

  return { quest: quest.toObject() };
}

export async function askMentorQuestHelp(
  userId,
  questId,
  question = '',
  timezone = DEFAULT_TZ
) {
  const quest = await CsQuest.findOne({ _id: questId, userId });
  if (!quest) throw ApiError.notFound('Quest not found');

  const qText = String(question || `Help me execute "${quest.title}" step by step today.`).trim();
  quest.mentorHelpThread.push({ role: 'user', text: qText });

  let reply = `Here is how to execute "${quest.title}" in under 45 minutes:\n1) Follow: ${quest.stepByStepGuide[0] || 'Start with one concrete deliverable.'}\n2) Keep scope tiny so it actually ships today.\n3) If cold messaging, lead with 1 specific bug/improvement you noticed in their app + offer a quick demo.`;

  try {
    const aiCtx = await buildPrivacySafeAiContext(userId, timezone);
    const res = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        'Give direct, practical, ready-to-use guidance for this exact quest (including exact copy-paste outreach scripts, CV bullets, or portfolio layout checklist when helpful). Return JSON: { "reply": string }.',
      userPrompt: JSON.stringify({
        quest: { title: quest.title, category: quest.category, details: quest.fullDetails, steps: quest.stepByStepGuide },
        userQuestion: qText,
        direction: aiCtx.profile.chosenDirection?.primaryPath || 'Full-Stack Web + Applied AI',
      }),
      maxTokens: 700,
      timeoutMs: 9000,
    });
    if (res?.reply) reply = res.reply;
  } catch {
    // deterministic helpful template fallback
  }

  quest.mentorHelpThread.push({ role: 'mentor', text: reply });
  await quest.save();

  return { quest: quest.toObject(), reply };
}
