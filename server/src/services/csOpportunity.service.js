import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { getDirectionPlans } from './csDirectionAudit.service.js';
import { performWebResearch } from './csWebResearch.service.js';
import { getLiveUsdNgnRates, parseMoneyInputToNaira } from './csCurrency.service.js';
import { callGroqJson } from './groqService.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function normalizeOppTitle(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function addDaysToKey(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * 86400000).toISOString().slice(0, 10);
}

/**
 * Strict ethical / illegal / Ponzi / ToS-spam guardrail (Section 2B.B #6 & Section 3.5).
 * Always DROPs illegal, scam-like, Ponzi, guaranteed-ROI, carding, or spam-bot schemes cleanly.
 */
export function screenIllegalOrScamOpportunity(title = '', description = '', claimedIncome = '') {
  const text = `${title} ${description} ${claimedIncome}`.toLowerCase();
  const matchedFlags = [];

  const rules = [
    { re: /\b(ponzi|pyramid|mmm|get rich quick|double your money|guaranteed.*(?:daily|weekly|monthly).*(?:profit|return|roi)|hyip)\b/i, flag: 'Ponzi / guaranteed ROI scheme' },
    { re: /\b(carding|yahoo|scam|phishing|Wire fraud|hack account|stolen card|bypass kyc|fake review|click farm|bot farm|view bot)\b/i, flag: 'Illegal fraud or platform abuse' },
    { re: /\b(binary options? signal|forex signal vip guaranteed|crypto pump)\b/i, flag: 'Unverified predatory signal/pump scheme' },
  ];

  for (const r of rules) {
    if (r.re.test(text)) {
      matchedFlags.push(r.flag);
    }
  }

  return {
    isIllegalOrScam: matchedFlags.length > 0,
    flags: matchedFlags,
    explanation:
      matchedFlags.length > 0
        ? `Automatic DROP under Room Zero Vision Ethics (2B.B): flagged for ${matchedFlags.join('; ')}. Short-term fake payouts destroy long-term compounding and trust.`
        : 'Passed preliminary legitimacy screen.',
  };
}

/**
 * Checks if user previously DROPPED a substantially identical or closely overlapping idea.
 */
async function findPriorDroppedDuplicate(userId, normTitle) {
  const dropped = await CsOpportunity.find({ userId, status: 'dropped' })
    .sort({ createdAt: -1 })
    .lean();

  const targetTokens = new Set(normTitle.split(' ').filter((w) => w.length >= 3));
  for (const opp of dropped) {
    if (opp.normalizedTitle === normTitle) return opp;
    const prevTokens = (opp.normalizedTitle || '').split(' ').filter((w) => w.length >= 3);
    if (targetTokens.size >= 2 && prevTokens.length >= 2) {
      const overlap = prevTokens.filter((w) => targetTokens.has(w)).length;
      if (overlap / Math.max(targetTokens.size, prevTokens.length) >= 0.65) {
        return opp;
      }
    }
  }
  return null;
}

export async function listOpportunities(userId, timezone = DEFAULT_TZ) {
  const today = toLocalDateString(new Date(), timezone);
  const [opportunities, recentDecisions] = await Promise.all([
    CsOpportunity.find({ userId }).sort({ createdAt: -1 }).limit(100).lean(),
    CsDecisionJournal.find({ userId }).sort({ createdAt: -1 }).limit(40).lean(),
  ]);

  const adopted = opportunities.filter((o) => o.status === 'adopted');
  const standby = opportunities.filter((o) => o.status === 'standby');
  const dropped = opportunities.filter((o) => o.status === 'dropped');

  const dueStandbyReminders = standby.filter(
    (o) => o.standbyRevisitDate && o.standbyRevisitDate <= today
  );

  return {
    adopted,
    standby,
    dropped,
    dueStandbyReminders,
    recentDecisions,
  };
}

/**
 * Evaluates a friend suggestion or side-hustle / tech pivot against Section 2B,
 * ONE goal (legitimate software income), current skills, and Three Horizons.
 * Returns strictly ONE verdict: 'adopted' | 'standby' | 'dropped' and logs to Decision Journal.
 */
export async function evaluateOpportunity({
  userId,
  user = null,
  title,
  description = '',
  suggestedBy = 'Friend',
  claimedIncome = '',
  estimatedCost = 'Low',
  timeNeeded = '',
} = {}) {
  const tz = user?.timezone || DEFAULT_TZ;
  const today = toLocalDateString(new Date(), tz);
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw ApiError.badRequest('Opportunity title is required');

  const normTitle = normalizeOppTitle(cleanTitle);

  // 1. Check repeat of previously DROPPED idea (Section 3.5)
  const priorDropped = await findPriorDroppedDuplicate(userId, normTitle);

  // 2. Ethical & Scam Screen (instant DROP)
  const scamCheck = screenIllegalOrScamOpportunity(cleanTitle, description, claimedIncome);
  const preRates = await getLiveUsdNgnRates({ timezone: tz }).catch(() => null);
  const preProfile = scamCheck.isIllegalOrScam ? null : null;
  let parsedClaimedIncome = parseMoneyInputToNaira(claimedIncome, { rates: preRates, profile: preProfile });
  let parsedEstimatedCost = parseMoneyInputToNaira(estimatedCost, { rates: preRates, profile: preProfile });
  let nairaClaimedDisplay = parsedClaimedIncome.parsed ? parsedClaimedIncome.displayNaira : claimedIncome;
  let nairaCostDisplay = parsedEstimatedCost.parsed ? parsedEstimatedCost.displayNaira : estimatedCost;
  let rates = preRates;

  let evaluation;
  let sources = [];

  if (scamCheck.isIllegalOrScam) {
    evaluation = {
      status: 'dropped',
      verdictReasoning: `${scamCheck.explanation}${priorDropped ? ` Also note: you already DROPPED "${priorDropped.title}" on ${priorDropped.createdAt?.toISOString?.().slice(0, 10) || 'earlier'}.` : ''}`,
      horizonFit: 'Zero alignment — violates Ethical Founding Standard (2B.B).',
      wealthLadderRung: 'None (Blocked)',
      dropReason: scamCheck.explanation,
      standbyTrigger: '',
      standbyRevisitDate: null,
      adoptedActionSteps: [],
    };
  } else {
    const [aiCtx, dirData, research] = await Promise.all([
      buildPrivacySafeAiContext(userId, tz),
      getDirectionPlans(userId),
      performWebResearch(`${cleanTitle} legit OR review Nigeria remote software developer`, {
        maxResults: 3,
      }),
    ]);

    parsedClaimedIncome = parseMoneyInputToNaira(claimedIncome, { rates, profile: aiCtx.profile });
    parsedEstimatedCost = parseMoneyInputToNaira(estimatedCost, { rates, profile: aiCtx.profile });
    nairaClaimedDisplay = parsedClaimedIncome.parsed ? parsedClaimedIncome.displayNaira : claimedIncome;
    nairaCostDisplay = parsedEstimatedCost.parsed ? parsedEstimatedCost.displayNaira : estimatedCost;

    sources = research.results || [];

    // Heuristic baseline in case Groq is rate-limited
    const isDistractionLanguage = /\b(rust|tiktok reward|meta ads? arbitrage|dropship|youtube automation|survey|trading bot|crypto)\b/i.test(
      `${cleanTitle} ${description}`
    );

    evaluation = {
      status: isDistractionLanguage ? 'dropped' : 'standby',
      verdictReasoning: priorDropped
        ? `REMINDER: You previously DROPPED "${priorDropped.title}" on ${String(priorDropped.createdAt || '').slice(0, 10)} because: "${priorDropped.dropReason}". Re-confirming DROP unless core facts materially changed.`
        : isDistractionLanguage
        ? `DROP: "${cleanTitle}" pulls focus away from shipping full-stack / Horizon 1 engineering assets and introduces platform/ad-ban risk or slow payoff compared to compounding real software.`
        : `STANDBY: "${cleanTitle}" has potential relevance only AFTER clearing your current core MERN + deployed MVP milestone so focus is not diluted.`,
      horizonFit: isDistractionLanguage
        ? 'Detour away from Horizon 1 Earn -> Horizon 2 Own equity.'
        : 'Secondary optionality; revisit after current core project milestone.',
      wealthLadderRung: 'Rung 1: First Online Naira Earned',
      standbyTrigger: isDistractionLanguage ? '' : 'Re-evaluate after shipping next core CS portfolio project',
      standbyRevisitDate: isDistractionLanguage ? null : addDaysToKey(today, 21),
      dropReason: isDistractionLanguage
        ? 'High distraction / off-path shiny-object risk relative to primary software career & ownership compounding.'
        : '',
      adoptedActionSteps: [],
    };

    try {
      const aiEval = await callGroqJson({
        feature: 'general_json',
        systemPrompt:
          `You are the Opportunity Gatekeeper for Room Zero's CS Career Mentor (Nigerian builder targeting remote income).\n` +
          `Goal: Turn trainee into a shipping founder in Nigeria earning remote software income (Horizon 1 Earn -> Horizon 2 Own -> Horizon 3 Scale).\n` +
          `Ambition (2B.A): "${aiCtx.profile.ambitionStatement}"\n` +
          `Section 2C Naira Rule: State claimed income and cost in Nigerian Naira (₦), noting the FX rate & date used, and judge realism directly in Naira terms (never state income figures as guaranteed facts).\n` +
          `Return strictly ONE verdict: "adopted", "standby", or "dropped". Any scam/Ponzi/ToS abuse MUST be "dropped". Distractions ("learn Rust", "TikTok rewards", random hustle detours when fundamentals aren't finished) must be "standby" or "dropped". Client/freelance/payment/SaaS opportunities directly aligned with full-stack + AI skills can be "adopted".\n` +
          `Strict JSON: { "status": "adopted"|"standby"|"dropped", "verdictReasoning": string, "horizonFit": string, "wealthLadderRung": string, "standbyTrigger": string, "standbyRevisitDays": number|null, "dropReason": string, "adoptedActionSteps": string[] }`,
        userPrompt: JSON.stringify({
          idea: {
            title: cleanTitle,
            description,
            suggestedBy,
            claimedIncome: nairaClaimedDisplay,
            estimatedCost: nairaCostDisplay,
            timeNeeded,
          },
          chosenDirection: dirData.activePlan?.primaryPath?.name || aiCtx.profile.chosenDirection?.primaryPath || 'Full-Stack Web + Applied AI',
          dailyFreeHours: aiCtx.profile.onboarding?.dailyAvailableHours || 3,
          priorDroppedMatch: priorDropped
            ? { title: priorDropped.title, dropReason: priorDropped.dropReason, droppedAt: priorDropped.createdAt }
            : null,
          webResearch: sources,
        }),
        maxTokens: 900,
      });

      if (aiEval?.status && ['adopted', 'standby', 'dropped'].includes(aiEval.status)) {
        const revisitDate =
          aiEval.status === 'standby'
            ? addDaysToKey(today, Math.max(3, Math.min(90, Number(aiEval.standbyRevisitDays) || 21)))
            : null;
        evaluation = {
          status: aiEval.status,
          verdictReasoning: aiEval.verdictReasoning || evaluation.verdictReasoning,
          horizonFit: aiEval.horizonFit || evaluation.horizonFit,
          wealthLadderRung: aiEval.wealthLadderRung || 'Rung 1: First Online Naira',
          standbyTrigger: aiEval.standbyTrigger || (aiEval.status === 'standby' ? 'After completing current project milestone' : ''),
          standbyRevisitDate: revisitDate,
          dropReason: aiEval.status === 'dropped' ? aiEval.dropReason || aiEval.verdictReasoning : '',
          adoptedActionSteps: aiEval.status === 'adopted' && Array.isArray(aiEval.adoptedActionSteps) ? aiEval.adoptedActionSteps : [],
        };
      }
    } catch (err) {
      console.warn('[OpportunityGatekeeper] Groq fallback used:', err.message);
    }
  }

  const oppDoc = await CsOpportunity.create({
    userId,
    title: cleanTitle,
    normalizedTitle: normTitle,
    description: String(description || '').trim(),
    suggestedBy: String(suggestedBy || 'Friend').trim(),
    claimedIncome: String(nairaClaimedDisplay || claimedIncome || '').trim(),
    estimatedCost: String(nairaCostDisplay || estimatedCost || '').trim(),
    claimedIncomeOriginalAmount: parsedClaimedIncome.originalAmount ?? null,
    claimedIncomeCurrency: parsedClaimedIncome.currency || 'NGN',
    claimedIncomeNaira: parsedClaimedIncome.nairaValue ?? null,
    estimatedCostOriginalAmount: parsedEstimatedCost.originalAmount ?? 0,
    estimatedCostCurrency: parsedEstimatedCost.currency || 'NGN',
    estimatedCostNaira: parsedEstimatedCost.nairaValue ?? 0,
    exchangeRateUsed: parsedClaimedIncome.exchangeRateUsed || rates?.parallelRate || rates?.officialRate || null,
    rateDate: parsedClaimedIncome.rateDate || rates?.rateDate || '',
    rateTier: parsedClaimedIncome.rateTier || 'parallel',
    timeNeeded: String(timeNeeded || '').trim(),
    status: evaluation.status,
    verdictReasoning: evaluation.verdictReasoning,
    ethicalScamCheck: scamCheck,
    horizonFit: evaluation.horizonFit,
    wealthLadderRung: evaluation.wealthLadderRung,
    standbyTrigger: evaluation.standbyTrigger || '',
    standbyRevisitDate: evaluation.standbyRevisitDate || null,
    dropReason: evaluation.dropReason || '',
    adoptedActionSteps: evaluation.adoptedActionSteps || [],
    linkedPriorDropRef: priorDropped
      ? {
          opportunityId: priorDropped._id,
          title: priorDropped.title,
          droppedOn: String(priorDropped.createdAt || '').slice(0, 10),
          dropReason: priorDropped.dropReason,
        }
      : {},
    sources,
  });

  // Always record in Decision Journal (Section 3.5 & 3.19) & sync today's CS Day Ledger
  const journalDoc = await CsDecisionJournal.create({
    userId,
    localDate: today,
    category: 'opportunity_gatekeeper',
    decisionTitle: `${evaluation.status.toUpperCase()}: ${cleanTitle}`,
    verdict: evaluation.status.toUpperCase(),
    reasoning: evaluation.verdictReasoning,
    expectedOutcome:
      evaluation.status === 'adopted'
        ? `Mapped to ${evaluation.wealthLadderRung}`
        : evaluation.status === 'standby'
        ? `Revisit on ${evaluation.standbyRevisitDate}: ${evaluation.standbyTrigger}`
        : `Dropped permanently (${evaluation.dropReason})`,
    mentalModelApplied: 'Opportunity Cost & Inversion',
    relatedOpportunityId: oppDoc._id,
  });

  await CsDayLedger.findOneAndUpdate(
    { userId, date: today },
    {
      $setOnInsert: { userId, date: today },
      $addToSet: { decisionJournalIds: String(journalDoc._id) },
    },
    { upsert: true }
  );

  return {
    opportunity: oppDoc.toObject(),
    decisionJournalEntry: journalDoc.toObject(),
    priorDropReminder: priorDropped
      ? {
          title: priorDropped.title,
          droppedOn: String(priorDropped.createdAt || '').slice(0, 10),
          dropReason: priorDropped.dropReason,
        }
      : null,
  };
}

export async function reEvaluateStandbyOpportunity(userId, oppId, user = null) {
  const existing = await CsOpportunity.findOne({ _id: oppId, userId });
  if (!existing) throw ApiError.notFound('Opportunity not found');
  const evaluated = await evaluateOpportunity({
    userId,
    user,
    title: existing.title,
    description: `${existing.description} (Standby Re-Evaluation)`,
    suggestedBy: existing.suggestedBy,
    claimedIncome: existing.claimedIncome,
    estimatedCost: existing.estimatedCost,
    timeNeeded: existing.timeNeeded,
  });
  // Update the existing doc cleanly or mark reminded & return fresh verdict
  existing.status = evaluated.opportunity.status;
  existing.verdictReasoning = evaluated.opportunity.verdictReasoning;
  existing.standbyRevisitDate = evaluated.opportunity.standbyRevisitDate;
  existing.standbyTrigger = evaluated.opportunity.standbyTrigger;
  existing.dropReason = evaluated.opportunity.dropReason;
  existing.adoptedActionSteps = evaluated.opportunity.adoptedActionSteps;
  existing.standbyLastRemindedAt = new Date();
  await existing.save();

  // Delete duplicate created doc since we updated existing cleanly
  await CsOpportunity.deleteOne({ _id: evaluated.opportunity._id });

  return {
    opportunity: existing.toObject(),
    decisionJournalEntry: evaluated.decisionJournalEntry,
  };
}
