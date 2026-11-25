/**
 * Editable Naira (NGN) & West African CFA Franc (XOF) Service Pricing Estimate Table (Phase A5 / M10).
 *
 * Honesty note: Every number below is a local market estimate for value-based scoping as of Nov 2026 —
 * never an income guarantee. Engineers adjust quotes based on client size, scope, and verified local feedback.
 */

export const PRICING_ESTIMATES_META = Object.freeze({
  asOfDate: '2026-11',
  currencyNote: 'Editable NGN (Nigeria) and XOF (Benin) estimates — validate against real local client budgets.',
  approxXofPerNgnNote: 'Approximate regional bands (NGN & XOF treated as separate local affordability tiers, not rigid FX multipliers).',
});

export const DEFAULT_RATE_CARD = Object.freeze([
  {
    key: 'quick_fix_audit',
    title: 'Single-Page Fix Pack (HTTPS + Mobile Viewport + SEO Meta + WhatsApp CTA)',
    effort: 'S',
    scopeBullets: [
      'Enforce clean HTTPS / security headers check',
      'Fix mobile 390px responsiveness overflow',
      'Add clear <title>, meta description & bilingual WhatsApp click-to-chat CTA',
    ],
    valueReasoning:
      'Captures mobile visitors who currently bounce from broken mobile layout or missing WhatsApp contact button — zero redesign required.',
    usdRange: { min: 150, max: 350, currency: 'USD', label: '$150 – $350' },
    ngnRange: { min: 45000, max: 120000, currency: 'NGN', label: '₦45,000 – ₦120,000' },
    xofRange: { min: 25000, max: 75000, currency: 'XOF', label: '25,000 – 75,000 FCFA' },
    typicalTurnaround: '2–4 days',
  },
  {
    key: 'sme_refresh',
    title: 'Clean SME Landing Page / Website Refresh (3–5 Pages, EN or FR)',
    effort: 'M',
    scopeBullets: [
      'Responsive modern desktop + mobile build with accessible navigation',
      'Clear service catalog, opening hours, Google/OSM map link & WhatsApp CTA',
      'Basic technical SEO (robots.txt, sitemap, headings, fast assets)',
    ],
    valueReasoning:
      'Turns an outdated, slow brochure site into a trustworthy storefront that answers pricing/location questions in under 10 seconds.',
    usdRange: { min: 450, max: 1200, currency: 'USD', label: '$450 – $1,200' },
    ngnRange: { min: 150000, max: 350000, currency: 'NGN', label: '₦150,000 – ₦350,000' },
    xofRange: { min: 90000, max: 220000, currency: 'XOF', label: '90,000 – 220,000 FCFA' },
    typicalTurnaround: '1–2 weeks',
  },
  {
    key: 'booking_inquiry_web_app',
    title: 'Custom Inquiry / Booking Portal + Admin Dashboard (MERN Stack)',
    effort: 'L',
    scopeBullets: [
      'Custom appointment/quote capture backend with email/WhatsApp handoff',
      'Protected admin ledger, Zod validation & clean documentation',
      '30-day stability warranty + simple owner user guide',
    ],
    valueReasoning:
      'Replaces manual DM chaos and lost paper bookings with a reliable searchable workflow; unlocks after full-stack stages.',
    usdRange: { min: 1200, max: 3500, currency: 'USD', label: '$1,200 – $3,500' },
    ngnRange: { min: 350000, max: 850000, currency: 'NGN', label: '₦350,000 – ₦850,000' },
    xofRange: { min: 220000, max: 500000, currency: 'XOF', label: '220,000 – 500,000 FCFA' },
    typicalTurnaround: '2–4 weeks',
  },
]);
