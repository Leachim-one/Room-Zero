import { CsExchangeRateCache } from '../models/CsExchangeRateCache.js';
import { CsMoneyLogEntry } from '../models/CsMoneyLogEntry.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsWealthLadder } from '../models/CsWealthLadder.js';
import { CsOpportunity } from '../models/CsOpportunity.js';
import { CsDirectionPlan } from '../models/CsDirectionPlan.js';
import { CsRichProject } from '../models/CsRichProject.js';
import { CsEntrepreneurIdea } from '../models/CsEntrepreneurIdea.js';
import { toLocalDateString } from './progressEvents.service.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

const DEFAULT_TZ = env.DEFAULT_TZ || 'Africa/Lagos';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

const NGN_FORMATTER = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const SYMBOLS = { NGN: '₦', USD: '$', EUR: '€', GBP: '£' };

export function formatNaira(amount = 0) {
  const num = Math.round(Number(amount) || 0);
  const formatted = NGN_FORMATTER.format(num).replace(/NGN\s*/g, '₦');
  return formatted.includes('₦') ? formatted : `₦${num.toLocaleString('en-US')}`;
}

export function formatMoneyDual(nairaValue = 0, originalAmount = null, originalCurrency = 'NGN', exchangeRateUsed = 1) {
  const ngnText = formatNaira(nairaValue);
  const cur = String(originalCurrency || 'NGN').toUpperCase();
  if (cur === 'NGN' || originalAmount === null || originalAmount === undefined) {
    return ngnText;
  }
  const sym = SYMBOLS[cur] || `${cur} `;
  const origFmt = Number(originalAmount).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const rateFmt = Math.round(Number(exchangeRateUsed) || 0).toLocaleString('en-US');
  return `${ngnText} (${sym}${origFmt} at ₦${rateFmt})`;
}

async function fetchJsonWithTimeout(url, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'RoomZeroCS/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches live USD/NGN (plus EUR/GBP cross rates) from public reliable feeds,
 * caching into MongoDB and falling back cleanly to saved cache if offline.
 */
export async function getLiveUsdNgnRates({ forceRefresh = false, timezone = DEFAULT_TZ } = {}) {
  const today = toLocalDateString(new Date(), timezone);
  const cached = await CsExchangeRateCache.findOne({ pair: 'USD_NGN' }).lean().catch(() => null);

  if (
    !forceRefresh &&
    cached &&
    cached.fetchedAt &&
    Date.now() - new Date(cached.fetchedAt).getTime() < CACHE_TTL_MS
  ) {
    return {
      available: true,
      officialRate: cached.officialRate,
      parallelRate: cached.parallelRate,
      eurNgnRate: cached.eurNgnRate,
      gbpNgnRate: cached.gbpNgnRate,
      rateDate: cached.rateDate,
      fetchedAt: cached.fetchedAt,
      sourceUrl: cached.sourceUrl,
      provider: cached.provider,
      parallelNote: cached.parallelNote,
      isCachedFallback: false,
    };
  }

  let fetchedOfficial = null;
  let fetchedEur = null;
  let fetchedGbp = null;
  let rateDate = today;
  let sourceUrl = '';
  let provider = '';

  const erApi = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD', 2500);
  if (erApi?.result === 'success' && Number(erApi?.rates?.NGN) > 0) {
    fetchedOfficial = Math.round(Number(erApi.rates.NGN) * 100) / 100;
    const ngnPerUsd = fetchedOfficial;
    if (Number(erApi?.rates?.EUR) > 0) {
      fetchedEur = Math.round((ngnPerUsd / Number(erApi.rates.EUR)) * 100) / 100;
    }
    if (Number(erApi?.rates?.GBP) > 0) {
      fetchedGbp = Math.round((ngnPerUsd / Number(erApi.rates.GBP)) * 100) / 100;
    }
    if (erApi.time_last_update_utc) {
      const parsed = new Date(erApi.time_last_update_utc);
      if (!Number.isNaN(parsed.getTime())) rateDate = parsed.toISOString().slice(0, 10);
    }
    sourceUrl = 'https://open.er-api.com/v6/latest/USD';
    provider = 'open-er-api';
  }

  if (!fetchedOfficial) {
    const cdnApi = await fetchJsonWithTimeout(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      2500
    );
    if (Number(cdnApi?.usd?.ngn) > 0) {
      fetchedOfficial = Math.round(Number(cdnApi.usd.ngn) * 100) / 100;
      if (Number(cdnApi?.usd?.eur) > 0) {
        fetchedEur = Math.round((fetchedOfficial / Number(cdnApi.usd.eur)) * 100) / 100;
      }
      if (Number(cdnApi?.usd?.gbp) > 0) {
        fetchedGbp = Math.round((fetchedOfficial / Number(cdnApi.usd.gbp)) * 100) / 100;
      }
      if (cdnApi.date && /^\d{4}-\d{2}-\d{2}$/.test(cdnApi.date)) rateDate = cdnApi.date;
      sourceUrl = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json';
      provider = 'fawazahmed0-currency-api';
    }
  }

  if (fetchedOfficial) {
    const parallelEstimate = Math.round(fetchedOfficial * 1.03);
    const parallelNote = `Live interbank USD/NGN queried on ${rateDate}; parallel/payout rate estimated +3% unless set in FX preferences.`;
    const saved = await CsExchangeRateCache.findOneAndUpdate(
      { pair: 'USD_NGN' },
      {
        $set: {
          officialRate: fetchedOfficial,
          parallelRate: parallelEstimate,
          eurNgnRate: fetchedEur,
          gbpNgnRate: fetchedGbp,
          rateDate,
          fetchedAt: new Date(),
          sourceUrl,
          provider,
          parallelNote,
        },
      },
      { upsert: true, new: true }
    ).lean();

    return {
      available: true,
      officialRate: saved.officialRate,
      parallelRate: saved.parallelRate,
      eurNgnRate: saved.eurNgnRate,
      gbpNgnRate: saved.gbpNgnRate,
      rateDate: saved.rateDate,
      fetchedAt: saved.fetchedAt,
      sourceUrl: saved.sourceUrl,
      provider: saved.provider,
      parallelNote: saved.parallelNote,
      isCachedFallback: false,
    };
  }

  if (cached) {
    return {
      available: true,
      officialRate: cached.officialRate,
      parallelRate: cached.parallelRate,
      eurNgnRate: cached.eurNgnRate,
      gbpNgnRate: cached.gbpNgnRate,
      rateDate: cached.rateDate,
      fetchedAt: cached.fetchedAt,
      sourceUrl: cached.sourceUrl,
      provider: cached.provider,
      parallelNote: cached.parallelNote,
      isCachedFallback: true,
      cacheWarning: `Live FX endpoint unreachable; using cached USD/NGN rate saved on ${cached.rateDate}.`,
    };
  }

  return {
    available: false,
    officialRate: null,
    parallelRate: null,
    eurNgnRate: null,
    gbpNgnRate: null,
    rateDate: today,
    fetchedAt: null,
    sourceUrl: '',
    provider: 'unavailable',
    parallelNote: 'No live or cached USD/NGN rate stored yet. Connect online or enter your payout platform rate manually.',
    isCachedFallback: true,
  };
}

/**
 * Resolves the FX rate to use for a specific currency & user preference / manual override.
 */
export function resolveRateForCurrency({
  currency = 'NGN',
  rateTier = null,
  customOverrideRate = null,
  profile = null,
  rates = null,
}) {
  const cur = String(currency || 'NGN').toUpperCase();
  const rateDate = rates?.rateDate || toLocalDateString(new Date(), DEFAULT_TZ);

  if (cur === 'NGN') {
    return {
      currency: 'NGN',
      rateTier: 'local_ngn',
      exchangeRateUsed: 1,
      rateDate,
      rateSourceNote: 'Direct Nigerian Naira',
    };
  }

  const manual = Number(customOverrideRate);
  if (!Number.isNaN(manual) && manual > 0) {
    return {
      currency: cur,
      rateTier: 'manual_override',
      exchangeRateUsed: manual,
      rateDate,
      rateSourceNote: `Manual entry rate override (${manual} NGN/${cur})`,
    };
  }

  const chosenTier = rateTier || profile?.fxPreference?.preferredRateTier || 'parallel';

  if (cur === 'USD' && chosenTier === 'custom_platform' && Number(profile?.fxPreference?.customPlatformRate) > 0) {
    const platRate = Number(profile.fxPreference.customPlatformRate);
    return {
      currency: 'USD',
      rateTier: 'custom_platform',
      exchangeRateUsed: platRate,
      rateDate,
      rateSourceNote: `${profile?.fxPreference?.preferredPlatformName || 'Custom Payout Platform'} rate`,
    };
  }

  if (cur === 'EUR' && Number(rates?.eurNgnRate) > 0) {
    const r = chosenTier === 'parallel' ? Math.round(rates.eurNgnRate * 1.03) : rates.eurNgnRate;
    return {
      currency: 'EUR',
      rateTier: chosenTier,
      exchangeRateUsed: r,
      rateDate,
      rateSourceNote: `${rates.provider} EUR/NGN (${chosenTier})`,
    };
  }

  if (cur === 'GBP' && Number(rates?.gbpNgnRate) > 0) {
    const r = chosenTier === 'parallel' ? Math.round(rates.gbpNgnRate * 1.03) : rates.gbpNgnRate;
    return {
      currency: 'GBP',
      rateTier: chosenTier,
      exchangeRateUsed: r,
      rateDate,
      rateSourceNote: `${rates.provider} GBP/NGN (${chosenTier})`,
    };
  }

  if (cur === 'USD' && rates?.available) {
    const r = chosenTier === 'official' ? rates.officialRate : rates.parallelRate;
    if (Number(r) > 0) {
      return {
        currency: 'USD',
        rateTier: chosenTier,
        exchangeRateUsed: r,
        rateDate,
        rateSourceNote: `${rates.provider} USD/NGN (${chosenTier}${rates.isCachedFallback ? ', cached' : ''})`,
      };
    }
  }

  throw ApiError.badRequest(
    `No live or cached ${cur}/NGN exchange rate available yet. Please provide a manual exchange rate for this ${cur} entry.`
  );
}

/**
 * Parses freeform money strings (e.g. "$500/week", "₦250,000", "200k") for Gatekeeper & migrations.
 */
export function parseMoneyInputToNaira(rawInput = '', { rates = null, profile = null } = {}) {
  const txt = String(rawInput || '').trim();
  if (!txt) return { parsed: false, displayNaira: '₦0', nairaValue: 0, currency: 'NGN', originalAmount: 0 };

  const isUsd = /\$|usd|dollar/i.test(txt);
  const isEur = /€|eur|euro/i.test(txt);
  const isGbp = /£|gbp|pound/i.test(txt);
  const cur = isUsd ? 'USD' : isEur ? 'EUR' : isGbp ? 'GBP' : 'NGN';

  const match = txt.match(/(\d[\d,]*(?:\.\d+)?)\s*(k|m)?/i);
  if (!match) {
    return { parsed: false, displayNaira: txt, nairaValue: null, currency: cur, originalAmount: null };
  }

  let num = Number(match[1].replace(/,/g, ''));
  const suffix = (match[2] || '').toLowerCase();
  if (suffix === 'k') num *= 1000;
  if (suffix === 'm') num *= 1000000;

  if (cur === 'NGN') {
    const nairaValue = Math.round(num);
    return {
      parsed: true,
      originalAmount: num,
      currency: 'NGN',
      exchangeRateUsed: 1,
      rateDate: rates?.rateDate || toLocalDateString(new Date(), DEFAULT_TZ),
      rateTier: 'local_ngn',
      nairaValue,
      displayNaira: formatNaira(nairaValue),
    };
  }

  try {
    const resolved = resolveRateForCurrency({ currency: cur, profile, rates });
    const nairaValue = Math.round(num * resolved.exchangeRateUsed);
    return {
      parsed: true,
      originalAmount: num,
      currency: cur,
      exchangeRateUsed: resolved.exchangeRateUsed,
      rateDate: resolved.rateDate,
      rateTier: resolved.rateTier,
      nairaValue,
      displayNaira: `${formatMoneyDual(nairaValue, num, cur, resolved.exchangeRateUsed)} [${resolved.rateDate}]`,
    };
  } catch {
    return {
      parsed: false,
      originalAmount: num,
      currency: cur,
      exchangeRateUsed: null,
      rateDate: rates?.rateDate || '',
      nairaValue: null,
      displayNaira: `${txt} (enter FX rate to convert to Naira)`,
    };
  }
}

export async function updateUserFxPreference(userId, payload = {}) {
  const update = {};
  if (payload.preferredRateTier && ['official', 'parallel', 'custom_platform'].includes(payload.preferredRateTier)) {
    update['fxPreference.preferredRateTier'] = payload.preferredRateTier;
  }
  if (payload.customPlatformRate !== undefined) {
    update['fxPreference.customPlatformRate'] = Math.max(0, Number(payload.customPlatformRate) || 0);
  }
  if (typeof payload.preferredPlatformName === 'string') {
    update['fxPreference.preferredPlatformName'] = payload.preferredPlatformName.trim().slice(0, 80);
  }
  const profile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    { $set: update },
    { new: true, upsert: true }
  ).lean();
  return { fxPreference: profile.fxPreference };
}

export async function logMoneyEntry(userId, payload = {}, timezone = DEFAULT_TZ) {
  const {
    type = 'income',
    date = null,
    source = '',
    category = 'other',
    client = '',
    project = '',
    notes = '',
    originalAmount,
    originalCurrency = 'NGN',
    rateTier = null,
    customOverrideRate = null,
    settlementStatus = 'received',
  } = payload;

  const amt = Number(originalAmount);
  if (Number.isNaN(amt) || amt <= 0) {
    throw ApiError.badRequest('Amount must be greater than 0');
  }
  const cleanSource = String(source || category || (type === 'income' ? 'Client work' : 'Operating cost')).trim();
  const cleanDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : toLocalDateString(new Date(), timezone);
  const monthKey = cleanDate.slice(0, 7);

  const [profile, rates] = await Promise.all([
    CsMentorProfile.findOne({ userId }).lean(),
    String(originalCurrency).toUpperCase() === 'NGN' ? null : getLiveUsdNgnRates({ timezone }),
  ]);

  const fx = resolveRateForCurrency({
    currency: originalCurrency,
    rateTier,
    customOverrideRate,
    profile,
    rates,
  });

  const nairaValue = Math.round(amt * fx.exchangeRateUsed);

  const entry = await CsMoneyLogEntry.create({
    userId,
    type: type === 'cost' ? 'cost' : 'income',
    date: cleanDate,
    monthKey,
    source: cleanSource.slice(0, 100),
    category,
    client: String(client || '').trim().slice(0, 140),
    project: String(project || '').trim().slice(0, 160),
    notes: String(notes || '').trim().slice(0, 600),
    originalAmount: amt,
    originalCurrency: fx.currency,
    rateTier: fx.rateTier,
    exchangeRateUsed: fx.exchangeRateUsed,
    rateDate: fx.rateDate,
    rateSourceNote: fx.rateSourceNote,
    nairaValue,
    settlementStatus:
      type === 'cost'
        ? 'received'
        : ['received', 'invoiced', 'promised'].includes(settlementStatus)
        ? settlementStatus
        : 'received',
  });

  const overview = await getMoneyOverviewAndLedger(userId, timezone);
  return { entry: entry.toObject(), ...overview };
}

export async function deleteMoneyEntry(userId, entryId, timezone = DEFAULT_TZ) {
  const deleted = await CsMoneyLogEntry.findOneAndDelete({ _id: entryId, userId });
  if (!deleted) throw ApiError.notFound('Money log entry not found');
  const overview = await getMoneyOverviewAndLedger(userId, timezone);
  return { deletedId: String(entryId), ...overview };
}

export async function getMoneyOverviewAndLedger(userId, timezone = DEFAULT_TZ) {
  const today = toLocalDateString(new Date(), timezone);
  const currentMonth = today.slice(0, 7);

  const [profile, rates, entries] = await Promise.all([
    CsMentorProfile.findOne({ userId }).lean(),
    getLiveUsdNgnRates({ timezone }),
    CsMoneyLogEntry.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(120).lean(),
  ]);

  let monthlyIncomeNaira = 0;
  let monthlyPendingNaira = 0;
  let monthlyCostsNaira = 0;
  let allTimeReceivedNaira = 0;
  let allTimeCostsNaira = 0;
  const monthBuckets = new Map();

  for (const e of entries) {
    const mKey = e.monthKey || String(e.date || '').slice(0, 7);
    if (!monthBuckets.has(mKey)) {
      monthBuckets.set(mKey, { monthKey: mKey, incomeNaira: 0, costsNaira: 0, netNaira: 0 });
    }
    const b = monthBuckets.get(mKey);

    if (e.type === 'income') {
      if (e.settlementStatus === 'received') {
        allTimeReceivedNaira += e.nairaValue || 0;
        b.incomeNaira += e.nairaValue || 0;
        if (mKey === currentMonth) monthlyIncomeNaira += e.nairaValue || 0;
      } else if (mKey === currentMonth) {
        monthlyPendingNaira += e.nairaValue || 0;
      }
    } else {
      allTimeCostsNaira += e.nairaValue || 0;
      b.costsNaira += e.nairaValue || 0;
      if (mKey === currentMonth) monthlyCostsNaira += e.nairaValue || 0;
    }
    b.netNaira = b.incomeNaira - b.costsNaira;
  }

  const monthlyNetNaira = monthlyIncomeNaira - monthlyCostsNaira;
  const cumulativeReserveNaira = Math.max(0, allTimeReceivedNaira - allTimeCostsNaira);
  const livingBaseline = Number(profile?.onboarding?.monthlyLivingCostNgn || 0);
  const monthlyBurnNaira = monthlyCostsNaira > 0 || livingBaseline > 0 ? monthlyCostsNaira + livingBaseline : 0;

  let runwayMonths = null;
  if (monthlyBurnNaira > 0) {
    runwayMonths = Math.round((cumulativeReserveNaira / monthlyBurnNaira) * 10) / 10;
  }

  const monthlySeries = [...monthBuckets.values()]
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .slice(-6);

  const formattedEntries = entries.map((e) => ({
    ...e,
    displayAmount: formatMoneyDual(e.nairaValue, e.originalAmount, e.originalCurrency, e.exchangeRateUsed),
  }));

  return {
    currency: 'NGN',
    currentMonth,
    rates,
    fxPreference: profile?.fxPreference || { preferredRateTier: 'parallel', customPlatformRate: 0 },
    targets: {
      monthlyLivingCostNgn: Number(profile?.onboarding?.monthlyLivingCostNgn || 0),
      minComfortableIncomeNgn: Number(profile?.onboarding?.minComfortableIncomeNgn || 0),
      annualIncomeTargetNgn: Number(profile?.onboarding?.annualIncomeTargetNgn || 0),
    },
    summary: {
      monthlyIncomeNaira,
      monthlyIncomeFormatted: formatNaira(monthlyIncomeNaira),
      monthlyPendingNaira,
      monthlyPendingFormatted: formatNaira(monthlyPendingNaira),
      monthlyCostsNaira,
      monthlyCostsFormatted: formatNaira(monthlyCostsNaira),
      monthlyNetNaira,
      monthlyNetFormatted: formatNaira(monthlyNetNaira),
      allTimeReceivedNaira,
      allTimeReceivedFormatted: formatNaira(allTimeReceivedNaira),
      cumulativeReserveNaira,
      monthlyBurnNaira,
      runwayMonths,
    },
    monthlySeries,
    entries: formattedEntries,
  };
}

/**
 * Replaces legacy dollar rung strings & amounts cleanly without losing existing milestones or proof.
 */
function replaceLegacyDollarText(str = '', fxRate = null) {
  if (!str || typeof str !== 'string') return str;
  const r100 = fxRate ? ` (${formatNaira(Math.round(100 * fxRate))} at ₦${Math.round(fxRate).toLocaleString('en-US')})` : '';
  return str
    .replace(/Rung 3: First \$100\+ Cumulative Software Income/gi, 'Rung 3: First ₦100,000+ Cumulative Software Income')
    .replace(/Rung 4: First \$1,000\/Month Run-Rate/gi, 'Rung 4: First ₦1,000,000/Month & Living-Cost Run-Rate')
    .replace(/Rung 7: \$10k\/Month Profitable Product Engine/gi, 'Rung 7: ₦10,000,000/Month Profitable Product Engine')
    .replace(/\$100\+/g, `₦100,000+${r100}`)
    .replace(/\$1,000\+\/mo/g, '₦1,000,000+/mo')
    .replace(/\$1k\+\/mo/g, '₦1,000,000+/mo')
    .replace(/\$1,000\/mo(nth)?/gi, '₦1,000,000/mo$1')
    .replace(/\$10,000\/mo/g, '₦10,000,000/mo')
    .replace(/\$10k\/mo(nth)?/gi, '₦10,000,000/mo$1')
    .replace(/\$100/g, '₦100,000')
    .replace(/\$0[–-]\$15/g, '₦0–₦25,000');
}

/**
 * Idempotently migrates existing CS Track collections from legacy USD labels/targets into Naira
 * without overwriting achieved dates, proof links, or historical entries.
 */
export async function migrateExistingUsdToNaira({ userId = null, applyToAll = false, timezone = DEFAULT_TZ } = {}) {
  const filter = userId && !applyToAll ? { userId } : {};
  const rates = await getLiveUsdNgnRates({ timezone }).catch(() => ({ available: false, parallelRate: null, rateDate: toLocalDateString(new Date(), timezone) }));
  const fxRate = rates?.available ? (rates.parallelRate || rates.officialRate) : null;

  let migratedLadders = 0;
  let migratedProfiles = 0;
  let migratedOpps = 0;
  let migratedDirs = 0;
  let migratedProjects = 0;
  let migratedIdeas = 0;

  const ladders = await CsWealthLadder.find(filter);
  for (const ladder of ladders) {
    let changed = false;
    for (const r of ladder.rungs || []) {
      const nextTitle = replaceLegacyDollarText(r.title, null);
      const nextTarget = replaceLegacyDollarText(r.customTargetForPath, null);
      if (nextTitle !== r.title) {
        r.title = nextTitle;
        changed = true;
      }
      if (nextTarget !== r.customTargetForPath) {
        r.customTargetForPath = nextTarget;
        changed = true;
      }
      r.exactRequirementsToClear = (r.exactRequirementsToClear || []).map((req) => {
        const up = replaceLegacyDollarText(req, null);
        if (up !== req) changed = true;
        return up;
      });
      if (r.index === 3 && !r.targetNairaMin) {
        r.targetNairaMin = 100000;
        changed = true;
      }
      if (r.index === 4 && !r.targetNairaMin) {
        r.targetNairaMin = 1000000;
        changed = true;
      }
      if (r.index === 7 && !r.targetNairaMin) {
        r.targetNairaMin = 10000000;
        changed = true;
      }
    }
    for (const m of ladder.milestonesCelebrated || []) {
      const nextT = replaceLegacyDollarText(m.title, null);
      if (nextT !== m.title) {
        m.title = nextT;
        changed = true;
      }
    }
    if (changed) {
      if (fxRate) {
        ladder.lastFxRateUsed = fxRate;
        ladder.lastFxRateDate = rates.rateDate;
      }
      await ladder.save();
      migratedLadders += 1;
    }
  }

  const profiles = await CsMentorProfile.find(filter);
  for (const p of profiles) {
    const cur = replaceLegacyDollarText(p.wealthLadder?.currentRungLabel || '', null);
    const nxt = replaceLegacyDollarText(p.wealthLadder?.nextRungLabel || '', null);
    if (cur !== p.wealthLadder?.currentRungLabel || nxt !== p.wealthLadder?.nextRungLabel) {
      p.wealthLadder.currentRungLabel = cur;
      p.wealthLadder.nextRungLabel = nxt;
      await p.save();
      migratedProfiles += 1;
    }
  }

  const opps = await CsOpportunity.find(filter);
  for (const o of opps) {
    if (o.claimedIncomeNaira === null || o.claimedIncomeNaira === undefined) {
      const parsedInc = parseMoneyInputToNaira(o.claimedIncome, { rates });
      const parsedCost = parseMoneyInputToNaira(o.estimatedCost, { rates });
      if (parsedInc.parsed && parsedInc.nairaValue !== null) {
        o.claimedIncomeOriginalAmount = parsedInc.originalAmount;
        o.claimedIncomeCurrency = parsedInc.currency;
        o.claimedIncomeNaira = parsedInc.nairaValue;
        o.exchangeRateUsed = parsedInc.exchangeRateUsed;
        o.rateDate = parsedInc.rateDate;
        o.rateTier = parsedInc.rateTier || 'parallel';
        if (parsedCost.parsed && parsedCost.nairaValue !== null) {
          o.estimatedCostOriginalAmount = parsedCost.originalAmount;
          o.estimatedCostCurrency = parsedCost.currency;
          o.estimatedCostNaira = parsedCost.nairaValue;
        }
        await o.save();
        migratedOpps += 1;
      }
    }
  }

  const dirs = await CsDirectionPlan.find(filter);
  for (const d of dirs) {
    let changed = false;
    if (Array.isArray(d.primaryPath?.estimatedIncomeRanges)) {
      for (const r of d.primaryPath.estimatedIncomeRanges) {
        const up = replaceLegacyDollarText(r.estimateNote, fxRate);
        if (up !== r.estimateNote) {
          r.estimateNote = up;
          changed = true;
        }
      }
    }
    if (changed) {
      await d.save();
      migratedDirs += 1;
    }
  }

  const projects = await CsRichProject.find(filter);
  for (const pr of projects) {
    const up = replaceLegacyDollarText(pr.incomeValueEstimate || '', fxRate);
    if (up !== pr.incomeValueEstimate) {
      pr.incomeValueEstimate = up;
      await pr.save();
      migratedProjects += 1;
    }
  }

  const ideas = await CsEntrepreneurIdea.find(filter);
  for (const idoc of ideas) {
    const up = replaceLegacyDollarText(idoc.upfrontCapitalNeeded || '', fxRate);
    if (up !== idoc.upfrontCapitalNeeded) {
      idoc.upfrontCapitalNeeded = up;
      await idoc.save();
      migratedIdeas += 1;
    }
  }

  return {
    migrated: {
      ladders: migratedLadders,
      profiles: migratedProfiles,
      opportunities: migratedOpps,
      directionPlans: migratedDirs,
      projects: migratedProjects,
      entrepreneurIdeas: migratedIdeas,
    },
    fxRateUsed: fxRate,
    rateDate: rates?.rateDate || '',
  };
}
