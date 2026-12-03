/**
 * Seed definitions, Nigerian investment reference (with plain risk disclosures),
 * and honest Nigerian bank-aggregation research for Treasury.
 */

import { DEFAULT_TAXONOMY_CATEGORIES } from './treasuryTaxonomy.js';

export const DEFAULT_TREASURY_ACCOUNTS = Object.freeze([
  { name: 'Main Bank', type: 'bank', currency: 'NGN', initialBalance: 0, isDefault: true },
  { name: 'Cash Wallet', type: 'cash', currency: 'NGN', initialBalance: 0, isDefault: false },
  { name: 'Savings Vault', type: 'savings', currency: 'NGN', initialBalance: 0, isDefault: false },
]);

export const DEFAULT_TREASURY_CATEGORIES = DEFAULT_TAXONOMY_CATEGORIES;

export function buildCleanTestSeedEntries(todayKey = '2026-12-10') {
  const ym = String(todayKey || '2026-12-10').slice(0, 7);
  const parsedDay = Number(String(todayKey || '').slice(8, 10));
  const maxDay = Number.isFinite(parsedDay) && parsedDay >= 1 ? Math.min(28, parsedDay) : 10;
  const dayKey = (offsetFromToday) =>
    `${ym}-${String(Math.max(1, maxDay - offsetFromToday)).padStart(2, '0')}`;
  return [
    { date: dayKey(2), kind: 'income', amount: 500000, category: 'Salary', forWhom: '', note: 'income 500000' },
    { date: dayKey(2), kind: 'income', amount: 500000, category: 'Freelance', forWhom: '', note: 'Meta Ads client retainer' },
    { date: dayKey(1), kind: 'income', amount: 250000, category: 'Gain', forWhom: '', note: 'money gain' },
    { date: dayKey(1), kind: 'expense', amount: 10000, category: 'Food and drink', forWhom: 'girlfriend', note: 'gf dinner' },
    { date: dayKey(0), kind: 'expense', amount: 10000, category: 'Transport', forWhom: '', note: 'fuel and rides' },
    { date: dayKey(0), kind: 'investment', amount: 599000, category: 'Investments', forWhom: '', note: 'invested in MMF & T-bills' },
  ];
}

export const NIGERIA_INVESTMENT_OPTIONS = Object.freeze({
  disclaimer:
    'Informational overview only: this is not licensed financial advice. Verify current SEC/CBN registration, yields, and fees directly, and consult a qualified financial adviser before making major money decisions.',
  options: [
    {
      name: 'SEC-Regulated Naira Money Market Mutual Funds',
      examples: 'Stanbic IBTC MMF, ARM Money Market Fund, Chapel Hill Denham, Cowrywise or Risevest-wrapped SEC funds',
      typicalUse: 'Parking your savings reserve with daily interest accrual and short redemption windows.',
      risks:
        'Naira inflation can exceed nominal yield (real purchasing-power erosion); yields fluctuate with CBN monetary policy; check that the underlying asset manager is SEC-registered.',
      liquidity: 'Usually 1 to 3 business days.',
    },
    {
      name: 'Nigerian Treasury Bills (NTBs)',
      examples: 'CBN primary auctions (91, 182, 364 days) via commercial banks or licensed stockbrokers',
      typicalUse: 'Government-backed fixed-income yield when you do not need the cash before maturity.',
      risks:
        'Inflation and Naira devaluation risk; selling early on the secondary market can yield less than holding to maturity; minimum ticket sizes vary by bank or broker.',
      liquidity: 'Locked until maturity unless sold on secondary market.',
    },
    {
      name: 'FGN Savings Bonds',
      examples: 'Debt Management Office (DMO) monthly retail issues (2 to 3 year tenors, quarterly coupons, low entry from ~NGN 5,000)',
      typicalUse: 'Steady, disciplined multi-year savings backed by the Federal Government of Nigeria.',
      risks:
        'Fixed coupon can lag rising inflation; multi-year lock-in (secondary market liquidity can be thin).',
      liquidity: 'Quarterly interest payouts; principal at maturity.',
    },
    {
      name: 'USD-Denominated Fixed Income / Eurobonds / Regulated Dollar Funds',
      examples: 'SEC-licensed Nigerian dollar mutual funds via established asset managers',
      typicalUse: 'Hedging part of long-term savings against Naira exchange-rate depreciation.',
      risks:
        'FX spread on entry/exit, regulatory or transfer restrictions, platform counterparty risk: never trust unregulated "guaranteed high-return" apps.',
      liquidity: 'Usually several business days; check withdrawal terms before funding.',
    },
    {
      name: 'NGX Broad Equities / Index ETFs (Long Horizon Only)',
      examples: 'Licensed NGX brokers or SEC-registered equity funds',
      typicalUse: 'Long-term wealth compounding (5+ year horizon) with money you will not need soon.',
      risks:
        'High short-term volatility where prices can drop sharply; never put emergency or family-responsibility cash into stocks.',
      liquidity: 'T+2/T+3 settlement after sale; value fluctuates daily.',
    },
  ],
});

export const NIGERIA_BANK_AGGREGATION_RESEARCH = Object.freeze({
  wired: false,
  statusNote:
    'Nothing is wired automatically. No bank credentials or open-banking tokens are requested or stored unless you explicitly approve a provider after review.',
  smsHonestyNote:
    'A web app running in Chrome/Safari cannot read your Android SMS inbox or private bank emails because browsers block that for security. Right now, paste or forward any bank alert to /finance in Telegram (or the Paste Bank Alert box here). The parser is structured as a pure module so a future Android Capacitor app with explicit SMS-read permission can reuse it directly.',
  providers: [
    {
      name: 'Mono (mono.co)',
      coverage: 'Supports major Nigerian banks (GTBank, Access, Zenith, UBA, FirstBank, Kuda, etc.).',
      limitationsAndRisks:
        'Designed for registered businesses (requires CAC/business KYB and per-call/per-account fees); historically relied on credential/internet-banking connectors with periodic re-authentication prompts; sharing internet-banking credentials carries security risk.',
    },
    {
      name: 'Okra',
      coverage: 'Previously offered Nigerian bank aggregation.',
      limitationsAndRisks:
        'Shifted away from open consumer financial data aggregation and wound down legacy data APIs; not a reliable fit for a personal single-user app.',
    },
    {
      name: 'CBN Open Banking Framework (Nigeria)',
      coverage: 'Official regulator-backed OAuth/consent standard in progressive industry rollout.',
      limitationsAndRisks:
        'Access requires licensed API participant / tier-based compliance; not open to unaccredited personal web apps directly.',
    },
    {
      name: 'Recommended Honest Approach Today',
      coverage: 'Works with 100% of Nigerian banks, OPay, PalmPay, Moniepoint, Kuda, and cash.',
      limitationsAndRisks:
        'Zero bank passwords shared; forward/paste bank alerts or type quick Telegram /finance lines (e.g. "/finance bought data 2000"). Fast, private, and free.',
    },
  ],
});
