/**
 * P3 Ventures Extensions:
 * - 14-chapter AI Meta Ads Playbook structure (Ch 1-3 from source summary; Ch 4-14 marked "Not in the source PDF")
 * - Three-track time split (60% warm/local, 30% foreign direct, 10% marketplaces/coder)
 * - Researched Nigeria & Benin Perfume E-commerce reference with explicit verification caveats
 */

export const META_ADS_THREE_TRACKS = Object.freeze([
  {
    key: 'warm_local',
    label: 'Warm & Local Nigerian Brands',
    sharePct: 60,
    detail: 'Warm network introductions + local boutiques, food, clinics, property, and solar brands via Instagram/WhatsApp.',
  },
  {
    key: 'foreign_direct',
    label: 'Foreign Direct Brands',
    sharePct: 30,
    detail: 'Direct outreach to active Meta Ad Library e-commerce brands via Instagram DM & email.',
  },
  {
    key: 'marketplaces_coder',
    label: 'Marketplaces & Coder Edge',
    sharePct: 10,
    detail: 'Fiverr gig, Upwork profile, plus technical Meta Pixel / tracking health checks using your full-stack skills.',
  },
]);

export const SEED_META_ADS_CHAPTERS = Object.freeze([
  {
    chapterNumber: 1,
    title: 'Strategy, Honest Framing & Three-Track Split',
    sourceStatus: 'imported_from_source',
    content:
      'Strategy: sell scroll-stopping Meta video & static ads built from research and the client’s real product/reviews, plus optional tracking checks. AI is the production tool, not the whole offer.\n\nHonest Target: 1–3 paying jobs by 31 Dec 2026 with first deposit around 18 Dec — a target, not a promise. Planning assumption (~300 messages -> 15–30 replies -> 5–8 previews/quotes -> 1–3 clients) is an assumption, not data.\n\nThree-track time split: ~60% Warm & Local, ~30% Foreign Direct, ~10% Marketplaces & Coder services. Budget: 12–14h/wk.',
  },
  {
    chapterNumber: 2,
    title: 'The Ten Non-Negotiable Rules & Client Loop',
    sourceStatus: 'imported_from_source',
    content:
      'The Loop: find lead -> message manually -> reply -> watermarked preview -> quote -> 50% deposit in writing -> deliver -> collect remaining balance -> release clean files -> ask for testimonial -> offer pack or monthly retainer.\n\nTen Rules: (1) One niche, one offer, one template until first sale; (2) Real product, real reviews, true claims; (3) Free work limited to a 10s concept + at most 1 discounted pilot for testimonial; (4) No clean files before balance paid; (5) 50% upfront in writing; (6) Never pay for client ads or share your card; (7) Never automate outreach blasts or quality checks; (8) If numbers are low, change message or niche before raw effort; (9) Log numbers daily; (10) Never fake location/identity and never pay for work.',
  },
  {
    chapterNumber: 3,
    title: 'Dated Execution Timeline & Friday Checkpoints (28 Nov – 31 Dec 2026)',
    sourceStatus: 'imported_from_source',
    content:
      'Week 1 (28 Nov–4 Dec): Set up payment sign-ups (checklist only — never store BVN/NIN/cards here), learn Meta Blueprint basics, make 3 samples, build 40+ leads.\nWeek 2 (5–11 Dec): Publish portfolio, send 90+ manual DMs/emails, start Day-3 follow-ups.\nWeek 3 (12–18 Dec): Day-7 follow-ups, watermarked previews, quotes, first 50% deposits.\nWeek 4 (19–25 Dec): Deliver early, collect balances, gather testimonials, rest Dec 24–25.\nWeek 5 (26–31 Dec): Compare Grey/Raenest/Cleva final NGN payout, withdraw, audit real numbers, plan January.',
  },
  { chapterNumber: 4, title: 'Decide What You Sell', sourceStatus: 'not_in_source_pdf', content: '' },
  {
    chapterNumber: 5,
    title: 'Set Up Your Base (Payment Sign-Ups Checklist — No BVN/NIN Stored)',
    sourceStatus: 'not_in_source_pdf',
    content: '',
  },
  { chapterNumber: 6, title: 'Learn Just Enough', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 7, title: 'The Craft of a Meta Ad', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 8, title: 'Compliance and Ethics', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 9, title: 'Offers, Pricing, Contracts & Invoices', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 10, title: 'Find Clients, Pitch & Negotiate', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 11, title: 'Deliver, Collect & Grow', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 12, title: 'Your Coding Edge (Pixel, Tracking & Landing Pages)', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 13, title: '18-Month Roadmap', sourceStatus: 'not_in_source_pdf', content: '' },
  { chapterNumber: 14, title: 'Appendices: Templates & Troubleshooting', sourceStatus: 'not_in_source_pdf', content: '' },
]);

export const PERFUME_ECOMMERCE_RESEARCH = Object.freeze({
  lastReviewed: '2026-12-01',
  honestyBanner:
    'Estimates and regulatory notes below are for planning only. Always verify current rules, duties, and fees directly with official authorities and suppliers before spending capital.',
  sections: [
    {
      title: 'Market & Niche (Nigeria & Benin)',
      summary:
        'Strong everyday demand in Lagos, Abuja, Port Harcourt, and Cotonou for heat-resistant oils, attars, and Middle Eastern EDPs (Lattafa, Armaf, Afnan, Rasasi) because designer bottles exceed NGN 100,000+ / XOF 45,000+.',
      sources: [
        'Statista Beauty & Personal Care — Nigeria Fragrance Market Overview (verify latest annual report)',
        'Local Nigerian & Benin WhatsApp/Instagram fragrance retail benchmarks (verify live pricing with 10 sellers in Phase 1)',
      ],
    },
    {
      title: 'Sourcing & Authenticity (Counterfeit Risk)',
      summary:
        'Counterfeit designer & clone bottles are widespread in open markets. Source only from traceable wholesale distributors, inspect cellophane seams/crimping/batch codes (e.g. CheckFresh), and test skin longevity in tropical heat before listing any SKU.',
      sources: ['Manufacturer batch verification tools (CheckFresh / brand official distributors)'],
    },
    {
      title: 'Pricing & Margins (NGN & XOF Estimates — Unverified)',
      summary:
        'Planning tiers: Budget NGN 3,500–8,000 (~XOF 1,500–3,500), Mid NGN 8,000–20,000 (~XOF 3,500–9,000), Premium NGN 20,000–35,000 (~XOF 9,000–16,000). Target gross margin ~25–40% after wholesale cost, packaging, and dispatch buffer — verify live NGN/XOF exchange rate and supplier invoices first.',
      sources: ['Planning estimate only — confirm actual landed cost in Phase 2'],
    },
    {
      title: 'Regulation, NAFDAC, Customs & Benin Rules (Verify With Authority)',
      summary:
        'Nigeria: Commercial import/sale of packaged cosmetics and fragrances falls under NAFDAC (National Agency for Food and Drug Administration and Control) product registration/listing rules and Nigeria Customs Service import duties + VAT. Business registration is via CAC. Benin: Commercial registration is via APIEx / GUFE (Registre du Commerce) with DGD Benin customs tariffs. ALWAYS verify current thresholds for micro/small resellers directly with NAFDAC, CAC, FIRS, or a qualified local adviser.',
      sources: [
        'NAFDAC Cosmetics & Fragrances Guidelines (nafdac.gov.ng) — verify with the authority',
        'Nigeria Customs Service Tariff Schedule (customs.gov.ng) — verify with the authority',
        'CAC Business Registration Portal (cac.gov.ng) — verify with the authority',
        'Benin APIEx / MonEntreprise (monentreprise.bj) — verify with the authority',
      ],
    },
    {
      title: 'Small-Batch Pre-Order Validation Step',
      summary:
        'Before holding bulk stock, collect 5–10 paid or deposit-backed pre-orders via WhatsApp Business / Instagram + your custom Scent Guide storefront quiz, deliver reliably, and scale only proven SKUs.',
      sources: ['Lean e-commerce validation playbook'],
    },
  ],
});
