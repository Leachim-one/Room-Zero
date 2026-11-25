/**
 * Deterministic 6-dimension Career & Side-Hustle Evaluation Rubric (Phase A3 / M8 & M12).
 *
 * Rules:
 * - Deterministic code calculates weighted scores (0-100), certainty tiers, and verdicts ('Learn now' | 'Park' | 'Do not do').
 * - Market observations are explicitly labeled as general knowledge & dated (never presented as guaranteed income).
 * - User-supplied AI chat side-hustle lists are marked "User-supplied list from a previous AI chat, unverified".
 */

export const RUBRIC_DIMENSIONS = Object.freeze([
  {
    key: 'skillCompounding',
    label: 'Compounds CS / MERN / Cloud Skill',
    weight: 0.25,
    description: 'Builds durable debugging, code, architecture, or cloud reliability ability.',
  },
  {
    key: 'aiResilience',
    label: '5-Year AI Resilience',
    weight: 0.2,
    description: 'Avoids easy one-click commoditization by consumer LLM wrappers.',
  },
  {
    key: 'demandBeninNigeriaRemote',
    label: 'Local (Benin/Nigeria) & Remote Demand',
    weight: 0.15,
    description: 'Realistic paying buyer demand locally and remotely without false promises.',
  },
  {
    key: 'timeToFirstEthicalIncome',
    label: 'Realistic Time to Ethical Income',
    weight: 0.15,
    description: 'Can reach honest client or junior work without hype or burnout.',
  },
  {
    key: 'scamAndLowQualityRisk',
    label: 'Safety & Quality Score (100 = Low Risk)',
    weight: 0.15,
    description: 'Free from churn-and-burn spam, ToS violations, copyright traps, or get-rich-quick hype.',
  },
  {
    key: 'scheduleAndStartupFit',
    label: 'Zero-Budget & Schedule Fit',
    weight: 0.1,
    description: 'Requires $0 paid ad spend or risky capital and fits study + internship + >=7h sleep.',
  },
]);

export const VERDICT_VALUES = Object.freeze(['Learn now', 'Park', 'Do not do']);
export const CERTAINTY_VALUES = Object.freeze(['High', 'Medium', 'Low', 'Unknown']);

export const UNVERIFIED_M8_TAG = 'User-supplied list from a previous AI chat, unverified';

export const CORE_FOCUS_LANES = Object.freeze([
  {
    id: 'core_fullstack_mern',
    title: 'Core JavaScript + MERN Full-Stack Engineering',
    verdict: 'Learn now',
    certainty: 'High',
    minStageOrder: 1,
    horizon: 'Now -> Months 1-6',
    why: 'Direct continuation of your BSc in CS and active Room Zero stages; builds real debugging, data modeling, API security, and deployment mastery that AI augments rather than replaces.',
    scores: {
      skillCompounding: 96,
      aiResilience: 84,
      demandBeninNigeriaRemote: 88,
      timeToFirstEthicalIncome: 68,
      scamAndLowQualityRisk: 96,
      scheduleAndStartupFit: 94,
    },
    sourceNote: 'Curriculum core & general market consensus (verified Nov 2026; not an income guarantee).',
  },
  {
    id: 'local_sme_web_builds',
    title: 'Focused Local SME Website Fixes & Clean Builds (Benin / Nigeria)',
    verdict: 'Learn now',
    certainty: 'Medium',
    minStageOrder: 4,
    horizon: 'After Stage 4-8 (HTML/CSS/JS + Git)',
    why: 'Uses actual engineering you are already learning (responsive fixes, HTTPS/SEO metadata, clear WhatsApp CTA, clean React/HTML pages) to earn honest early income without touching spammy hustle hype.',
    scores: {
      skillCompounding: 82,
      aiResilience: 74,
      demandBeninNigeriaRemote: 84,
      timeToFirstEthicalIncome: 82,
      scamAndLowQualityRisk: 88,
      scheduleAndStartupFit: 86,
    },
    sourceNote: 'General market assessment as of Nov 2026; local closing rates depend on execution & trust.',
  },
  {
    id: 'cloud_devops_foundations',
    title: 'Cloud, Linux & Applied AI Reliability (AWS / Docker / CI)',
    verdict: 'Park',
    certainty: 'Medium',
    minStageOrder: 9,
    horizon: 'Next Months (Post Stage 8-12)',
    why: 'High 5-year compounding multiplier on top of MERN + BSc CS, especially once Node APIs and Git deployment fundamentals are second nature.',
    scores: {
      skillCompounding: 92,
      aiResilience: 90,
      demandBeninNigeriaRemote: 85,
      timeToFirstEthicalIncome: 52,
      scamAndLowQualityRisk: 96,
      scheduleAndStartupFit: 78,
    },
    sourceNote: 'General engineering career data as of Nov 2026; cloud roles typically expect production habits.',
  },
]);

/**
 * Exact 11 side hustles listed by the user in M8 (from an earlier AI chat, unverified).
 * Evaluated deterministically against the 6-dimension rubric.
 */
export const M8_USER_SUPPLIED_HUSTLES = Object.freeze([
  {
    id: 'm8_ai_meta_ads_studio',
    title: 'AI meta ads studio',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Do not do',
    reason:
      'Running paid Meta ads needs media-buying accountability, ad budgets you should not risk, and marketing creative skills that do not transfer into MERN/Cloud engineering. High agency churn and crowded "AI ad creative" pitch fatigue.',
    devCareerImpact: 'Near zero transferable software engineering or backend/cloud growth.',
    scores: {
      skillCompounding: 16,
      aiResilience: 34,
      demandBeninNigeriaRemote: 52,
      timeToFirstEthicalIncome: 44,
      scamAndLowQualityRisk: 42,
      scheduleAndStartupFit: 48,
    },
  },
  {
    id: 'm8_ai_design_studio',
    title: 'AI design studio',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Do not do',
    reason:
      'Prompted AI graphic packs are hyper-commoditized and undercut on marketplaces. UI/UX engineering in CSS/Tailwind is worth practicing inside real web apps, not as standalone AI image generation gigs.',
    devCareerImpact: 'Minimal engineering skill; competes directly with automated design generators.',
    scores: {
      skillCompounding: 22,
      aiResilience: 26,
      demandBeninNigeriaRemote: 46,
      timeToFirstEthicalIncome: 46,
      scamAndLowQualityRisk: 58,
      scheduleAndStartupFit: 68,
    },
  },
  {
    id: 'm8_finding_clients_ai_services',
    title: 'finding clients for AI services',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Low',
    forcedVerdict: 'Do not do',
    reason:
      'Pure lead-brokering/appointment-setting before you actually master building technical workflows leads to awkward cold pitching and fragile income. Learn to ship verifiable web fixes or simple automations first.',
    devCareerImpact: 'Sales-only unless you are the engineer delivering real software systems.',
    scores: {
      skillCompounding: 24,
      aiResilience: 42,
      demandBeninNigeriaRemote: 50,
      timeToFirstEthicalIncome: 42,
      scamAndLowQualityRisk: 38,
      scheduleAndStartupFit: 55,
    },
  },
  {
    id: 'm8_newsletter_operator',
    title: 'newsletter operator',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Low',
    forcedVerdict: 'Park',
    reason:
      'Can build audience & communication discipline over 6–12 months, especially around technical/dev notes, but slow to monetize honestly and steals focused coding hours if treated as a shortcut hustle.',
    devCareerImpact: 'Secondary communication upside; should not displace active coding blocks.',
    scores: {
      skillCompounding: 38,
      aiResilience: 56,
      demandBeninNigeriaRemote: 54,
      timeToFirstEthicalIncome: 35,
      scamAndLowQualityRisk: 76,
      scheduleAndStartupFit: 64,
    },
  },
  {
    id: 'm8_ai_content_creator',
    title: 'AI content creator',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Do not do',
    reason:
      'AI-generated social feeds are saturated, algorithm-dependent, and increasingly penalized as low-effort slop. Documenting YOUR real learning/projects honestly beats running a faceless AI content mill.',
    devCareerImpact: 'Zero technical depth; builds algorithm anxiety instead of engineering confidence.',
    scores: {
      skillCompounding: 14,
      aiResilience: 20,
      demandBeninNigeriaRemote: 38,
      timeToFirstEthicalIncome: 30,
      scamAndLowQualityRisk: 45,
      scheduleAndStartupFit: 60,
    },
  },
  {
    id: 'm8_ai_seo_platform_ranking',
    title: 'AI SEO and platform ranking',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Park',
    reason:
      'Bulk AI blog spam fails Google helpful-content updates, so "AI SEO hacks" is a Do Not Do. However, TECHNICAL SEO (metadata, sitemaps, mobile viewport, performance, HTTPS) aligns cleanly with building/auditing SME websites after Stage 4.',
    devCareerImpact: 'Technical web hygiene transfers directly to front-end & SME web consulting; content-mill SEO does not.',
    scores: {
      skillCompounding: 54,
      aiResilience: 52,
      demandBeninNigeriaRemote: 66,
      timeToFirstEthicalIncome: 62,
      scamAndLowQualityRisk: 58,
      scheduleAndStartupFit: 72,
    },
  },
  {
    id: 'm8_ai_ghostwriting',
    title: 'AI ghostwriting',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Do not do',
    reason:
      'Low barrier means fierce global price competition and declining client trust in raw AI prose. Your bilingual EN/FR + CS background is far better spent building software or real technical solutions.',
    devCareerImpact: 'Does not build coding, systems, or portfolio evidence for developer roles.',
    scores: {
      skillCompounding: 18,
      aiResilience: 24,
      demandBeninNigeriaRemote: 44,
      timeToFirstEthicalIncome: 45,
      scamAndLowQualityRisk: 54,
      scheduleAndStartupFit: 66,
    },
  },
  {
    id: 'm8_growth_operator',
    title: 'growth operator',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Unknown',
    forcedVerdict: 'Park',
    reason:
      '"Growth operator" is mostly an unverified internet marketing buzzword packaging funnel building + email + ads for creators. Without proven sales/funnel track record, certainty on reliable local/remote pay is Unknown.',
    devCareerImpact: 'Mostly marketing/sales ops unless framed specifically around product analytics engineering later.',
    scores: {
      skillCompounding: 28,
      aiResilience: 48,
      demandBeninNigeriaRemote: 42,
      timeToFirstEthicalIncome: 34,
      scamAndLowQualityRisk: 40,
      scheduleAndStartupFit: 52,
    },
  },
  {
    id: 'm8_instagram_content_agency',
    title: 'Instagram content agency',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Medium',
    forcedVerdict: 'Do not do',
    reason:
      'High client-management overhead (reels editing, daily posting, revisions for modest retainers) that burns out students and leaves zero GitHub commits or CS skill growth.',
    devCareerImpact: 'Negative schedule impact on coding time; zero software engineering compounding.',
    scores: {
      skillCompounding: 12,
      aiResilience: 30,
      demandBeninNigeriaRemote: 50,
      timeToFirstEthicalIncome: 46,
      scamAndLowQualityRisk: 56,
      scheduleAndStartupFit: 36,
    },
  },
  {
    id: 'm8_clipping_as_a_service',
    title: 'clipping as a service',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'High',
    forcedVerdict: 'Do not do',
    reason:
      'One of the lowest-barrier, lowest-moat gigs online; pay-per-view deals frequently underpay or clash with platform monetization rules, and video clipping does not advance your BSc CS or full-stack career.',
    devCareerImpact: 'Zero developer growth; severe opportunity cost against Stage 1–12 coding progress.',
    scores: {
      skillCompounding: 8,
      aiResilience: 18,
      demandBeninNigeriaRemote: 36,
      timeToFirstEthicalIncome: 38,
      scamAndLowQualityRisk: 34,
      scheduleAndStartupFit: 54,
    },
  },
  {
    id: 'm8_human_voice_studio',
    title: 'human voice studio',
    sourceTag: UNVERIFIED_M8_TAG,
    certainty: 'Low',
    forcedVerdict: 'Park',
    reason:
      'Authentic bilingual English/French voiceover has real niche value over robotic TTS, so ethical voice work is respectable—but it competes with fast-improving neural voices and does not grow your engineering skillset. Keep strictly secondary or skip.',
    devCareerImpact: 'Zero coding skill growth; treats audio talent as standalone side gig.',
    scores: {
      skillCompounding: 14,
      aiResilience: 38,
      demandBeninNigeriaRemote: 45,
      timeToFirstEthicalIncome: 42,
      scamAndLowQualityRisk: 78,
      scheduleAndStartupFit: 68,
    },
  },
]);

export const HONEST_FIVE_YEAR_SCENARIOS = Object.freeze({
  asOfDate: '2026-11',
  knowledgeLabel: 'General engineering labor-market synthesis (dated Nov 2026; uncertain macro factors clearly noted)',
  summary:
    'In 5 years (around 2031), memorizing raw boilerplate syntax alone will be weak leverage because coding models already generate snippets quickly. Engineers who combine solid fundamentals (debugging, data flow, security, deployment, SQL/NoSQL, APIs) with business-problem clarity and AI tool verification stay durable.',
  scenarios: [
    {
      name: 'Optimistic / Compounding Execution (Most Control)',
      horizon: 'Years 1–5',
      outlook:
        'You pair your BSc in CS with completed by-hand MERN + Cloud projects, real tests/CI, early local/freelance web fixes in Benin/Nigeria, and strong remote collaboration -> strong competitiveness for mid-level Full-Stack, Cloud, or Applied AI Product Engineering roles.',
    },
    {
      name: 'Middle Baseline (Realistic Reality)',
      horizon: 'Years 1–5',
      outlook:
        'Entry-level hiring stays selective globally and locally; AI tools make teams smaller per project, so portfolios without automated tests, security hygiene, or real users get filtered out. Consistent small shipped apps + bilingual EN/FR edge become the key differentiator.',
    },
    {
      name: 'Downside / Distraction Risk (What Breaks Plans)',
      horizon: 'Years 1–5',
      outlook:
        'Chasing disconnected AI hype hustles (clipping, prompt-pack agencies) or blindly copy-pasting LLM code without understanding state, bugs, or databases leaves weak fundamentals if tech expectations shift faster.',
    },
  ],
  whatRemainsUncertain: [
    'Exact junior hiring volumes in Nigeria/West Africa vs remote EU/US teams 3–5 years from now depend on interest rates, remote visa/tax trends, and AI tooling maturity.',
    'Which specific frontend framework dominates by 2030 is uncertain, whereas HTTP, SQL/NoSQL, state correctness, testing, Linux, Git, and debugging remain transferable.',
  ],
});
