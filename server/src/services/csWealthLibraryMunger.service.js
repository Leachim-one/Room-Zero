import { CsWealthLadder } from '../models/CsWealthLadder.js';
import { CsFounderBook } from '../models/CsFounderBook.js';
import { CsMentalModelEntry } from '../models/CsMentalModelEntry.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsBuildReview } from '../models/CsBuildReview.js';
import { CsQuest } from '../models/CsQuest.js';
import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsDirectionPlan } from '../models/CsDirectionPlan.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { getOrCreateProfile, buildPrivacySafeAiContext } from './csMentorProfile.service.js';
import { formatNaira, getLiveUsdNgnRates, migrateExistingUsdToNaira } from './csCurrency.service.js';
import { logStudySessionAndWrapUp } from './csMentorLedger.service.js';
import { safeRecordProgressEvent, toLocalDateString } from './progressEvents.service.js';
import { callGroqJson } from './groqService.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';

function getIsoWeekKey(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function buildDefaultLadderRungs(
  pathName = 'AI-Enabled Full-Stack & Fintech Engineer',
  profile = null,
  rates = null
) {
  const livingCost = Number(profile?.onboarding?.monthlyLivingCostNgn || 0) || 150000;
  const comfortableIncome = Math.max(1000000, Number(profile?.onboarding?.minComfortableIncomeNgn || 0));
  const fxNote = rates?.available
    ? ` (approx. $${Math.round(100000 / (rates.parallelRate || rates.officialRate)).toLocaleString('en-US')} USD equivalent at ₦${Math.round(rates.parallelRate || rates.officialRate).toLocaleString('en-US')}, rate date ${rates.rateDate})`
    : '';

  return [
    {
      index: 0,
      key: 'rung_0_foundation',
      title: 'Rung 0: Foundation & Verified Proof of Work',
      horizon: 'H1 Earn',
      targetNairaMin: 0,
      targetCurrencyNote: 'Zero paid client income yet — focus 100% on deployable proof.',
      customTargetForPath: `Deploy 2 real ${pathName} apps with clean README & zero secrets.`,
      exactRequirementsToClear: [
        'Complete JavaScript/MERN core fundamentals & deploy at least 1 live working app',
        'Pass 1 verified Build Review in Section 3.9',
      ],
      achieved: true,
      achievedAt: new Date(),
      confirmedActuallyReceived: true,
    },
    {
      index: 1,
      key: 'rung_1_first_naira',
      title: 'Rung 1: First Online Naira Earned',
      horizon: 'H1 Earn',
      targetNairaMin: 1,
      targetCurrencyNote: 'Any legitimate received & cleared Naira/USD cash (not just invoiced).',
      customTargetForPath: 'Get paid real NGN or USD (converted to ₦) for a technical deliverable or fix.',
      exactRequirementsToClear: [
        'Pass Build Verification on a client-grade MVP / Paystack integration',
        'Complete Portfolio Quest + send >= 5 targeted outreach messages (3.10)',
        'Receive actual cleared payout into bank/fintech account',
      ],
    },
    {
      index: 2,
      key: 'rung_2_first_client',
      title: 'Rung 2: First Paying Global / SME Client',
      horizon: 'H1 Earn',
      targetNairaMin: 50000,
      targetCurrencyNote: 'Typical Nigerian SME / starter freelance milestone (roughly ₦50,000+).',
      customTargetForPath: 'Deliver end-to-end web app/API for an independent paying client.',
      exactRequirementsToClear: [
        'Close first formal or repeat client scope (freelance/SME)',
        'Deliver live URL with zero broken core flows and receive final payment',
      ],
    },
    {
      index: 3,
      key: 'rung_3_first_100',
      title: 'Rung 3: First ₦100,000+ Cumulative Software Income',
      horizon: 'H1 Earn',
      targetNairaMin: 100000,
      targetCurrencyNote: `₦100,000 net received from engineering${fxNote}.`,
      customTargetForPath: 'Cross ₦100,000 net earned & received strictly through verified engineering work.',
      exactRequirementsToClear: [
        'Reach ₦100,000+ net received in Money Log from client contracts or paid micro-tools',
        'Log verified cleared payout receipt proof',
      ],
    },
    {
      index: 4,
      key: 'rung_4_living_costs',
      title: `Rung 4: First Month Covering Living Costs (${formatNaira(livingCost)}/mo)`,
      horizon: 'H1 Earn',
      targetNairaMin: livingCost,
      targetCurrencyNote: `Monthly net received income >= your ${formatNaira(livingCost)} monthly living baseline.`,
      customTargetForPath: `Cover 100% of monthly Nigerian living expenses (${formatNaira(livingCost)}) from remote/SME software work.`,
      exactRequirementsToClear: [
        `Clear ${formatNaira(livingCost)} net in a single calendar month`,
        'Build an initial emergency cash buffer',
      ],
    },
    {
      index: 5,
      key: 'rung_5_1m_month',
      title: `Rung 5: First ${formatNaira(comfortableIncome)}/Month Run-Rate`,
      horizon: 'H1 Earn',
      targetNairaMin: comfortableIncome,
      targetCurrencyNote: 'Global remote contract / multiple SME retainers settled in ₦.',
      customTargetForPath: `Sustain ${formatNaira(comfortableIncome)}+/mo via remote engineering contracts or Paystack/FX client retainers.`,
      exactRequirementsToClear: [
        `Combine steady remote contracts / retainers totaling ${formatNaira(comfortableIncome)}+/mo`,
        'Maintain healthy operating surplus to fund Horizon 2 bets',
      ],
    },
    {
      index: 6,
      key: 'rung_6_owned_product',
      title: 'Rung 6: First Owned Product With Paying Users',
      horizon: 'H2 Own',
      targetNairaMin: 250000,
      targetCurrencyNote: 'First recurring equity asset you own 100%.',
      customTargetForPath: 'Transition surplus skills into software/equity asset you own 100%.',
      exactRequirementsToClear: [
        'Validate pain cheaply via Entrepreneurship Incubator (3.15)',
        'Launch B2B SaaS / fintech product with first non-friend paying subscribers',
      ],
    },
    {
      index: 7,
      key: 'rung_7_recurring_mrr',
      title: 'Rung 7: Consistent Recurring Revenue (MRR)',
      horizon: 'H2 Own',
      targetNairaMin: 1500000,
      targetCurrencyNote: 'Predictable monthly subscription retention in Naira / USD.',
      customTargetForPath: 'Build automated monthly Paystack/Stripe billing retention.',
      exactRequirementsToClear: [
        'Achieve multi-month net retention with recurring B2B/SaaS subscriptions',
        'Automate onboarding, docs & support workflows',
      ],
    },
    {
      index: 8,
      key: 'rung_8_scale_engine',
      title: 'Rung 8: ₦10,000,000/Month Profitable Product Engine & First Operators',
      horizon: 'H3 Scale',
      targetNairaMin: 10000000,
      targetCurrencyNote: 'Quarterly recalibrated against FX & inflation for multi-market margin.',
      customTargetForPath: 'Scale high-margin African & global SaaS / infrastructure revenue and hire first operators.',
      exactRequirementsToClear: [
        'Cross ₦10,000,000/mo gross product revenue with repeatable acquisition channel',
        'Document SOPs and fund first A-player collaborators from cashflow',
      ],
    },
    {
      index: 9,
      key: 'rung_9_profitable_company',
      title: 'Rung 9: Profitable Multi-Market Company',
      horizon: 'H3 Scale',
      targetNairaMin: 50000000,
      targetCurrencyNote: 'Diversified African & global remote software revenue.',
      customTargetForPath: 'Establish strong multi-country distribution across Africa & global remote.',
      exactRequirementsToClear: [
        'Operate durable entity with diversified enterprise/SME customer base',
        'Reinvest profits disciplined by Munger capital allocation models',
      ],
    },
    {
      index: 10,
      key: 'rung_10_institutional_beyond',
      title: 'Rung 10: Capital Allocation, Institutional Scale & Beyond',
      horizon: 'H3 Scale',
      targetNairaMin: 250000000,
      targetCurrencyNote: 'Compounding generational African & global equity.',
      customTargetForPath: 'Compound generational equity across African & global technology/infrastructure.',
      exactRequirementsToClear: [
        'Compound profitable core assets or strategic acquisitions cleanly',
        'Execute decade-scale vision aligned with Section 2B.A',
      ],
    },
  ];
}

/**
 * Curated & verified Founder Library (Section 3.18). Zero invented titles.
 */
export const STARTER_FOUNDER_LIBRARY = [
  // Foundation (Rung 0+)
  {
    bookKey: 'atomic_habits',
    title: 'Atomic Habits',
    authorOrHost: 'James Clear',
    mediaType: 'book',
    stageTag: 'foundation',
    minRungRequired: 0,
    orderPriority: 1,
    whyThisBookWhyNow: 'Fixes inconsistency and restarting-after-slumps when building your daily 1h Learn -> 2h Build habit.',
    summaryInMentorWords:
      'Big breakthroughs come from 1% daily systems, environment design (removing phone friction), identity-based habits ("I am a builder who ships daily"), and the never-miss-twice rule.',
    applyThisChapterAction: 'Put your phone in another room before starting your next 60m Learn timer block.',
    quizPrompt: 'Explain James Clear’s "never miss twice" rule and how you apply it after a power/sick day.',
  },
  {
    bookKey: 'mamba_mentality',
    title: 'The Mamba Mentality: How I Play',
    authorOrHost: 'Kobe Bryant',
    mediaType: 'book',
    stageTag: 'foundation',
    minRungRequired: 0,
    orderPriority: 2,
    whyThisBookWhyNow: 'Direct blueprint for obsessive daily fundamentals and outworking early disadvantages (3.14).',
    summaryInMentorWords:
      'Greatness comes from falling in love with boring fundamentals at 4 AM, studying game film relentlessly (debugging & code reviews), and showing up every day while guarding longevity.',
    applyThisChapterAction: 'Record and review one bug/mistake from today’s code session like Kobe studying game film.',
    quizPrompt: 'What does "studying game film" look like for a software engineer?',
  },
  {
    bookKey: 'deep_work',
    title: 'Deep Work',
    authorOrHost: 'Cal Newport',
    mediaType: 'book',
    stageTag: 'foundation',
    minRungRequired: 0,
    orderPriority: 3,
    whyThisBookWhyNow: 'Protects focus against context-switching, social media scrolling, and shiny-object hopping.',
    summaryInMentorWords:
      'Rare, valuable skills require uninterrupted cognitive focus without tab-switching every 4 minutes. Treat focused 60–120m blocks like non-negotiable deep-work sessions.',
    applyThisChapterAction: 'Complete one distraction-free 60m block in Focus & Coach with notifications silenced.',
    quizPrompt: 'Why does shallow busyness create zero career moat compared to deep deliberate building?',
  },
  {
    bookKey: 'almanack_naval',
    title: 'The Almanack of Naval Ravikant',
    authorOrHost: 'Eric Jorgenson',
    mediaType: 'book',
    stageTag: 'foundation',
    minRungRequired: 0,
    orderPriority: 4,
    whyThisBookWhyNow: 'Explains why code & media are permissionless leverage you can build from Nigeria for global markets.',
    summaryInMentorWords:
      'You will not get rich renting your hours forever. Build specific knowledge and permissionless leverage (software code scales globally at zero marginal cost of replication) to eventually own equity.',
    applyThisChapterAction: 'Identify one reusable utility script or SaaS workflow you can ship once and serve 100+ users.',
    quizPrompt: 'Why is software code called "permissionless leverage"?',
  },
  // Earn & Validate (Rung 0-1+)
  {
    bookKey: 'mom_test',
    title: 'The Mom Test',
    authorOrHost: 'Rob Fitzpatrick',
    mediaType: 'book',
    stageTag: 'earn_validate',
    minRungRequired: 0,
    orderPriority: 5,
    whyThisBookWhyNow: 'Stops you from building products nobody pays for when talking to prospective SMEs or clients.',
    summaryInMentorWords:
      'Never ask "Would you use my app?" — people lie to be polite. Ask about their concrete past workflow, what broke last week, how much time/money it cost them, and whether they pay today.',
    applyThisChapterAction: 'Send 3 real Nigerian SMEs/founders one Mom-Test question asking how they currently handle invoicing or bookings.',
    quizPrompt: 'Rewrite "Would you pay for an invoicing app?" into a proper Mom Test question.',
  },
  {
    bookKey: 'lean_startup',
    title: 'The Lean Startup',
    authorOrHost: 'Eric Ries',
    mediaType: 'book',
    stageTag: 'earn_validate',
    minRungRequired: 1,
    orderPriority: 6,
    whyThisBookWhyNow: 'Guides rapid Build-Measure-Learn loops once earning first clients before over-building heavy infrastructure.',
    summaryInMentorWords:
      'Treat every product assumption as a testable experiment. Ship a tiny Minimum Viable Product to real users immediately instead of hiding in localhost perfectionism for months.',
    applyThisChapterAction: 'Ship a single-feature MVP and get real user feedback within 72 hours.',
    quizPrompt: 'What makes validated learning fundamentally different from building lots of features?',
  },
  // Money (Rung 0+)
  {
    bookKey: 'psychology_of_money',
    title: 'The Psychology of Money',
    authorOrHost: 'Morgan Housel',
    mediaType: 'book',
    stageTag: 'money',
    minRungRequired: 0,
    orderPriority: 7,
    whyThisBookWhyNow: 'Builds emotional discipline around compounding, survival, avoiding foolish risk, and patience.',
    summaryInMentorWords:
      'Wealth is what you don’t spend; survival guarantees you stay in the game long enough for compounding to work. Avoid high-risk shortcuts that can wipe out your runway.',
    applyThisChapterAction: 'Define your non-negotiable emergency cash rule before ever touching speculative trades.',
    quizPrompt: 'Why does survival + never getting wiped out matter more than highest short-term return?',
  },
  // Greats & Founders Podcast Verified Works
  {
    bookKey: 'elon_isaacson',
    title: 'Elon Musk (plus Founders Podcast #399 & #369)',
    authorOrHost: 'Walter Isaacson / David Senra',
    mediaType: 'book',
    stageTag: 'greats',
    minRungRequired: 0,
    orderPriority: 8,
    whyThisBookWhyNow: 'Shows relentless first-principles engineering ("the algorithm": question requirements, delete parts, simplify, accelerate) while warning against avoidable chaos.',
    summaryInMentorWords:
      'Musk deletes unnecessary complexity relentlessly, takes calculated asymmetric ownership bets when young, and demands truth at the physics/engineering level — while reminding us burnout & unnecessary chaos carry real human cost.',
    applyThisChapterAction: 'Apply Musk’s deletion step: cut 2 unnecessary features from your current project spec so v1 ships this week.',
    quizPrompt: 'Name the first 2 steps of Elon Musk’s manufacturing/engineering algorithm.',
    verifiedSourceNote: 'Verified: Walter Isaacson (2023) & Founders Podcast #399 How Elon Works / #369 Early Days of SpaceX.',
  },
  {
    bookKey: 'everything_store_invent_wander',
    title: 'The Everything Store & Invent and Wander (Founders #179, #282)',
    authorOrHost: 'Brad Stone / Jeff Bezos',
    mediaType: 'book',
    stageTag: 'greats',
    minRungRequired: 1,
    orderPriority: 9,
    whyThisBookWhyNow: 'Teaches Day 1 customer obsession, Regret Minimization Framework, and turning internal infra (AWS) into cloud platforms.',
    summaryInMentorWords:
      'Bezos focuses relentlessly on what will NOT change over 10 years (customers want fast, reliable, cheaper), builds primitives internally first (which became AWS), and uses long-term compounding timelines.',
    applyThisChapterAction: 'Write your 10-year constant customer truth for the software path you chose in Direction (3.3).',
    quizPrompt: 'What was Jeff Bezos’s Regret Minimization Framework decision test?',
    verifiedSourceNote: 'Verified: Brad Stone (The Everything Store), Jeff Bezos Shareholder Letters (Invent and Wander), Founders #179 & #282.',
  },
  {
    bookKey: 'facebook_effect',
    title: 'The Facebook Effect',
    authorOrHost: 'David Kirkpatrick',
    mediaType: 'book',
    stageTag: 'greats',
    minRungRequired: 2,
    orderPriority: 10,
    whyThisBookWhyNow: 'Case study in ruthless wedge focus (single college campus first before global network scale).',
    summaryInMentorWords:
      'Instead of launching to "everyone" vaguely, dominate one tiny dense niche completely until retention is undeniable, then expand adjacent.',
    applyThisChapterAction: 'Narrow your target product market down to ONE specific city/niche segment first.',
    quizPrompt: 'Why did starting tightly at one college beat launching to all of US internet Day 1?',
  },
  {
    bookKey: 'poor_charlie_almanack',
    title: "Poor Charlie's Almanack (plus Founders #329 & #221)",
    authorOrHost: 'Peter Kaufman / Charlie Munger',
    mediaType: 'book',
    stageTag: 'greats',
    minRungRequired: 0,
    orderPriority: 11,
    whyThisBookWhyNow: 'Origin of Section 3.19 latticework mental models: inversion, circle of competence, incentives, avoiding stupidity.',
    summaryInMentorWords:
      'Instead of trying to be brilliant, consistently avoid fatal errors ("All I want to know is where I’m going to die, so I’ll never go there"), stay inside your expanding circle of competence, and follow incentives.',
    applyThisChapterAction: 'Run Inversion on this month: list 3 actions guaranteed to ruin your progress, then block them cleanly.',
    quizPrompt: 'State Charlie Munger’s core Principle of Inversion.',
    verifiedSourceNote: 'Verified: Peter Kaufman (Ed.) & Founders Podcast #329 / #221.',
  },
  // Verified African Founder Biographies & Essays
  {
    bookKey: 'aliko_dangote_bio',
    title: 'Aliko Mohammad Dangote: The Biography of the Richest Black Person in the World',
    authorOrHost: 'Moshood Ademola Fayemiwo & Margie Marie Neal',
    mediaType: 'book',
    stageTag: 'africa_founders',
    minRungRequired: 0,
    orderPriority: 12,
    whyThisBookWhyNow: 'African context: turning distribution trading first (Earn/cashflow) -> vertical domestic manufacturing infrastructure (Own/Scale).',
    summaryInMentorWords:
      'Dangote did not start with giant refineries on Day 1: he started with commercial distribution arbitrage in Nigeria, built deep operational supply-chain discipline, and systematically reinvested profits into local backward integration (cement, sugar, refining). Note: Founders Podcast has no dedicated Dangote episode yet, so this verified biography & public financial records fill the gap honestly.',
    applyThisChapterAction: 'Follow the Dangote progression: master cashflow distribution (client services/API integrations) BEFORE demanding giant capital.',
    quizPrompt: 'How did Dangote sequence cashflow accumulation before capital-heavy infrastructure ownership?',
    verifiedSourceNote: 'Verified biography by Fayemiwo & Neal; Founders Podcast checked — no Dangote episode exists.',
  },
  {
    bookKey: 'tony_elumelu_africapitalism',
    title: 'Africapitalism: The Path to Economic Prosperity and Social Wealth',
    authorOrHost: 'Tony O. Elumelu / The Tony Elumelu Foundation',
    mediaType: 'essay',
    stageTag: 'africa_founders',
    minRungRequired: 0,
    orderPriority: 13,
    whyThisBookWhyNow: 'Directly bridges your desire to stay in Nigeria and build top-tier economic + social value across the continent.',
    summaryInMentorWords:
      'Elumelu argues Africa’s long-term transformation belongs to African entrepreneurs investing patiently in local institutional gaps (payments, energy, SME tooling, banking turnaround like UBA/Heirs) that create both enduring profit and shared regional wealth.',
    applyThisChapterAction: 'Identify one genuine institutional inefficiency in Nigerian SME software you can solve cleanly.',
    quizPrompt: 'What is the core dual goal of Elumelu’s Africapitalism philosophy?',
    verifiedSourceNote: 'Verified official white paper essay by The Tony Elumelu Foundation.',
  },
  {
    bookKey: 'strive_masiyiwa_essays',
    title: 'How to Build a Multi-Billion Dollar Business & TownHall Founder Essays',
    authorOrHost: 'Strive Masiyiwa (Econet / Cassava Technologies)',
    mediaType: 'essay',
    stageTag: 'africa_founders',
    minRungRequired: 1,
    orderPriority: 14,
    whyThisBookWhyNow: 'Masterclass in overcoming regulatory resistance, integrity without bribes, and building digital African infrastructure (Econet / Liquid / Cassava AI).',
    summaryInMentorWords:
      'Masiyiwa battled monopolistic telecom hurdles for years without paying bribes, turned adversity into legal & engineering excellence, and scaled mobile, fiber, and African cloud/AI infrastructure across borders with strict ethical standards (2B.B).',
    applyThisChapterAction: 'Hold strict ethical integrity on every client/business pitch (zero shortcuts, zero bribery/scam tactics).',
    quizPrompt: 'Why did Masiyiwa treat ethical integrity as a long-term competitive moat in African telecom/tech?',
    verifiedSourceNote: 'Verified essays/publications by Strive Masiyiwa.',
  },
  // Own & Build Stage-Locked Books (Rung 3-5+ guard against premature distraction!)
  {
    bookKey: 'zero_to_one',
    title: 'Zero to One',
    authorOrHost: 'Peter Thiel',
    mediaType: 'book',
    stageTag: 'own_build',
    minRungRequired: 3,
    orderPriority: 15,
    whyThisBookWhyNow: 'Applies once you are building owned Horizon 2 products and designing defensible monopoly wedges rather than commodity clones.',
    summaryInMentorWords:
      'Competition destroys margins; aim to create unique 10x value in a small niche first (secret insight + proprietary technology + distribution) rather than launching the 50th identical marketplace.',
    applyThisChapterAction: 'Define the 1 secret insight competitors ignore in your niche SaaS wedge.',
    quizPrompt: 'Why is starting in a tiny niche monopoly smarter than chasing a giant crowded market on Day 1?',
  },
  {
    bookKey: 'hard_thing_about_hard_things',
    title: 'The Hard Thing About Hard Things',
    authorOrHost: 'Ben Horowitz',
    mediaType: 'book',
    stageTag: 'own_build',
    minRungRequired: 5,
    orderPriority: 16,
    whyThisBookWhyNow: 'For Horizon 2/3 operators once running a real team, revenue payroll, and existential product crises.',
    summaryInMentorWords:
      'There is no easy playbook when revenue drops or key team members leave ("The Struggle"). Communicate honestly, prioritize cash survival, hire executives cleanly, and make hard tradeoffs without hiding.',
    applyThisChapterAction: 'Audit worst-case cash runway and single points of failure in your product ops.',
    quizPrompt: 'What is Ben Horowitz’s distinction between Wartime and Peacetime leadership?',
  },
  {
    bookKey: 'shoe_dog',
    title: 'Shoe Dog',
    authorOrHost: 'Phil Knight',
    mediaType: 'book',
    stageTag: 'own_build',
    minRungRequired: 3,
    orderPriority: 17,
    whyThisBookWhyNow: 'Unfiltered reality of decades-long cash crunches, relentless persistence, and building an iconic global brand from scratch.',
    summaryInMentorWords:
      'Every overnight icon looks chaotic behind the scenes — supplier switches, bank credit squeezes, legal fights — sustained only by refusal to stop moving forward year after year.',
    applyThisChapterAction: 'Document one brutal persistence setback you pushed past cleanly this month.',
    quizPrompt: 'Why does cashflow discipline remain existential even when top-line sales grow fast?',
  },
];

export const WEEKLY_MUNGER_MODELS = [
  {
    modelKey: 'inversion',
    title: 'Inversion ("Invert, Always Invert")',
    quickLesson:
      'Instead of asking "How do I become successful fast?", invert the question: "What 5 habits guarantee I stay broke, confused, and stuck in 12 months?" Then systematically eliminate those exact behaviors.',
    nigeriaBuilderExample:
      'Instead of hunting magic AI tricks, invert: jumping stacks every week, coding locally with zero deployed URLs, falling for guaranteed ROI scams, and wrecking sleep will guarantee stagnation.',
    appliedPrompt: 'Write one decision you face right now and apply Inversion to eliminate the sure-failure behaviors first.',
  },
  {
    modelKey: 'opportunity_cost',
    title: 'Opportunity Cost',
    quickLesson:
      'Every hour spent learning Rust prematurely, debugging random hype side-hustles, or scrolling tutorials is directly stolen from shipping your Horizon 1 MERN/Paystack client asset.',
    nigeriaBuilderExample:
      'Saying YES to a flashy non-software distraction costs 20 hours that could have closed your first ₦150k SME website or remote freelance milestone.',
    appliedPrompt: 'Compare your top 2 competing priorities this week through true Opportunity Cost.',
  },
  {
    modelKey: 'circle_of_competence',
    title: 'Circle of Competence',
    quickLesson:
      'Know honestly where your verified real ability ends today versus where wishful hype begins. Operate decisively inside your circle while intentionally expanding its boundary brick by brick.',
    nigeriaBuilderExample:
      'Selling an honest CRUD + auth + Paystack integration inside your circle closes clients cleanly today; overpromising enterprise custom AI agents you haven’t shipped once leads to failure.',
    appliedPrompt: 'Name one task squarely inside your circle you can monetize now, and one edge skill to expand next.',
  },
  {
    modelKey: 'second_order_thinking',
    title: 'Second-Order Thinking',
    quickLesson:
      'First-order thinkers ask only "What happens today?" Second-order thinkers ask "And then what happens 6–24 months later?"',
    nigeriaBuilderExample:
      'Buying fake engagement or rushing unverified broken client sites might make a quick buck (first-order), then permanently destroys reputation and referrals (second-order).',
    appliedPrompt: 'Trace the 6-month second-order consequences of a decision or Opportunity Gatekeeper choice you are weighing.',
  },
];

export function computeReadingCapStatus(
  secondsRead = 0,
  secondsLearned = 0,
  secondsBuilt = 0,
  capPercent = 25
) {
  const safeCap = Math.max(5, Math.min(50, Number(capPercent || 25)));
  const readingMin = Math.round(Number(secondsRead || 0) / 60);
  // Core active coding/learning excluding reading
  const activePracticeSec = Math.max(0, Number(secondsLearned || 0) - Number(secondsRead || 0) + Number(secondsBuilt || 0));
  const activePracticeMin = Math.round(activePracticeSec / 60);

  // Max reading so reading / (activePractice + reading) <= capPercent/100 -> reading <= activePractice * (cap/(100-cap))
  const calculatedMaxMin = Math.round((activePracticeMin * safeCap) / (100 - safeCap));
  const starterGraceMin = activePracticeMin < 45 ? 15 : 0; // Allow initial 15m onboarding read before strict gating
  const maxAllowedReadingMin = Math.max(starterGraceMin, calculatedMaxMin);

  const remainingReadingMin = Math.max(0, maxAllowedReadingMin - readingMin);
  const currentRatioPct =
    activePracticeMin + readingMin > 0
      ? Math.round((readingMin / (activePracticeMin + readingMin)) * 100)
      : 0;

  return {
    capPercent: safeCap,
    activePracticeMin,
    readingMin,
    maxAllowedReadingMin,
    remainingReadingMin,
    currentRatioPct,
    isOverCap: readingMin > maxAllowedReadingMin,
    isStarterGrace: activePracticeMin < 45,
  };
}

/**
 * Computes exact missing checklist items preventing advancement to next Rung (Section 3.17).
 */
export function computeMissingForNextRung({
  currentRungIndex = 0,
  ladder,
  verifiedBuildsCount = 0,
  completedQuests = [],
  richProjectsCount = 0,
}) {
  const nextIndex = Math.min(10, currentRungIndex + 1);
  const nextRung = ladder?.rungs?.find((r) => r.index === nextIndex) || null;
  if (!nextRung) return { nextRung: null, missingSteps: [] };

  const missingSteps = [];
  if (nextIndex === 1) {
    if (verifiedBuildsCount < 1) {
      missingSteps.push('Verify at least 1 real deployed build via Build Verifier (3.9).');
    }
    const sellingDone = completedQuests.filter((q) =>
      ['selling', 'networking', 'portfolio'].includes(q.category)
    ).length;
    if (sellingDone < 1) {
      missingSteps.push('Complete Portfolio or Early Selling Outreach Quest (3.10).');
    }
    missingSteps.push('Receive & document your first legitimate paid client deliverable / fix.');
  } else if (nextIndex <= 4) {
    if (verifiedBuildsCount < 2) {
      missingSteps.push('Ship >= 2 verified production deployments in your portfolio.');
    }
    missingSteps.push(...(nextRung.exactRequirementsToClear || []));
  } else {
    if (richProjectsCount < 1) {
      missingSteps.push('Architect & execute an owned Horizon 2 product spec (3.8).');
    }
    missingSteps.push(...(nextRung.exactRequirementsToClear || []));
  }

  return { nextRung, missingSteps };
}

export async function getWealthLadderOverview(userId, timezone = DEFAULT_TZ) {
  const [profile, existingLadder, activeDir, verifiedBuildsCount, completedQuests, richProjects, adoptedOpps, rates, receivedMoney] =
    await Promise.all([
      getOrCreateProfile(userId),
      CsWealthLadder.findOne({ userId }),
      CsDirectionPlan.findOne({ userId, status: 'active' }).lean(),
      CsBuildReview.countDocuments({ userId, 'verdict.status': 'verified' }),
      CsQuest.find({ userId, status: 'completed' }).lean(),
      CsRichProject.find({ userId }).lean(),
      CsOpportunity.find({ userId, status: 'adopted' }).lean(),
      getLiveUsdNgnRates({ timezone }).catch(() => null),
      CsMoneyLogEntry.find({ userId, type: 'income', settlementStatus: 'received' }).lean(),
    ]);

  const pathLabel =
    activeDir?.primaryPath?.name ||
    profile?.chosenDirection?.primaryPath ||
    'AI-Enabled Full-Stack & Fintech Engineer';

  let ladder = existingLadder;
  if (!ladder) {
    ladder = await CsWealthLadder.create({
      userId,
      customizedForPath: pathLabel,
      currentRungIndex: profile?.wealthLadder?.currentRungIndex || 0,
      lastFxRateUsed: rates?.parallelRate || rates?.officialRate || null,
      lastFxRateDate: rates?.rateDate || '',
      rungs: buildDefaultLadderRungs(pathLabel, profile, rates),
    });
  } else {
    // Auto-migrate any lingering legacy dollar strings seamlessly on read
    const hasLegacyDollar = (ladder.rungs || []).some((r) => /\$\d/.test(r.title));
    if (hasLegacyDollar) {
      await migrateExistingUsdToNaira({ userId, timezone });
      ladder = await CsWealthLadder.findOne({ userId });
    }
  }

  const gap = computeMissingForNextRung({
    currentRungIndex: ladder.currentRungIndex,
    ladder,
    verifiedBuildsCount,
    completedQuests,
    richProjectsCount: richProjects.length,
  });

  const totalReceivedNaira = receivedMoney.reduce((s, e) => s + (e.nairaValue || 0), 0);

  // Group linked items by rung label for visibility (Section 3.17)
  const linkedAssets = [
    ...richProjects.map((p) => ({ kind: 'project', title: p.title, rung: p.wealthLadderRung, status: p.status })),
    ...completedQuests.map((q) => ({ kind: 'quest', title: q.title, rung: q.wealthLadderRung, status: 'completed' })),
    ...adoptedOpps.map((o) => ({ kind: 'opportunity', title: o.title, rung: o.wealthLadderRung, status: 'adopted' })),
  ];

  return {
    ladder: ladder.toObject(),
    currentRung: ladder.rungs.find((r) => r.index === ladder.currentRungIndex) || ladder.rungs[0],
    nextRung: gap.nextRung,
    missingForNextRung: gap.missingSteps,
    linkedAssets,
    receivedIncomeTotalNaira: totalReceivedNaira,
    receivedIncomeTotalFormatted: formatNaira(totalReceivedNaira),
    fxReference: rates,
  };
}

export async function celebrateRungAchievement(
  userId,
  rungIndex,
  { celebrationProof = '', proofUrl = '', confirmedActuallyReceived = true, settlementStatus = 'received' } = {},
  timezone = DEFAULT_TZ
) {
  const idx = Number(rungIndex);
  if (Number.isNaN(idx) || idx < 0 || idx > 10) {
    throw ApiError.badRequest('rungIndex must be between 0 and 10');
  }
  if (confirmedActuallyReceived === false || settlementStatus === 'invoiced' || settlementStatus === 'promised') {
    throw ApiError.badRequest(
      'Section 2C rule: A Wealth Ladder rung counts ONLY when the money is actually received and cleared, never when invoiced or promised.'
    );
  }
  const cleanProof = String(celebrationProof || '').trim();
  if (!cleanProof || cleanProof.length < 4) {
    throw ApiError.badRequest('Please describe specifically what you received/completed to unlock this rung!');
  }

  let ladder = await CsWealthLadder.findOne({ userId });
  if (!ladder) {
    await getWealthLadderOverview(userId, timezone);
    ladder = await CsWealthLadder.findOne({ userId });
  }
  const targetRung = ladder.rungs.find((r) => r.index === idx);
  if (!targetRung) throw ApiError.notFound('Rung not found');

  targetRung.achieved = true;
  targetRung.achievedAt = new Date();
  targetRung.confirmedActuallyReceived = true;
  targetRung.celebrationProof = cleanProof;
  targetRung.proofUrl = String(proofUrl || '').trim();

  if (idx > ladder.currentRungIndex) {
    ladder.currentRungIndex = idx;
  }

  const celebrationMessage = `EARNED MILESTONE — ${targetRung.title}: Cash received & confirmed ("${cleanProof}"). Every real rung builds compounding ownership toward Horizons 2 and 3.`;

  ladder.milestonesCelebrated.unshift({
    rungIndex: idx,
    title: targetRung.title,
    celebrationMessage,
    proofSummary: cleanProof,
    confirmedActuallyReceived: true,
  });
  await ladder.save();

  const nextRungObj = ladder.rungs.find((r) => r.index === Math.min(10, ladder.currentRungIndex + 1));

  await CsMentorProfile.updateOne(
    { userId },
    {
      $set: {
        'wealthLadder.currentRungIndex': ladder.currentRungIndex,
        'wealthLadder.currentRungLabel': targetRung.title,
        'wealthLadder.nextRungLabel': nextRungObj ? nextRungObj.title : 'Institutional Scale & Beyond',
      },
    }
  );

  const today = toLocalDateString(new Date(), timezone);
  await CsDayLedger.findOneAndUpdate(
    { userId, date: today },
    {
      $setOnInsert: { userId, date: today },
      $addToSet: { wealthRungsReached: targetRung.title },
      $push: {
        proofOfWork: {
          kind: 'link',
          title: `Wealth Ladder Unlocked: ${targetRung.title}`,
          url: targetRung.proofUrl || '',
          status: 'verified',
          notes: cleanProof,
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
      kind: 'level_change',
      date: new Date().toISOString(),
      passed: true,
      score: idx * 10,
      metrics: { rungIndex: idx, rungTitle: targetRung.title },
      dedupeKey: `cs_rung_${idx}_${today}`,
    },
    timezone
  );

  return {
    celebrationMessage,
    ...(await getWealthLadderOverview(userId, timezone)),
  };
}

export async function customizeWealthLadderPath(userId, timezone = DEFAULT_TZ) {
  const [activeDir, profile, rates] = await Promise.all([
    CsDirectionPlan.findOne({ userId, status: 'active' }).lean(),
    getOrCreateProfile(userId),
    getLiveUsdNgnRates({ timezone }).catch(() => null),
  ]);
  const pathName =
    activeDir?.primaryPath?.name ||
    profile?.chosenDirection?.primaryPath ||
    'AI-Enabled Full-Stack & Fintech Engineer';

  let ladder = await CsWealthLadder.findOne({ userId });
  const freshRungs = buildDefaultLadderRungs(pathName, profile, rates);
  if (!ladder) {
    ladder = await CsWealthLadder.create({
      userId,
      customizedForPath: pathName,
      currentRungIndex: profile?.wealthLadder?.currentRungIndex || 0,
      lastFxRateUsed: rates?.parallelRate || rates?.officialRate || null,
      lastFxRateDate: rates?.rateDate || '',
      rungs: freshRungs,
    });
  } else {
    ladder.customizedForPath = pathName;
    if (rates?.available) {
      ladder.lastFxRateUsed = rates.parallelRate || rates.officialRate;
      ladder.lastFxRateDate = rates.rateDate;
    }
    for (const fr of freshRungs) {
      const existing = ladder.rungs.find((r) => r.index === fr.index);
      if (existing) {
        existing.title = fr.title;
        existing.customTargetForPath = fr.customTargetForPath;
        existing.targetNairaMin = fr.targetNairaMin;
        existing.targetCurrencyNote = fr.targetCurrencyNote;
        existing.exactRequirementsToClear = fr.exactRequirementsToClear;
      }
    }
    await ladder.save();
  }
  return getWealthLadderOverview(userId, timezone);
}

export async function getFounderLibraryState(userId, timezone = DEFAULT_TZ) {
  const existing = await CsFounderBook.find({ userId }).lean();
  const existingKeys = new Set(existing.map((b) => b.bookKey));
  const missing = STARTER_FOUNDER_LIBRARY.filter((b) => !existingKeys.has(b.bookKey)).map((b) => ({
    userId,
    ...b,
  }));
  if (missing.length > 0) {
    await CsFounderBook.insertMany(missing);
  }

  const [books, profile, ledgers] = await Promise.all([
    CsFounderBook.find({ userId }).sort({ orderPriority: 1 }).lean(),
    getOrCreateProfile(userId),
    CsDayLedger.find({ userId }).sort({ date: -1 }).limit(14).lean(),
  ]);

  const secRead = ledgers.reduce((s, l) => s + (l.secondsRead || 0), 0);
  const secLearned = ledgers.reduce((s, l) => s + (l.secondsLearned || 0), 0);
  const secBuilt = ledgers.reduce((s, l) => s + (l.secondsBuilt || 0), 0);
  const readingCap = computeReadingCapStatus(
    secRead,
    secLearned,
    secBuilt,
    profile?.readingCapPercent || 25
  );

  return {
    books,
    currentRungIndex: profile?.wealthLadder?.currentRungIndex || 0,
    readingCap,
  };
}

export async function updateReadingCapConfig(userId, capPercent, timezone = DEFAULT_TZ) {
  const safeCap = Math.max(5, Math.min(50, Number(capPercent || 25)));
  await CsMentorProfile.updateOne({ userId }, { $set: { readingCapPercent: safeCap } });
  return getFounderLibraryState(userId, timezone);
}

export async function startBookWithStageGuard(userId, bookId, { bypassRungLock = false } = {}, timezone = DEFAULT_TZ) {
  const [book, state] = await Promise.all([
    CsFounderBook.findOne({ _id: bookId, userId }),
    getFounderLibraryState(userId, timezone),
  ]);
  if (!book) throw ApiError.notFound('Book not found');

  if (!bypassRungLock && book.minRungRequired > state.currentRungIndex) {
    throw ApiError.badRequest(
      `Stage Alignment Guard (3.18): "${book.title}" maps to Rung ${book.minRungRequired}+ (Own & Build), while you are currently at Rung ${state.currentRungIndex}. Focus on Foundation & Earn books until you unlock Rung ${book.minRungRequired}!`
    );
  }

  await CsFounderBook.updateMany(
    { userId, status: 'reading', _id: { $ne: book._id } },
    { $set: { status: 'queued' } }
  );
  book.status = 'reading';
  book.startedAt = book.startedAt || new Date();
  await book.save();

  return getFounderLibraryState(userId, timezone);
}

export async function logBookProgressAndChapter(
  userId,
  bookId,
  { minutesRead = 0, note = '', chapterOrTopic = '', quizAnswer = '', appliedProof = '', markCompleted = false } = {},
  timezone = DEFAULT_TZ
) {
  const [book, state] = await Promise.all([
    CsFounderBook.findOne({ _id: bookId, userId }),
    getFounderLibraryState(userId, timezone),
  ]);
  if (!book) throw ApiError.notFound('Book not found');

  const mins = Math.max(0, Number(minutesRead || 0));
  if (mins > 0 && state.readingCap.isOverCap && !chapterOrTopic.includes('override')) {
    throw ApiError.badRequest(
      `Reading Distraction Cap Reached (${state.readingCap.capPercent}%): You logged ${state.readingCap.readingMin}m reading vs ${state.readingCap.activePracticeMin}m coding/building. Ship more Learn/Build sessions before logging extra reading!`
    );
  }

  if (mins > 0) {
    book.minutesLogged += mins;
    await logStudySessionAndWrapUp(
      userId,
      {
        type: 'reading',
        durationSec: mins * 60,
        status: 'completed',
        topicName: `Book: ${book.title}`,
        whatLearned: note || `Read ${mins}m from ${book.title}`,
        confidence: 4,
      },
      timezone
    );
  }

  if (note && String(note).trim()) {
    book.notes.push({
      chapterOrTopic: String(chapterOrTopic || 'Key Takeaway').trim(),
      note: String(note).trim(),
    });
  }

  if (quizAnswer && String(quizAnswer).trim()) {
    book.quizUserAnswer = String(quizAnswer).trim();
    book.quizMentorFeedback = `Solid grasp of "${book.title}". Remember: reading only counts when turned into concrete action (${book.applyThisChapterAction}).`;
  }

  if (appliedProof && String(appliedProof).trim()) {
    book.appliedCompleted = true;
    book.appliedProof = String(appliedProof).trim();
  }

  if (markCompleted) {
    book.status = 'completed';
    book.completedAt = new Date();
  }

  await book.save();
  return getFounderLibraryState(userId, timezone);
}

export async function getMentalModelsAndJournal(userId, timezone = DEFAULT_TZ) {
  const today = toLocalDateString(new Date(), timezone);
  const weekKey = getIsoWeekKey(today);

  const existing = await CsMentalModelEntry.find({ userId }).lean();
  const existingKeys = new Set(existing.map((m) => m.modelKey));
  const toInsert = WEEKLY_MUNGER_MODELS.filter((m) => !existingKeys.has(m.modelKey)).map((m) => ({
    userId,
    weekKey,
    ...m,
  }));
  if (toInsert.length > 0) {
    await CsMentalModelEntry.insertMany(toInsert);
  }

  const [models, journalEntries] = await Promise.all([
    CsMentalModelEntry.find({ userId }).sort({ status: 1, createdAt: 1 }).lean(),
    CsDecisionJournal.find({ userId }).sort({ createdAt: -1 }).limit(60).lean(),
  ]);

  const scoredReviews = journalEntries.filter((j) => Number(j.retrospectiveJudgmentScore) >= 1);
  const avgCalibration =
    scoredReviews.length > 0
      ? Math.round(
          (scoredReviews.reduce((s, j) => s + Number(j.retrospectiveJudgmentScore), 0) /
            scoredReviews.length) *
            10
        ) / 10
      : null;

  return {
    weeklyHighlightModel: models.find((m) => m.status === 'active') || models[0] || null,
    models,
    decisionJournal: journalEntries,
    calibrationStats: {
      totalDecisions: journalEntries.length,
      reviewedCount: scoredReviews.length,
      averageCalibrationScore: avgCalibration,
    },
  };
}

export async function applyMentalModelToDecision(
  userId,
  modelId,
  { decisionTitle, userDecisionInput, expectedOutcome } = {},
  timezone = DEFAULT_TZ
) {
  const model = await CsMentalModelEntry.findOne({ _id: modelId, userId });
  if (!model) throw ApiError.notFound('Mental model entry not found');
  if (!userDecisionInput || String(userDecisionInput).trim().length < 5) {
    throw ApiError.badRequest('Describe your concrete decision so we can log and calibrate it cleanly.');
  }

  const today = toLocalDateString(new Date(), timezone);
  const journal = await CsDecisionJournal.create({
    userId,
    localDate: today,
    category: 'mental_model',
    decisionTitle: String(decisionTitle || `Applied ${model.title}`).trim(),
    verdict: 'MODEL_APPLIED',
    reasoning: String(userDecisionInput).trim(),
    expectedOutcome: String(expectedOutcome || 'Testable outcome over next 30 days.').trim(),
    mentalModelApplied: model.title,
  });

  await CsDayLedger.findOneAndUpdate(
    { userId, date: today },
    {
      $setOnInsert: { userId, date: today },
      $addToSet: { decisionJournalIds: String(journal._id) },
    },
    { upsert: true }
  );

  model.userDecisionInput = String(userDecisionInput).trim();
  model.mentorFeedback = `Logged "${model.title}" cleanly against your real decision. Revisit in 30 days to score whether your prediction held up!`;
  model.linkedJournalId = journal._id;
  model.status = 'applied';
  model.appliedAt = new Date();
  await model.save();

  return getMentalModelsAndJournal(userId, timezone);
}

export async function reviewDecisionRetrospective(
  userId,
  journalId,
  { retrospectiveNote, retrospectiveJudgmentScore } = {},
  timezone = DEFAULT_TZ
) {
  const doc = await CsDecisionJournal.findOne({ _id: journalId, userId });
  if (!doc) throw ApiError.notFound('Decision journal entry not found');

  doc.retrospectiveNote = String(retrospectiveNote || '').trim();
  doc.retrospectiveJudgmentScore = Math.min(5, Math.max(1, Number(retrospectiveJudgmentScore || 3)));
  await doc.save();

  return getMentalModelsAndJournal(userId, timezone);
}
