import { CsDirectionPlan } from '../models/CsDirectionPlan.js';
import { CsCurriculumAudit, CsCurriculumSuggestion } from '../models/CsCurriculumSuggestion.js';
import { CsCurriculumOverride } from '../models/CsCurriculumOverride.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsStudySession } from '../models/CsStudySession.js';
import { CurriculumLevel } from '../models/CurriculumLevel.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { getLiveUsdNgnRates, formatNaira } from './csCurrency.service.js';
import {
  USER_AMBITION_VERBATIM,
  SECTION_1_TRAINEE_BASELINE,
  SECTION_2B_VISION_RULES,
} from '../config/csMentorPrompt.js';
import { buildPrivacySafeAiContext, getOrCreateProfile } from './csMentorProfile.service.js';
import { getCurrentCurriculumState } from './curriculum.service.js';
import { performWebResearch } from './csWebResearch.service.js';
import { callGroqJson } from './groqService.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function currentQuarterLabel(dateStr) {
  const [y, m] = dateStr.split('-').map(Number);
  const q = Math.ceil(m / 3);
  return `${y}-Q${q}`;
}

export async function getDirectionPlans(userId) {
  const plans = await CsDirectionPlan.find({ userId }).sort({ createdAt: -1 }).limit(10).lean();
  const active = plans.find((p) => p.status === 'active') || plans[0] || null;
  return { activePlan: active, history: plans };
}

export async function generateDirectionRecommendation({
  userId,
  user = null,
  focusQuestion = '',
} = {}) {
  const tz = user?.timezone || DEFAULT_TZ;
  const [aiCtx, currState, r1, r2, r3] = await Promise.all([
    buildPrivacySafeAiContext(userId, tz),
    getCurrentCurriculumState(userId, tz).catch(() => null),
    performWebResearch('full stack engineer vs AI agents remote demand Nigeria global market', { maxResults: 3 }),
    performWebResearch('Paystack Flutterwave Africa fintech infrastructure API developer opportunity', { maxResults: 3 }),
    performWebResearch('cloud engineering AI developer freelance micro-SaaS remote income', { maxResults: 2 }),
  ]);

  const combinedSources = [...(r1.results || []), ...(r2.results || []), ...(r3.results || [])].slice(0, 6);

  const curriculumSummary = currState
    ? (currState.levelsOverview || []).slice(0, 14).map((l) => ({
        levelId: l.levelId,
        track: l.track,
        title: l.title,
        topicsCount: l.totalTopics,
        projectsCount: l.totalProjects,
        completed: l.isCompleted,
      }))
    : [];

  // Default honest evidence-based recommendation fallback if Groq is rate-limited
  let generated = {
    primaryPath: {
      name: 'AI-Enabled Full-Stack Product & Fintech/Workflow Engineer (TypeScript/MERN + Applied AI + Cloud Deploy)',
      thesis:
        'Anchor first in shipping reliable full-stack web products (React, Node.js, MongoDB/Postgres, Stripe/Paystack APIs, Docker/Cloud deploy), then layer practical LLM tool/agent automation workflows on top instead of skipping fundamentals.',
      whyItFitsYou:
        'Directly converts your Room Zero MERN curriculum into Horizon 1 remote freelance/contract income while giving you the product-building foundation required to own SaaS/fintech software in Horizon 2 and scale across Africa & global markets in Horizon 3.',
      remoteGlobalFit:
        'Companies in Nigeria, the US, Canada, and Europe hire product engineers who can own an entire web workflow end-to-end (UI + API + database + Stripe/Paystack billing + AI workflow integration) fully remotely.',
      nigeriaAfricaContext:
        'High leverage inside Nigeria for B2B SME automation, payment gateway integrations (Paystack, Flutterwave, cross-border USD/NGN settlement), logistics dashboards, and exportable global micro-SaaS built at local cost structure.',
      aiEraDurability:
        'Pure boilerplate coding is commoditizing, but engineers who architect auth, security, payments, data models, cloud reliability, and reliable AI-powered workflows remain scarce and high-value.',
      marketDemandByRegion: {
        nigeriaAfrica: 'Strong demand for fintech/payment integrations, commerce operations SaaS, and remote-capable full-stack generalists.',
        us: 'High remote/contract demand for TypeScript full-stack + LLM application engineers (very competitive at entry level without strong proof-of-work).',
        france: 'Steady demand for full-stack JavaScript/TypeScript + cloud/DevOps skills (French bilingual advantage on your White Room track strengthens cross-border consulting).',
        canada: 'Strong mid/senior remote product engineering demand; entry requires real shipped deployments and clean tests.',
        china: 'Global trade/cross-border e-commerce suppliers and SaaS teams need localization, payment connectors, and supply-chain integrations.',
      },
      estimatedIncomeRanges: [
        { stage: 'Horizon 1 First Paid Work (Months 3-6, Estimate)', estimateNote: 'Roughly ₦200,000–₦1,000,000 per small client MVP / Paystack integration / automation build (highly dependent on outreach & proof of work).' },
        { stage: 'Horizon 1 Remote Junior/Mid Contract (Months 6-12, Estimate)', estimateNote: 'Roughly ₦1,100,000–₦3,500,000/month global remote contract (converted from USD/EUR) or recurring Nigerian SME retainers once 2-3 verified live products ship.' },
        { stage: 'Horizon 2 Owned Product / SaaS (Years 1-4, Estimate)', estimateNote: 'Roughly ₦1,500,000–₦15,000,000+ MRR potential from niche B2B SaaS / fintech tooling — requires customer discovery and distribution.' },
      ],
    },
    backupPath: {
      name: 'Cloud-Backed Backend & Payment Infrastructure Specialist (Node.js/APIs + Cloud + E-Commerce Automation)',
      thesis:
        'Double down specifically on backend APIs, cloud deployment (AWS/Cloudflare/Railway), webhooks, ledger integrity, and commerce payment connectors if frontend UI proves slower to monetize.',
      whenToPivot:
        'Pivot here if after 90 days backend/payment client gigs close faster than full-stack product contracts.',
    },
    aiAgentsDirectAnswer:
      'HONEST ANSWER ON AI AGENTS: Do NOT abandon full-stack fundamentals to chase agent hype blindly, AND do NOT ignore AI. Most "no-code agent" trends saturate fast and lack defensibility. However, engineers who understand databases, auth, APIs, webhooks, error handling, AND can safely wire LLMs/agents into real business workflows (customer support + CRM + payments) beat both pure traditional juniors and prompt-only hobbyists. Keep Full-Stack Web (React/Node/DB + Cloud Deploy) as your foundation (75%), and add Applied AI Integration/Workflows (25%) once your core backend ships reliably.',
    comparisonTable: [
      {
        option: 'Full-Stack Web + Applied AI Integration (Recommended Primary)',
        demandGlobal: 'High (US, Canada, Europe, remote)',
        demandNigeriaAfrica: 'Very High for SME/Fintech apps',
        aiEraDurability: 'High (when shipping real systems)',
        speedToFirstNaira: 'Fastest with live deployed MVPs (est. 3-6 mo)',
        ownableAssetCeiling: 'Very High (SaaS, B2B tools, marketplaces)',
        honestVerdict: 'BEST FIT: Directly compounds your current MERN curriculum toward ownership.',
      },
      {
        option: 'AI Agents & AI Engineering (Pure Play)',
        demandGlobal: 'Fast-growing but volatile & noisy',
        demandNigeriaAfrica: 'Emerging (mostly advisory/SME automation)',
        aiEraDurability: 'Moderate unless backed by strong software engineering',
        speedToFirstNaira: 'Deceptively hard without API/backend mastery',
        ownableAssetCeiling: 'High if domain-specific B2B workflow SaaS',
        honestVerdict: 'LAYER ON TOP after Node/Express/DB mastery — do not make it an excuse to skip core engineering.',
      },
      {
        option: 'Fintech & Payment Gateways (Paystack/Flutterwave/Stripe)',
        demandGlobal: 'High in commerce & SaaS billing',
        demandNigeriaAfrica: 'Critical African growth infrastructure',
        aiEraDurability: 'Extremely Durable (money movement needs strict correctness)',
        speedToFirstNaira: 'Fast for specialized integration contracts',
        ownableAssetCeiling: 'Extreme (Dangote/Paystack/Stripe-scale lesson: infrastructure compounds)',
        honestVerdict: 'EXCELLENT HORIZON 1 & 2 NICHE inside full-stack.',
      },
      {
        option: 'Cloud & DevOps (AWS/Docker/CI/CD)',
        demandGlobal: 'High stability remote demand',
        demandNigeriaAfrica: 'Growing with scaleups & banks',
        aiEraDurability: 'High (AI workloads need infra)',
        speedToFirstNaira: 'Slower entry from zero for pure beginners',
        ownableAssetCeiling: 'Medium alone unless paired with product/agency',
        honestVerdict: 'Learn practical deployment essentials early; do not detour into pure certs yet.',
      },
      {
        option: 'Systems / Rust Only',
        demandGlobal: 'Niche high-paying systems/crypto/infra roles',
        demandNigeriaAfrica: 'Very small local market',
        aiEraDurability: 'High for systems',
        speedToFirstNaira: 'Slowest path to first freelance/product income from Nigeria',
        ownableAssetCeiling: 'Low unless building specialized infra tooling',
        honestVerdict: 'DEFER / DO NOT CHASE NOW — Shiny distraction against Horizon 1 speed.',
      },
      {
        option: 'E-Commerce Automation / Micro-SaaS',
        demandGlobal: 'Large SMB Shopify/Woo/custom market',
        demandNigeriaAfrica: 'High WhatsApp/Instagram commerce pain points',
        aiEraDurability: 'High (merchants pay for orders & conversion)',
        speedToFirstNaira: 'Fast once payment & dashboard basics work',
        ownableAssetCeiling: 'High recurring revenue',
        honestVerdict: 'Strong commercial vehicle for your Horizon 1 -> Horizon 2 bridge.',
      },
    ],
    threeHorizons: {
      horizon1Earn: {
        window: '0-12 months',
        objective: 'Reach sustainable first online USD/NGN income from Nigeria through undeniable deployed proof-of-work and problem-solving contracts.',
        concreteRoutes: [
          'Ship 3 public deployed MERN + payment/AI workflow projects (with clean README, tests, and demo videos).',
          'Offer fixed-scope MVP builds, bug fixes, and Paystack/Flutterwave/Stripe integration work to Nigerian startups & global SMEs via Upwork, X/LinkedIn, and warm founder outreach.',
          'Target first online naira earned within 60-90 days of deliberate building.',
        ],
        firstIncomeMilestones: [
          'Deploy first production full-stack API + UI live',
          'Earn first paid freelance or micro-product Naira/USD settled in ₦',
          'Cross ₦100,000+ cumulative -> ₦1,000,000/month global remote run-rate',
        ],
      },
      horizon2Own: {
        window: '1-4 years',
        objective: 'Convert services cashflow into owned software equity, recurring revenue SaaS, or repeatable B2B infrastructure serving Nigeria, Africa & global customers.',
        concreteRoutes: [],
        equityAssetsToBuild: [
          'Niche SaaS solving costly African/global SME bottlenecks (commerce checkout, B2B reconciliation, AI-assisted support/ops workflows)',
          'Paid developer tools, templates, or specialized consulting retainers seeding product capital',
        ],
        moatStrategy: 'Deep domain reliability, localized African payment/workflow support + global UX quality, direct customer relationships.',
      },
      horizon3Scale: {
        window: '5-15 years',
        objective: 'Compound product distribution, capital allocation, engineering leadership team, and continental African / global platform scale.',
        distributionCapitalHiring: [
          'Reinvest cashflow carefully (Munger compounding discipline)',
          'Hire top African engineering & sales talent remotely from Nigeria',
          'Expand into financial/commerce/enterprise infrastructure serving millions across Africa & diaspora',
        ],
        africanGlobalExpansion: 'Build in Nigeria with global engineering precision — exporting software margin worldwide while solving foundational African commerce & infrastructure problems.',
      },
    },
    nigeriaAfricaOpportunities: [
      {
        sector: 'Fintech & Cross-Border Payment Tooling',
        opportunity: 'Payment orchestration, subscription billing, reconciliation dashboards, Paystack/Flutterwave/Stripe webhook reliability tools for merchants.',
        whyFromNigeria: 'You live inside real African merchant payment friction daily — unfair local insight combined with global remote delivery.',
        estimateNote: 'Estimate: high B2B willingness to pay because failed payments lose direct revenue.',
      },
      {
        sector: 'WhatsApp / Commerce SME Automation',
        opportunity: 'Inventory, invoicing, automated order follow-up, and AI-assisted customer triage for African & global social-commerce sellers.',
        whyFromNigeria: 'Massive underserved SME market running businesses on WhatsApp & Instagram.',
        estimateNote: 'Estimate: roughly ₦15,000–₦75,000/mo SME tiers compound once distribution works.',
      },
      {
        sector: 'Global Remote Full-Stack + AI Product Studio / Micro-SaaS',
        opportunity: 'Earn USD/EUR revenue from US, France, Canada clients settled into Naira while operating with Nigerian cost advantage.',
        whyFromNigeria: 'FX arbitrage extends your Horizon 2 equity runway cleanly without relocating.',
        estimateNote: 'Estimate: roughly ₦2,000,000–₦5,500,000/mo remote contract income accelerates savings & capital depending on live FX rate.',
      },
    ],
    curriculumBackboneVerdict: {
      fitsHorizon1: true,
      honestVerdict:
        'YES as Core Skeleton WITH Targeted Adjustments: Your 34-level MERN Core already aligns well with shipping web products from Nigeria, BUT pure long academic tracks can delay real deployed payments, cloud hosting basics, and practical AI integration. Trim perfectionist over-study on theory topics before building, bring Git + Cloud Deploy + Payment Webhooks + Practical AI API patterns earlier, and tie every level directly to deployed proof-of-work.',
      keepAsBackboneReason: 'JavaScript/TypeScript, React, Node/Express, MongoDB, Auth, and Git/Deploy directly power Horizon 1 income.',
      proposedChangesSummary: 'Run the Curriculum Audit below to review concrete topic additions, priority shifts, and project upgrades before accepting.',
    },
    roadmap: {
      firstIncomeSteps: [
        { stepNumber: 1, title: 'Lock core MERN fundamentals (JS/Node/Express/React/MongoDB)', targetOutcome: 'Complete Core path daily quotas with real tiny builds instead of passive reading', estHours: 80, completed: false },
        { stepNumber: 2, title: 'Ship 2 deployed live apps (one using Paystack/Stripe test billing, one solving a real workflow)', targetOutcome: '2 verifiable live URLs + clean GitHub repos', estHours: 70, completed: false },
        { stepNumber: 3, title: 'Add Cloud Deployment & Practical AI APIs (Groq/OpenAI tool-calling)', targetOutcome: '1 production full-stack + AI web app shipped', estHours: 45, completed: false },
        { stepNumber: 4, title: 'Launch Portfolio, GitHub, CV, LinkedIn & Daily Client/User Outreach', targetOutcome: 'Earn First Online Naira -> First ₦100,000 -> First ₦1,000,000/month', estHours: 40, completed: false },
      ],
      oneYearMap: [
        'Q1-Q2: Clear Core MERN + ship 3 deployed portfolio builds with real auth, databases, tests & payment webhooks.',
        'Q3: Land first paying freelance/remote clients or paid SME builds; cross first ₦100,000 -> ₦1,000,000/mo.',
        'Q4: Niche into fintech/commerce workflows + AI automation; bank capital to fund Horizon 2 product bets.',
      ],
      fiveYearMap: [
        'Years 1-2: Transition from solo contracts into owning a specialized B2B SaaS / developer or commerce tool generating recurring revenue.',
        'Years 3-4: Build a small elite remote team in Nigeria/Africa; expand customer base across Africa, US, France, and Canada.',
        'Year 5: Reinvest free cashflow sustainably across high-margin software products & disciplined capital compounding.',
      ],
      tenYearMap: [
        'Years 5-8: Scale dominant multi-country African & global SaaS/fintech infrastructure platform with strong institutional moats.',
        'Years 8-10+: Compound multi-product capital, talent network, and equity stakes across tech & real-economy infrastructure.',
      ],
    },
  };

  try {
    const aiResp = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        `You are Room Zero's Founder & CS Career Strategist.\n` +
        `Trainee Verbatim Ambition (2B.A): "${aiCtx.profile.ambitionStatement}"\n` +
        `Vision Rules (2B.B): ${SECTION_2B_VISION_RULES.join(' ')}\n` +
        `Trainee Baseline: ${SECTION_1_TRAINEE_BASELINE.join(' ')}\n` +
        `Explicitly answer: Is CS useful? Should he pursue AI agents vs Full-Stack vs Fintech/Payments vs Cloud vs Rust vs E-Commerce across Nigeria/Africa, US, France, Canada, China? Connect Horizon 1 (Earn 0-12m), Horizon 2 (Own 1-4y), Horizon 3 (Scale 5-15y). Label ALL income/market figures explicitly as Estimates. Keep keys EXACTLY matching the requested JSON structure.`,
      userPrompt: JSON.stringify({
        focusQuestion: focusQuestion || 'Full Direction Finder + 3 Horizons + AI Agents Verdict + 1/5/10y Roadmap',
        traineeProfile: aiCtx.profile.onboarding,
        existingCurriculumLevelsSample: curriculumSummary,
        webSources: combinedSources,
        requiredKeys: [
          'primaryPath',
          'backupPath',
          'aiAgentsDirectAnswer',
          'comparisonTable',
          'threeHorizons',
          'nigeriaAfricaOpportunities',
          'curriculumBackboneVerdict',
          'roadmap',
        ],
      }),
      maxTokens: 2000,
      timeoutMs: 15000,
    });

    if (aiResp?.primaryPath?.name && aiResp?.backupPath?.name && aiResp?.aiAgentsDirectAnswer) {
      generated = {
        ...generated,
        ...aiResp,
      };
    }
  } catch (err) {
    console.warn('[DirectionFinder] Groq fallback used:', err.message);
  }

  // Mark previous proposed plans as superseded unless explicitly kept active until user confirms new one
  await CsDirectionPlan.updateMany({ userId, status: 'proposed' }, { $set: { status: 'superseded' } });

  const plan = await CsDirectionPlan.create({
    userId,
    status: 'proposed',
    ...generated,
    sources: combinedSources,
  });

  return plan.toObject();
}

export async function acceptDirectionPlan(userId, planId, timezone = DEFAULT_TZ) {
  const plan = await CsDirectionPlan.findOne({ _id: planId, userId });
  if (!plan) throw ApiError.notFound('Direction plan not found');

  await CsDirectionPlan.updateMany(
    { userId, _id: { $ne: plan._id }, status: 'active' },
    { $set: { status: 'superseded' } }
  );

  plan.status = 'active';
  plan.userConfirmedAt = new Date();
  await plan.save();

  const profile = await getOrCreateProfile(userId);
  profile.chosenDirection = {
    primaryPath: plan.primaryPath?.name || null,
    backupPath: plan.backupPath?.name || null,
    horizon1Goal: plan.threeHorizons?.horizon1Earn?.objective || null,
    horizon2Goal: plan.threeHorizons?.horizon2Own?.objective || null,
    horizon3Goal: plan.threeHorizons?.horizon3Scale?.objective || null,
  };
  await profile.save();

  const dateStr = toLocalDateString(new Date(), timezone);
  const decisionDoc = await CsDecisionJournal.create({
    userId,
    localDate: dateStr,
    category: 'direction_choice',
    decisionTitle: `Confirmed Primary Direction: ${plan.primaryPath?.name}`,
    verdict: 'ADOPTED_DIRECTION',
    reasoning: plan.primaryPath?.whyItFitsYou || 'Selected after 3-horizon analysis.',
    expectedOutcome: plan.threeHorizons?.horizon1Earn?.objective || 'Reach Horizon 1 income.',
    mentalModelApplied: 'Three Horizons & Circle of Competence',
  });

  await CsDayLedger.findOneAndUpdate(
    { userId, date: dateStr },
    {
      $setOnInsert: { userId, date: dateStr },
      $addToSet: { decisionJournalIds: String(decisionDoc._id) },
    },
    { upsert: true }
  );

  return plan.toObject();
}

export async function runQuarterlyDirectionReview(userId, planId, timezone = DEFAULT_TZ) {
  const plan = await CsDirectionPlan.findOne({ _id: planId, userId });
  if (!plan) throw ApiError.notFound('Direction plan not found');

  const today = toLocalDateString(new Date(), timezone);
  const periodLabel = currentQuarterLabel(today);

  const [currState, sessions, rates, profile] = await Promise.all([
    getCurrentCurriculumState(userId, timezone).catch(() => null),
    CsStudySession.find({ userId }).sort({ createdAt: -1 }).limit(90).lean(),
    getLiveUsdNgnRates({ timezone }).catch(() => null),
    CsMentorProfile.findOne({ userId }).lean(),
  ]);

  const livingNgn = Number(profile?.onboarding?.monthlyLivingCostNgn || 0);
  const fxRecheckNote = rates?.available
    ? `Quarterly Naira calibration (${rates.rateDate}): USD/NGN ref ₦${rates.parallelRate || rates.officialRate}${livingNgn > 0 ? ` against ${formatNaira(livingNgn)}/mo living baseline` : ''} — re-verify Wealth Ladder targets against inflation & FX.`
    : 'Quarterly Naira calibration: review Wealth Ladder NGN targets against current inflation and payout platform FX rates.';

  if (rates?.available) {
    await CsMentorProfile.updateOne(
      { userId },
      { $set: { 'fxPreference.lastQuarterlyLadderCheckDate': today } }
    );
  }

  const totalHoursLearned =
    Math.round((sessions.filter((s) => s.type !== 'building').reduce((a, b) => a + (b.durationSec || 0), 0) / 3600) * 10) / 10;
  const totalHoursBuilt =
    Math.round((sessions.filter((s) => s.type === 'building').reduce((a, b) => a + (b.durationSec || 0), 0) / 3600) * 10) / 10;
  const completedCount = sessions.filter((s) => s.status === 'completed').length;

  let verdict = 'behind';
  if (totalHoursBuilt >= 40 && completedCount >= 20) verdict = 'ahead';
  else if (totalHoursBuilt + totalHoursLearned >= 20 && completedCount >= 8) verdict = 'on_track';

  let reviewObj = {
    periodLabel,
    verdict,
    reasoning:
      verdict === 'behind'
        ? `Honest verdict: Logged ${totalHoursLearned}h learning and ${totalHoursBuilt}h building so far. To stay on track for your 1-year Horizon 1 map, convert studying directly into deployed code projects weekly.`
        : `Honest verdict: Logged ${totalHoursLearned}h learning and ${totalHoursBuilt}h building (${completedCount} sessions completed). Keep shipping publicly toward Horizon 1 income.`,
    metricsSnapshot: {
      totalHoursLearned,
      totalHoursBuilt,
      completedSessions: completedCount,
      curriculumPercent: currState?.overallProgress?.percent || 0,
    },
    adjustments: [
      'Ensure at least 2 hours building for every 1 hour learning.',
      'Push verified commits and live links before marking milestones complete.',
      fxRecheckNote,
    ],
  };

  try {
    const aiRev = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        'You are the CS Mentor conducting an honest Quarterly Progress Review against 1/5/10-year direction maps. Never flatter. Output strict JSON: { "verdict": "on_track"|"behind"|"ahead", "reasoning": string, "adjustments": string[] }.',
      userPrompt: JSON.stringify({
        primaryPath: plan.primaryPath?.name,
        oneYearMap: plan.roadmap?.oneYearMap,
        metrics: reviewObj.metricsSnapshot,
      }),
      maxTokens: 500,
    });
    if (['on_track', 'behind', 'ahead'].includes(aiRev?.verdict) && aiRev?.reasoning) {
      reviewObj.verdict = aiRev.verdict;
      reviewObj.reasoning = aiRev.reasoning;
      if (Array.isArray(aiRev.adjustments)) reviewObj.adjustments = aiRev.adjustments;
    }
  } catch {
    // Deterministic fallback stays intact
  }

  plan.quarterlyReviews.unshift(reviewObj);
  plan.quarterlyReviews = plan.quarterlyReviews.slice(0, 12);
  await plan.save();
  return plan.toObject();
}

// ── Section 3.4: Non-Destructive Curriculum Audit & Explicit Accept/Reject Suggestions ──

export async function getCurriculumAuditState(userId) {
  const [latestAudit, suggestions, overrideDoc] = await Promise.all([
    CsCurriculumAudit.findOne({ userId }).sort({ createdAt: -1 }).lean(),
    CsCurriculumSuggestion.find({ userId }).sort({ createdAt: -1 }).limit(60).lean(),
    CsCurriculumOverride.findOne({ userId }).lean(),
  ]);

  return {
    latestAudit,
    suggestions,
    overrideDoc: overrideDoc || null,
  };
}

export async function runCurriculumAudit(userId, user = null) {
  const tz = user?.timezone || DEFAULT_TZ;
  const [currState, rawLevels, dirData] = await Promise.all([
    getCurrentCurriculumState(userId, tz),
    CurriculumLevel.find().sort({ order: 1 }).lean(),
    getDirectionPlans(userId),
  ]);

  const validLevelIds = new Set(rawLevels.map((l) => l.levelId));
  const levelBriefs = rawLevels.slice(0, 35).map((l) => ({
    levelId: l.levelId,
    order: l.order,
    track: l.track,
    title: l.title,
    topicSample: (l.topics || []).slice(0, 6).map((t) => ({ id: t.id, text: t.text })),
    projectCount: (l.projects || []).length,
  }));

  const primaryPathName =
    dirData.activePlan?.primaryPath?.name ||
    'AI-Enabled Full-Stack Web & Fintech/Workflow Engineer serving global remote markets from Nigeria';

  const fallbackFirstId = rawLevels.find((l) => l.levelId === 'l0')?.levelId || rawLevels[0]?.levelId;
  const fallbackCloudOrSpecId =
    rawLevels.find((l) => l.track === 'specialize')?.levelId ||
    rawLevels.find((l) => l.levelId === 'l8')?.levelId ||
    fallbackFirstId;
  const fallbackCareerId =
    rawLevels.find((l) => l.track === 'career')?.levelId || fallbackCloudOrSpecId;

  let auditResult = {
    overallVerdict:
      'Strong core MERN skeleton for Horizon 1, BUT needs earlier practical cloud deployment, Nigerian/global payment gateway webhooks (Paystack + Stripe), and applied LLM/AI workflow topics instead of keeping all real-world shipping skills late in the track.',
    fitsHorizon1Backbone: true,
    strengths: [
      'Solid progression from JS fundamentals (`00 The Reset`) through Node.js, Express, MongoDB, and React.',
      'Project-driven checklists already exist cleanly in every level.',
    ],
    missing: [
      'Payment Gateway Webhooks & Idempotency (Paystack/Flutterwave + Stripe) required for monetization.',
      'Applied AI Integration (structured LLM outputs, tool calling, streaming UI) mapped to beginner-friendly steps.',
      'Practical Cloud & VPS/Managed Deployment troubleshooting for low-cost Nigerian/remote apps.',
    ],
    outdated: [
      'Avoid spending excessive days memorizing legacy `var` edge cases before building modern ES module apps.',
    ],
    wrongOrder: [
      'Git & Deployment basics (`08 Git & GitHub`) should sit right alongside Level 00-02 so every build goes live immediately.',
    ],
    suggestions: [
      {
        actionType: 'add_topic',
        levelId: fallbackCloudOrSpecId,
        title: 'Add Payment Gateways & Webhook Idempotency (Paystack / Stripe)',
        rationale:
          'Directly serves Horizon 1 (Earn): clients and SaaS products in Nigeria & globally pay engineers who handle checkout & verified webhooks safely.',
        payload: {
          topicText: 'Payment Gateways & Webhook Idempotency (Paystack / Flutterwave / Stripe signatures & ledger safety)',
          tags: ['fintech', 'payments', 'horizon1'],
        },
      },
      {
        actionType: 'add_topic',
        levelId: fallbackCareerId,
        title: 'Add Practical AI Integration & Streaming Workflows',
        rationale:
          'Addresses your fear of falling behind in AI without leaving full-stack: learn structured JSON prompting, SSE streaming, and safe fallback patterns.',
        payload: {
          topicText: 'Applied AI Engineering in Full-Stack Apps (Tool calling, JSON validation, streaming SSE & cost control)',
          tags: ['ai', 'streaming', 'horizon1'],
        },
      },
      {
        actionType: 'add_project',
        levelId: fallbackCloudOrSpecId,
        title: 'Add Horizon 1 Monetizable Micro-SaaS / Payment Webhook Project',
        rationale:
          'Gives undeniable global/Nigerian portfolio proof-of-work that clients can test live.',
        payload: {
          name: 'SaaS Checkout & Automated Receipt Ledger (Paystack + Stripe)',
          brief: 'Build a multi-currency payment webhook listener with signature verification, idempotent invoice storage, and live receipt PDF/email dispatch.',
          reqs: [
            { text: 'Verify cryptographic webhook signatures cleanly' },
            { text: 'Guarantee zero double-credit via idempotent transaction keys' },
            { text: 'Deploy live URL + README documenting curl/test webhook verification' },
          ],
        },
      },
    ],
  };

  try {
    const aiAudit = await callGroqJson({
      feature: 'general_json',
      systemPrompt:
        `You are auditing an existing 34-level MERN curriculum against the trainee's Horizon 1 (Earn remote income from Nigeria) and Direction: "${primaryPathName}".\n` +
        `Be completely honest: highlight strengths, missing skills (payments, cloud deploy, practical AI, testing), outdated/slow areas, ordering problems, and generate 3 to 5 concrete suggestions referencing ONLY levelIds present in levelsSample.\n` +
        `Strict JSON: { "overallVerdict": string, "fitsHorizon1Backbone": boolean, "strengths": string[], "missing": string[], "outdated": string[], "wrongOrder": string[], "suggestions": [{ "actionType": "add_topic"|"deprioritize_topic"|"add_project"|"update_level_tip", "levelId": string, "title": string, "rationale": string, "payload": object }] }`,
      userPrompt: JSON.stringify({
        currentPercent: currState.overallProgress?.percent || 0,
        levelsSample: levelBriefs,
      }),
      maxTokens: 1600,
      timeoutMs: 14000,
    });

    if (aiAudit?.overallVerdict && Array.isArray(aiAudit?.suggestions) && aiAudit.suggestions.length > 0) {
      auditResult = {
        ...auditResult,
        ...aiAudit,
        suggestions: aiAudit.suggestions
          .filter((s) => s?.levelId && validLevelIds.has(s.levelId) && s?.title && s?.rationale)
          .slice(0, 6),
      };
    }
  } catch (err) {
    console.warn('[CurriculumAudit] Groq fallback used:', err.message);
  }

  // Archive/clear older UNDECIDED suggestions only; accepted/rejected decisions remain in history
  await CsCurriculumSuggestion.deleteMany({ userId, status: 'pending' });

  const auditDoc = await CsCurriculumAudit.create({
    userId,
    directionPlanId: dirData.activePlan?._id || null,
    overallVerdict: auditResult.overallVerdict,
    fitsHorizon1Backbone: Boolean(auditResult.fitsHorizon1Backbone),
    strengths: auditResult.strengths || [],
    missing: auditResult.missing || [],
    outdated: auditResult.outdated || [],
    wrongOrder: auditResult.wrongOrder || [],
  });

  const levelLookup = Object.fromEntries(rawLevels.map((l) => [l.levelId, l.title]));
  const suggestionDocs = await CsCurriculumSuggestion.insertMany(
    (auditResult.suggestions || []).map((s) => ({
      auditId: auditDoc._id,
      userId,
      actionType: ['add_topic', 'deprioritize_topic', 'add_project', 'reorder_level', 'update_level_tip'].includes(
        s.actionType
      )
        ? s.actionType
        : 'add_topic',
      levelId: validLevelIds.has(s.levelId) ? s.levelId : fallbackFirstId,
      levelTitle: levelLookup[s.levelId] || levelLookup[fallbackFirstId] || s.levelId,
      title: s.title,
      rationale: s.rationale,
      payload: s.payload || {},
      status: 'pending',
    }))
  );

  return {
    audit: auditDoc.toObject(),
    suggestions: suggestionDocs.map((d) => d.toObject()),
  };
}

export async function decideCurriculumSuggestion(userId, suggestionId, decision, timezone = DEFAULT_TZ) {
  if (!['accept', 'reject'].includes(decision)) {
    throw ApiError.badRequest('decision must be accept or reject');
  }
  const suggestion = await CsCurriculumSuggestion.findOne({ _id: suggestionId, userId });
  if (!suggestion) throw ApiError.notFound('Curriculum suggestion not found');

  suggestion.status = decision === 'accept' ? 'accepted' : 'rejected';
  suggestion.decidedAt = new Date();
  await suggestion.save();

  if (decision === 'accept') {
    let overrideDoc = await CsCurriculumOverride.findOne({ userId });
    if (!overrideDoc) {
      overrideDoc = new CsCurriculumOverride({ userId });
    }

    if (suggestion.actionType === 'add_topic') {
      const text = suggestion.payload?.topicText || suggestion.title;
      const newTopicId = `mentor_t_${suggestion._id}`;
      const alreadyExists = overrideDoc.addedTopics.some((t) => String(t.suggestionId) === String(suggestion._id));
      if (!alreadyExists) {
        overrideDoc.addedTopics.push({
          levelId: suggestion.levelId,
          id: newTopicId,
          text,
          tags: Array.isArray(suggestion.payload?.tags) ? suggestion.payload.tags : ['mentor-adopted'],
          suggestionId: suggestion._id,
        });
      }
    } else if (suggestion.actionType === 'deprioritize_topic' && suggestion.payload?.topicId) {
      if (!overrideDoc.removedTopicIds.includes(suggestion.payload.topicId)) {
        overrideDoc.removedTopicIds.push(suggestion.payload.topicId);
      }
    } else if (suggestion.actionType === 'add_project') {
      const pName = suggestion.payload?.name || suggestion.title;
      const newProjId = `mentor_p_${suggestion._id}`;
      const alreadyExists = overrideDoc.addedProjects.some(
        (p) => String(p.suggestionId) === String(suggestion._id)
      );
      if (!alreadyExists) {
        overrideDoc.addedProjects.push({
          levelId: suggestion.levelId,
          id: newProjId,
          tier: 'Mentor Suggested',
          name: pName,
          brief: suggestion.payload?.brief || suggestion.rationale,
          portfolio: true,
          reqs: (suggestion.payload?.reqs || []).map((r, i) => ({
            id: `${newProjId}_req_${i}`,
            text: typeof r === 'string' ? r : r.text,
          })),
          hints: ['Deploy live, verify zero console/server errors, and run Build Verification once shipped.'],
          stretch: suggestion.payload?.stretch || null,
          suggestionId: suggestion._id,
        });
      }
    } else if (suggestion.actionType === 'update_level_tip' && suggestion.payload?.employTip) {
      overrideDoc.levelNoteOverrides = {
        ...(overrideDoc.levelNoteOverrides || {}),
        [suggestion.levelId]: suggestion.payload.employTip,
      };
      overrideDoc.markModified('levelNoteOverrides');
    } else if (suggestion.actionType === 'reorder_level' && suggestion.payload?.newOrder !== undefined) {
      overrideDoc.levelOrderOverrides = {
        ...(overrideDoc.levelOrderOverrides || {}),
        [suggestion.levelId]: Number(suggestion.payload.newOrder),
      };
      overrideDoc.markModified('levelOrderOverrides');
    }

    await overrideDoc.save();
  }

  const dateStr = toLocalDateString(new Date(), timezone);
  await CsDecisionJournal.create({
    userId,
    localDate: dateStr,
    category: 'curriculum_change',
    decisionTitle: `${decision === 'accept' ? 'Accepted' : 'Rejected'} Curriculum Change: ${suggestion.title}`,
    verdict: decision.toUpperCase(),
    reasoning: suggestion.rationale,
    expectedOutcome: decision === 'accept' ? `Applied to level ${suggestion.levelId}.` : 'Preserved original curriculum item.',
  });

  return { suggestion: suggestion.toObject() };
}
