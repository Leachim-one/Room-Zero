/**
 * Site-type classification and per-type audit relevance profiles.
 * Prevents irrelevant recommendations (e.g., flagging WhatsApp CTAs on universities or governments)
 * and tailors WHY each observed defect matters for that specific organization type.
 */

export const SITE_TYPES = Object.freeze([
  'university/school',
  'clinic/hospital',
  'restaurant/hotel',
  'retail/e-commerce',
  'logistics',
  'real estate',
  'NGO/government',
  'church',
  'SME services',
  'startup/SaaS',
  'media',
  'other',
]);

/**
 * Relevance weights per audit dimension:
 * - 'high': critical conversion/trust/UX requirement for this site type
 * - 'medium': valuable quality improvement
 * - 'low': minor bonus check (never promoted as top finding)
 * - 'skip': irrelevant for this site type (filtered out completely)
 */
export const SITE_TYPE_PROFILES = Object.freeze({
  'university/school': {
    label: 'University / Academic Institution',
    checks: {
      whatsappCta: 'skip',
      onlineBooking: 'low',
      checkoutPayments: 'low',
      feeClarity: 'high',
      portalsAndPorts: 'high',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'high',
      newsMixing: 'high',
      unsourcedClaims: 'high',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'medium',
      accessibility: 'medium',
      frenchLanguageBenin: 'medium',
      mobilePerformance: 'medium',
      contactClarity: 'high',
    },
    rationale: {
      freeHostedFlows: 'Official admissions, postgraduate application, and payment flows hosted on free hobby domains (e.g. vercel.app) look unofficial to prospective students/parents and raise phishing suspicion.',
      portalsAndPorts: 'Student portals and library OPAC endpoints exposed on raw non-standard ports (83, 8383, 8443) fail behind institutional/mobile firewalls and appear unpolished.',
      feeClarity: 'Prospective families compare total annual tuition and acceptance fees; splitting fees across isolated level pages creates confusion and increases admissions support calls.',
      freshnessStaleNav: 'Leaving past-year events or conferences pinned in top navigation signals outdated governance to prospective applicants and accreditors.',
      newsMixing: 'Mixing staff recruitment/job adverts inside public university news weakens editorial clarity for students vs job seekers.',
      unsourcedClaims: 'Unverified ranking or graduate employment statistics without survey years or sources undermine institutional credibility.',
    },
  },
  'clinic/hospital': {
    label: 'Clinic / Hospital / Healthcare',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'high',
      checkoutPayments: 'low',
      feeClarity: 'medium',
      portalsAndPorts: 'medium',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'high',
      newsMixing: 'low',
      unsourcedClaims: 'high',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'high',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      whatsappCta: 'Patients checking symptoms or visiting hours on mobile need instant WhatsApp triage/appointment desk access.',
      onlineBooking: 'Appointment booking reduces front-desk friction for consultations and lab tests.',
      securityHeaders: 'Healthcare sites must enforce HTTPS and security headers to protect patient inquiry forms.',
    },
  },
  'restaurant/hotel': {
    label: 'Restaurant / Hospitality / Hotel',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'high',
      checkoutPayments: 'medium',
      feeClarity: 'high',
      portalsAndPorts: 'low',
      freeHostedFlows: 'medium',
      freshnessStaleNav: 'medium',
      newsMixing: 'low',
      unsourcedClaims: 'low',
      securityHeaders: 'medium',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      whatsappCta: 'Guests in Nigeria and Benin routinely message hotels and restaurants on WhatsApp to confirm room rates or reserve tables.',
      onlineBooking: 'Direct booking or reservation inquiry avoids OTA commissions and lost evening bookings.',
    },
  },
  'retail/e-commerce': {
    label: 'Retail / E-Commerce Store',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'low',
      checkoutPayments: 'high',
      feeClarity: 'high',
      portalsAndPorts: 'medium',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'medium',
      newsMixing: 'low',
      unsourcedClaims: 'medium',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      checkoutPayments: 'Shoppers abandon carts unless trusted local checkout (Paystack, Flutterwave, FedaPay, Mobile Money) works cleanly on mobile.',
      whatsappCta: 'Direct WhatsApp product inquiry recovers buyers who want delivery confirmation before paying.',
    },
  },
  logistics: {
    label: 'Logistics / Courier / Fleet',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'high',
      checkoutPayments: 'medium',
      feeClarity: 'high',
      portalsAndPorts: 'medium',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'medium',
      newsMixing: 'low',
      unsourcedClaims: 'medium',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'medium',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      onlineBooking: 'Shippers look immediately for quote request, pickup scheduling, or waybill tracking forms.',
    },
  },
  'real estate': {
    label: 'Real Estate / Property',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'high',
      checkoutPayments: 'low',
      feeClarity: 'medium',
      portalsAndPorts: 'low',
      freeHostedFlows: 'medium',
      freshnessStaleNav: 'high',
      newsMixing: 'low',
      unsourcedClaims: 'medium',
      securityHeaders: 'medium',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      whatsappCta: 'Property buyers expect one-tap WhatsApp contact to arrange physical inspections.',
      freshnessStaleNav: 'Stale listings and outdated availability destroy buyer trust.',
    },
  },
  'NGO/government': {
    label: 'NGO / Public Agency',
    checks: {
      whatsappCta: 'skip',
      onlineBooking: 'skip',
      checkoutPayments: 'low',
      feeClarity: 'low',
      portalsAndPorts: 'high',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'high',
      newsMixing: 'medium',
      unsourcedClaims: 'high',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'medium',
      accessibility: 'high',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'medium',
      contactClarity: 'high',
    },
    rationale: {
      accessibility: 'Public-interest bodies should prioritize clear document hierarchy, language accessibility, and verifiable program reporting.',
      freeHostedFlows: 'Grant, civic, or registration forms hosted on free hobby subdomains erode institutional trust.',
    },
  },
  church: {
    label: 'Church / Faith Community',
    checks: {
      whatsappCta: 'low',
      onlineBooking: 'skip',
      checkoutPayments: 'low',
      feeClarity: 'skip',
      portalsAndPorts: 'low',
      freeHostedFlows: 'low',
      freshnessStaleNav: 'high',
      newsMixing: 'low',
      unsourcedClaims: 'low',
      securityHeaders: 'medium',
      brokenLinks: 'medium',
      seoStructuredData: 'medium',
      accessibility: 'medium',
      frenchLanguageBenin: 'medium',
      mobilePerformance: 'medium',
      contactClarity: 'high',
    },
    rationale: {
      contactClarity: 'Newcomers need accurate service times, campus directions, and an up-to-date events calendar.',
    },
  },
  'SME services': {
    label: 'Local Business / Professional Services',
    checks: {
      whatsappCta: 'high',
      onlineBooking: 'medium',
      checkoutPayments: 'low',
      feeClarity: 'high',
      portalsAndPorts: 'low',
      freeHostedFlows: 'medium',
      freshnessStaleNav: 'medium',
      newsMixing: 'low',
      unsourcedClaims: 'medium',
      securityHeaders: 'medium',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'high',
    },
    rationale: {
      whatsappCta: 'SME prospects on mobile convert fastest via clear service summaries paired with direct WhatsApp quote links.',
    },
  },
  'startup/SaaS': {
    label: 'Startup / SaaS Product',
    checks: {
      whatsappCta: 'low',
      onlineBooking: 'medium',
      checkoutPayments: 'high',
      feeClarity: 'high',
      portalsAndPorts: 'medium',
      freeHostedFlows: 'high',
      freshnessStaleNav: 'high',
      newsMixing: 'low',
      unsourcedClaims: 'high',
      securityHeaders: 'high',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'low',
      mobilePerformance: 'high',
      contactClarity: 'medium',
    },
    rationale: {
      feeClarity: 'Clear transparent pricing tiers and working onboarding/auth flows are core SaaS conversion drivers.',
    },
  },
  media: {
    label: 'Media / Publication',
    checks: {
      whatsappCta: 'skip',
      onlineBooking: 'skip',
      checkoutPayments: 'low',
      feeClarity: 'low',
      portalsAndPorts: 'low',
      freeHostedFlows: 'medium',
      freshnessStaleNav: 'high',
      newsMixing: 'high',
      unsourcedClaims: 'high',
      securityHeaders: 'medium',
      brokenLinks: 'high',
      seoStructuredData: 'high',
      accessibility: 'medium',
      frenchLanguageBenin: 'high',
      mobilePerformance: 'high',
      contactClarity: 'medium',
    },
    rationale: {
      freshnessStaleNav: 'Publications depend on dated headlines, fast mobile page loads, and clear editorial vs sponsored/classified separation.',
    },
  },
  other: {
    label: 'Organization / Website',
    checks: {
      whatsappCta: 'low',
      onlineBooking: 'low',
      checkoutPayments: 'low',
      feeClarity: 'medium',
      portalsAndPorts: 'medium',
      freeHostedFlows: 'medium',
      freshnessStaleNav: 'medium',
      newsMixing: 'medium',
      unsourcedClaims: 'medium',
      securityHeaders: 'medium',
      brokenLinks: 'high',
      seoStructuredData: 'medium',
      accessibility: 'medium',
      frenchLanguageBenin: 'medium',
      mobilePerformance: 'medium',
      contactClarity: 'high',
    },
    rationale: {},
  },
});

export function getRelevanceProfile(siteType = 'other') {
  return SITE_TYPE_PROFILES[siteType] || SITE_TYPE_PROFILES.other;
}

/**
 * Deterministic multi-signal classifier using URL host, JSON-LD types, and extracted text/nav terms.
 */
export function classifySiteType(evidence = {}) {
  const host = (() => {
    try {
      return new URL(evidence?.basics?.finalUrl || evidence?.basics?.inputUrl || 'https://example.com').hostname.toLowerCase();
    } catch {
      return '';
    }
  })();

  const jsonLd = (evidence?.seoAndStructuredData?.jsonLdTypes || []).join(' ').toLowerCase();
  const titleAndDesc = [
    evidence?.basics?.title || '',
    evidence?.basics?.metaDescription || '',
    ...(evidence?.basics?.pagesCrawled || []).map((p) => `${p.title || ''} ${(p.h1Texts || []).join(' ')}`),
  ]
    .join(' ')
    .toLowerCase();
  const navAndSample = (evidence?._classificationText || '').toLowerCase();
  const combined = `${host} ${jsonLd} ${titleAndDesc} ${navAndSample}`;

  const rules = [
    {
      type: 'university/school',
      score: () => {
        let s = 0;
        if (/\.edu(\.[a-z]{2})?$/i.test(host) || /\.ac\.[a-z]{2}$/i.test(host)) s += 8;
        if (/educationalorganization|collegeoruniversity|school/.test(jsonLd)) s += 6;
        if (/\b(university|universit[eé]|polytechnic|college|faculty|postgraduate|undergraduate|admissions|matric|vice[\s-]?chancellor|rectorate|campus|tuition|convocation|academic)\b/i.test(combined)) s += 4;
        if (/\b(school fees|bursary|senate|library|opac|student portal)\b/i.test(combined)) s += 3;
        return s;
      },
    },
    {
      type: 'clinic/hospital',
      score: () => {
        let s = 0;
        if (/medical|hospital|clinic|physician|dentist|pharmacy/.test(jsonLd)) s += 6;
        if (/\b(clinic|clinique|hospital|h[ôo]pital|medical center|healthcare|diagnostics|pharmacy|pharmacie|doctor|patient|triage|laboratory|radiology|maternity)\b/i.test(combined)) s += 4;
        return s;
      },
    },
    {
      type: 'restaurant/hotel',
      score: () => {
        let s = 0;
        if (/restaurant|hotel|lodging|foodestablishment/.test(jsonLd)) s += 6;
        if (/\b(hotel|h[ôo]tel|resort|suites|lodge|restaurant|bistro|reservation|chambre|check-in|dining|kitchen|catering|bakery|pastry|food menu|dinner menu)\b/i.test(combined)) s += 4;
        return s;
      },
    },
    {
      type: 'retail/e-commerce',
      score: () => {
        let s = 0;
        if (/store|product|offer/.test(jsonLd)) s += 5;
        if (/\b(add to cart|shopping cart|panier|checkout|shop now|boutique|storefront|price tag|in stock|wishlist|catalog|collection)\b/i.test(combined)) s += 4;
        if ((evidence?.conversionAndContact?.paymentProviders || []).length > 0 && /\b(shop|store|buy|product|cart)\b/i.test(combined)) s += 3;
        return s;
      },
    },
    {
      type: 'logistics',
      score: () =>
        /\b(logistics|logistique|courier|freight|cargo|shipping|haulage|dispatch|waybill|tracking|delivery fleet|customs clearing)\b/i.test(combined) ? 5 : 0,
    },
    {
      type: 'real estate',
      score: () =>
        /\b(real estate|immobilier|apartments|duplex|plots of land|property listings|realtor|for rent|for lease|estate developers|housing)\b/i.test(combined) ? 5 : 0,
    },
    {
      type: 'NGO/government',
      score: () => {
        let s = 0;
        if (/\.gov(\.[a-z]{2})?$|\.gouv\.[a-z]{2}$/i.test(host)) s += 8;
        if (/governmentorganization|ngo/.test(jsonLd)) s += 6;
        if (/\b(ministry|minist[èe]re|agency|commission|nongovernmental|non-profit|foundation|fondation|humanitarian|public tender|civic)\b/i.test(combined)) s += 4;
        return s;
      },
    },
    {
      type: 'church',
      score: () =>
        /\b(church|[ée]glise|parish|paroisse|ministry|sermons|sunday service|fellowship|pastor|cathedral|worship)\b/i.test(combined) ? 5 : 0,
    },
    {
      type: 'startup/SaaS',
      score: () =>
        /\b(saas|api docs|developer platform|integrations|pricing plans|free trial|dashboard software|cloud platform|workflow automation)\b/i.test(combined) ? 4 : 0,
    },
    {
      type: 'media',
      score: () =>
        /newsmediaorganization|blog/.test(jsonLd) || /\b(breaking news|editorial|newspaper|magazine|podcast|journalism|press room)\b/i.test(combined) ? 4 : 0,
    },
    {
      type: 'SME services',
      score: () => {
        let s = 0;
        if (/professionalservice|localbusiness/.test(jsonLd)) s += 4;
        if (/\b(web design|website design|website redesign|digital agency|digital solutions|services|consulting|agency|salon|spa|tailor|printing|cleaning|architecture|engineering firm|law firm|cabinet|comptable|repair|solar)\b/i.test(combined)) s += 5;
        return s;
      },
    },
  ];

  let bestType = 'SME services';
  let bestScore = 0;
  for (const r of rules) {
    const sc = typeof r.score === 'function' ? r.score() : r.score;
    if (sc > bestScore) {
      bestScore = sc;
      bestType = r.type;
    }
  }
  return bestScore > 0 ? bestType : 'other';
}
