import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { ScentItem } from './ScentItem.model.js';
import { UserScentShelf } from './UserScentShelf.model.js';
import { UserScentCombo } from './UserScentCombo.model.js';
import { UserScentPreference } from './UserScentPreference.model.js';
import {
  CURATED_SCENT_CATALOG,
  CURATED_SCENT_COMBOS,
  SCENT_TIERS,
  SCENT_HONESTY_NOTES,
} from './scentCatalog.data.js';
import {
  getTreasuryOverview,
  createTreasuryTransaction,
} from '../treasury/treasury.service.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import {
  SCENT_PUBLIC_MEDIA_ROOT,
  SCENT_PRIVATE_STORAGE_ROOT,
  VALID_IMAGE_LABELS,
  MAX_SCENT_IMAGE_BYTES,
  SAFE_MEDIA_SLUG_RE,
  SAFE_MEDIA_FILENAME_RE,
  downloadRemoteImage,
  processAndStoreScentImage,
  removeStoredImageFiles,
} from './scentImageProcessor.js';

const VALID_FAMILIES = new Set([
  'fresh_citrus',
  'woody_spicy',
  'amber_sweet',
  'aquatic_clean',
  'oud_oriental',
  'aromatic_fougere',
]);
const VALID_TYPES = new Set(['edp', 'edt', 'oil_attar', 'decant', 'body_mist']);
const VALID_GENDERS = new Set(['masculine', 'unisex', 'feminine']);
const MAX_IMAGES_PER_ITEM = 12;

let catalogSeeded = false;

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value) {
  return normalizeText(value).replace(/\s+/g, '-').slice(0, 48) || 'scent';
}

function deriveTier(minNgn, maxNgn) {
  if (minNgn >= 3500 && maxNgn <= 8000) return '3500-8000';
  if (minNgn >= 8000 && maxNgn <= 15000) return '8000-15000';
  if (minNgn >= 15000 && maxNgn <= 25000) return '15000-25000';
  if (minNgn >= 25000 && maxNgn <= 35000) return '25000-35000';
  if (minNgn >= 3500 && minNgn <= 8000) return '3500-8000';
  if (minNgn <= 15000) return '8000-15000';
  if (minNgn <= 25000) return '15000-25000';
  if (minNgn <= 35000) return '25000-35000';
  return 'custom';
}

function clampNgn(value, fallback = 5000) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(500, Math.min(500000, Math.round(num)));
}

function normalizeVariants(rawVariants, fallback = {}) {
  const inputList = Array.isArray(rawVariants) && rawVariants.length > 0
    ? rawVariants
    : [
        {
          id: `${fallback.slug || 'bottle'}-${Number(fallback.sizeMl) || 100}ml`,
          label: `${Number(fallback.sizeMl) || 100}ml Bottle`,
          sizeMl: Number(fallback.sizeMl) || 100,
          priceNgn: clampNgn(fallback.priceNgn || fallback.minNgn, 8000),
          minNgn: clampNgn(fallback.minNgn || fallback.priceNgn, 8000),
          maxNgn: clampNgn(fallback.maxNgn || fallback.priceNgn || fallback.minNgn, 8000),
          isEstimate: fallback.isEstimate !== false,
        },
      ];

  return inputList.slice(0, 6).map((v, idx) => {
    const sizeMl = Math.max(1, Math.min(500, Math.round(Number(v.sizeMl) || (v.sizeBucket === 'small' ? 30 : 100))));
    const sizeBucket = v.sizeBucket === 'small' || v.sizeBucket === 'big'
      ? v.sizeBucket
      : sizeMl <= 35
        ? 'small'
        : 'big';
    const priceNgn = clampNgn(v.priceNgn ?? v.minNgn ?? v.maxNgn, 8000);
    const minNgn = clampNgn(v.minNgn ?? priceNgn, priceNgn);
    const maxNgn = Math.max(minNgn, clampNgn(v.maxNgn ?? priceNgn, priceNgn));
    return {
      id: String(v.id || `v-${sizeMl}ml-${idx}`).slice(0, 60),
      label: String(v.label || `${sizeMl}ml ${sizeBucket === 'small' ? 'Small Bottle' : 'Full Bottle'}`).trim().slice(0, 60),
      sizeBucket,
      sizeMl,
      priceNgn,
      minNgn,
      maxNgn,
      isEstimate: v.isEstimate !== false,
    };
  });
}

function getEffectiveVariants(item) {
  if (Array.isArray(item.variants) && item.variants.length > 0) {
    return item.variants;
  }
  return normalizeVariants([], item);
}

function boundedLevenshtein(a, b, maxDist) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  let prev = Array.from({ length: cols }, (_, j) => j);

  for (let i = 1; i < rows; i += 1) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = curr;
  }
  return prev[cols - 1];
}

function scoreTokenAgainstWords(token, words, weight) {
  if (!token) return 0;
  let best = 0;
  const maxDist = token.length <= 2 ? 0 : token.length <= 5 ? 1 : 2;

  for (const w of words) {
    if (!w) continue;
    if (w === token) return weight * 1.3;
    if (w.startsWith(token) || w.includes(token)) {
      best = Math.max(best, weight);
      continue;
    }
    if (maxDist > 0) {
      const dist = boundedLevenshtein(token, w, maxDist);
      if (dist <= maxDist) {
        best = Math.max(best, weight - dist * 2.5);
      }
    }
  }
  return best;
}

function scoreSearchMatch(item, queryTokens) {
  if (!queryTokens.length) return 1;

  const nameNorm = normalizeText(item.name);
  const houseNorm = normalizeText(item.house);
  const notesNorm = normalizeText([
    ...(item.notes?.top || []),
    ...(item.notes?.heart || []),
    ...(item.notes?.base || []),
  ].join(' '));
  const variantNorm = normalizeText(
    getEffectiveVariants(item)
      .map((v) => `${v.label} ${v.sizeMl}ml ${v.sizeMl} ml ${v.sizeBucket}`)
      .join(' ')
  );
  const extraNorm = normalizeText(
    `${item.family.replace('_', ' ')} ${item.type} ${item.similarInSpiritTo || ''} ${(item.occasions || []).join(' ')}`
  );

  const nameWords = nameNorm.split(' ');
  const houseWords = houseNorm.split(' ');
  const notesWords = notesNorm.split(' ');
  const variantWords = variantNorm.split(' ');
  const extraWords = extraNorm.split(' ');

  let total = 0;
  for (const tok of queryTokens) {
    const score = Math.max(
      scoreTokenAgainstWords(tok, nameWords, 12),
      scoreTokenAgainstWords(tok, houseWords, 10),
      scoreTokenAgainstWords(tok, notesWords, 7),
      scoreTokenAgainstWords(tok, variantWords, 6),
      scoreTokenAgainstWords(tok, extraWords, 4)
    );
    if (score <= 0) return 0;
    total += score;
  }

  // Exact full phrase bonus
  const fullPhrase = queryTokens.join(' ');
  if (`${houseNorm} ${nameNorm}`.includes(fullPhrase)) total += 10;
  return total;
}

function buildVisibleFilter(userId) {
  return {
    $or: [{ isCustom: { $ne: true } }, { createdByUserId: userId }],
  };
}

function hydrateItemForResponse(item, shelf, { matchingVariants = null } = {}) {
  const variants = getEffectiveVariants(item);
  const matching = Array.isArray(matchingVariants) ? matchingVariants : variants;
  const effectiveMin = matching.length
    ? Math.min(...matching.map((v) => v.minNgn ?? v.priceNgn))
    : item.minNgn;
  const effectiveMax = matching.length
    ? Math.max(...matching.map((v) => v.maxNgn ?? v.priceNgn))
    : item.maxNgn;

  return {
    ...item,
    variants,
    images: Array.isArray(item.images) ? item.images : [],
    priceIsEstimate: item.priceIsEstimate !== false,
    matchingVariants: matching,
    effectiveMinNgn: effectiveMin,
    effectiveMaxNgn: effectiveMax,
    hasSmallBottleInBudget: matching.some((v) => v.sizeBucket === 'small'),
    shelf: shelf || null,
  };
}

/**
 * Seeds curated perfumes into scent_catalog without overwriting user-edited prices or photos.
 */
export async function ensureSeededScentCatalog(forceSync = false) {
  if (catalogSeeded && !forceSync) return;

  const existingDocs = await ScentItem.find({ isCustom: { $ne: true } })
    .select('slug variants images minNgn maxNgn')
    .lean();
  const existingMap = new Map(existingDocs.map((d) => [d.slug, d]));

  const ops = [];
  for (const seed of CURATED_SCENT_CATALOG) {
    const existing = existingMap.get(seed.slug);
    if (!existing) {
      ops.push({
        updateOne: {
          filter: { slug: seed.slug },
          update: {
            $set: {
              ...seed,
              isCustom: false,
              createdByUserId: null,
              priceIsEstimate: seed.priceIsEstimate !== false,
              images: Array.isArray(seed.images) ? seed.images : [],
            },
          },
          upsert: true,
        },
      });
    } else if (!Array.isArray(existing.variants) || existing.variants.length === 0) {
      ops.push({
        updateOne: {
          filter: { slug: seed.slug },
          update: {
            $set: {
              variants: seed.variants || [],
              priceIsEstimate: true,
              isCustom: false,
              notes: seed.notes,
              occasions: seed.occasions,
              climateFit: seed.climateFit,
              authenticityNotes: seed.authenticityNotes,
              decantTip: seed.decantTip,
              similarInSpiritTo: seed.similarInSpiritTo || '',
              sourceUrl: seed.sourceUrl,
              lastVerifiedDate: seed.lastVerifiedDate,
            },
          },
        },
      });
    }
  }

  if (ops.length > 0) {
    await ScentItem.bulkWrite(ops, { ordered: false }).catch(() => {});
  }
  catalogSeeded = true;
}

/**
 * Searches, filters (brand, family, sizeBucket, budget range with small-bottle support),
 * sorts, and paginates perfumes visible to the authenticated user.
 */
export async function searchAndFilterCatalog(
  userId,
  {
    q = '',
    brand = 'all',
    family = 'all',
    sizeBucket = 'all',
    minBudget = null,
    maxBudget = null,
    sort = 'relevance',
    page = 1,
    limit = 40,
  } = {}
) {
  await ensureSeededScentCatalog();

  const [allVisible, shelfDocs] = await Promise.all([
    ScentItem.find(buildVisibleFilter(userId)).sort({ minNgn: 1, name: 1 }).lean(),
    UserScentShelf.find({ userId }).lean(),
  ]);

  const shelfMap = new Map(shelfDocs.map((s) => [s.scentSlug, s]));
  const brands = [...new Set(allVisible.map((i) => i.house).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );

  const queryTokens = normalizeText(q).split(' ').filter(Boolean);
  const parsedMin = minBudget !== null && minBudget !== '' ? Number(minBudget) : null;
  const parsedMax = maxBudget !== null && maxBudget !== '' ? Number(maxBudget) : null;
  const hasMin = Number.isFinite(parsedMin) && parsedMin > 0;
  const hasMax = Number.isFinite(parsedMax) && parsedMax > 0;
  const effectiveMin = hasMin ? parsedMin : 0;
  const effectiveMax = hasMax ? parsedMax : Number.MAX_SAFE_INTEGER;

  const matched = [];

  for (const item of allVisible) {
    if (brand && brand !== 'all' && normalizeText(item.house) !== normalizeText(brand)) {
      continue;
    }
    if (family && family !== 'all' && item.family !== family) {
      continue;
    }

    const variants = getEffectiveVariants(item);
    const matchingVariants = variants.filter((v) => {
      if ((sizeBucket === 'small' || sizeBucket === 'big') && v.sizeBucket !== sizeBucket) {
        return false;
      }
      if (hasMin || hasMax) {
        const vMin = v.minNgn ?? v.priceNgn;
        const vMax = v.maxNgn ?? v.priceNgn;
        return vMax >= effectiveMin && vMin <= effectiveMax;
      }
      return true;
    });

    if (matchingVariants.length === 0) continue;

    const searchScore = scoreSearchMatch(item, queryTokens);
    if (queryTokens.length > 0 && searchScore <= 0) continue;

    const hydrated = hydrateItemForResponse(item, shelfMap.get(item.slug) || null, {
      matchingVariants,
    });
    matched.push({
      ...hydrated,
      searchScore,
    });
  }

  if (sort === 'price_asc') {
    matched.sort((a, b) => a.effectiveMinNgn - b.effectiveMinNgn || a.name.localeCompare(b.name));
  } else if (sort === 'price_desc') {
    matched.sort((a, b) => b.effectiveMaxNgn - a.effectiveMaxNgn || a.name.localeCompare(b.name));
  } else if (sort === 'name_asc') {
    matched.sort((a, b) => `${a.house} ${a.name}`.localeCompare(`${b.house} ${b.name}`));
  } else if (sort === 'rating') {
    matched.sort(
      (a, b) =>
        (b.shelf?.rating || 0) - (a.shelf?.rating || 0) ||
        b.projectionScore - a.projectionScore
    );
  } else if (queryTokens.length > 0) {
    matched.sort((a, b) => b.searchScore - a.searchScore || a.effectiveMinNgn - b.effectiveMinNgn);
  } else {
    matched.sort((a, b) => a.effectiveMinNgn - b.effectiveMinNgn || a.name.localeCompare(b.name));
  }

  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 40));
  const totalCount = matched.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeLimit));
  const safePage = Math.max(1, Math.min(totalPages, Number(page) || 1));
  const start = (safePage - 1) * safeLimit;
  const items = matched.slice(start, start + safeLimit);

  return {
    items,
    totalCount,
    page: safePage,
    limit: safeLimit,
    totalPages,
    brands,
  };
}

/**
 * Deterministic scoring + guaranteed multi-tier diversity:
 * returns 3 to 5 recommendations spread across at least 3 price tiers,
 * strictly bounded within NGN 3,500 - 35,000.
 */
export async function recommendScents(
  userId,
  {
    occasion = 'any',
    climate = 'any',
    family = 'any',
    genderStyle = 'any',
    maxBudgetNgn = 35000,
  } = {}
) {
  await ensureSeededScentCatalog();
  const safeMax = Math.max(3500, Math.min(35000, Number(maxBudgetNgn) || 35000));

  const [catalog, shelfDocs] = await Promise.all([
    ScentItem.find({
      isCustom: { $ne: true },
      minNgn: { $gte: 3500 },
      maxNgn: { $lte: 35000 },
    }).lean(),
    userId ? UserScentShelf.find({ userId }).lean() : Promise.resolve([]),
  ]);

  const shelfMap = new Map(shelfDocs.map((s) => [s.scentSlug, s]));

  const favoredFamilies = new Map();
  for (const s of shelfDocs) {
    const item = catalog.find((c) => c.slug === s.scentSlug);
    if (!item) continue;
    const boost = (s.complimentsCount || 0) * 1.5 + (s.rating ? (s.rating - 3) * 1.2 : 0);
    if (boost > 0) {
      favoredFamilies.set(item.family, (favoredFamilies.get(item.family) || 0) + boost);
    }
  }

  const scored = catalog.map((item) => {
    const variants = getEffectiveVariants(item);
    const smallFit = variants.some((v) => v.sizeBucket === 'small' && (v.minNgn ?? v.priceNgn) <= safeMax);
    let score = item.projectionScore * 2.2 + item.longevityHours * 0.7;
    const reasons = [];

    if (occasion !== 'any' && (item.occasions || []).includes(occasion)) {
      score += 6;
      reasons.push(`Strong match for ${occasion.replace('_', ' ')}`);
    }
    if (climate !== 'any' && (item.climateFit || []).includes(climate)) {
      score += 5;
      reasons.push(`Performs well in ${climate} weather`);
    }
    if (family !== 'any' && item.family === family) {
      score += 5;
      reasons.push(`Matches ${family.replace('_', ' ')} family`);
    }
    if (genderStyle !== 'any' && item.genderStyle === genderStyle) {
      score += 3;
    }
    if (item.minNgn <= safeMax || smallFit) {
      score += 4;
      if (smallFit && item.maxNgn > safeMax) {
        reasons.push(`Small bottle fits inside ₦${safeMax.toLocaleString()} budget`);
      }
    } else {
      score -= 6;
    }

    const famBoost = favoredFamilies.get(item.family) || 0;
    if (famBoost > 0) {
      score += Math.min(6, famBoost);
      reasons.push('Aligned with your highest-rated/complimented scent family');
    }

    const userEntry = shelfMap.get(item.slug) || null;
    if (userEntry?.complimentsCount > 0) {
      score += Math.min(5, userEntry.complimentsCount * 1.2);
      reasons.push(`${userEntry.complimentsCount} logged compliment(s)`);
    }

    return {
      ...hydrateItemForResponse(item, userEntry),
      matchScore: Number(score.toFixed(1)),
      matchReasons: reasons.length
        ? reasons
        : [`Strong value (${item.longevityHours}h longevity, ${item.projectionScore}/5 projection)`],
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);

  const picks = [];
  const usedTiers = new Set();
  const usedSlugs = new Set();
  const tierOrder = ['3500-8000', '8000-15000', '15000-25000', '25000-35000'];

  for (const t of tierOrder) {
    const candidate = scored.find((item) => item.tier === t && !usedSlugs.has(item.slug));
    if (candidate) {
      picks.push(candidate);
      usedTiers.add(t);
      usedSlugs.add(candidate.slug);
    }
  }

  for (const cand of scored) {
    if (picks.length >= 5) break;
    if (!usedSlugs.has(cand.slug)) {
      picks.push(cand);
      usedSlugs.add(cand.slug);
      usedTiers.add(cand.tier);
    }
  }

  return {
    recommendations: picks.slice(0, 5),
    tiersCovered: [...usedTiers],
    filtersApplied: { occasion, climate, family, genderStyle, maxBudgetNgn: safeMax },
    honesty: SCENT_HONESTY_NOTES,
  };
}

export async function getMyselfBudgetCheck(userId) {
  try {
    const overview = await getTreasuryOverview(userId);
    const budgets = overview?.budgets || [];
    const myselfBudget = budgets.find(
      (b) => String(b.categoryName || '').toLowerCase() === 'myself'
    );
    if (!myselfBudget) {
      return {
        available: true,
        hasBudgetSet: false,
        categoryName: 'Myself',
        remainingNgn: null,
        monthlyLimitNgn: null,
        spentNgn: null,
        note: 'No monthly "Myself" budget cap is set in Treasury yet. You can set one in Treasury anytime.',
      };
    }
    const remaining = Math.max(0, (myselfBudget.monthlyLimit || 0) - (myselfBudget.spentThisMonth || 0));
    return {
      available: true,
      hasBudgetSet: true,
      categoryName: 'Myself',
      monthlyLimitNgn: myselfBudget.monthlyLimit,
      spentNgn: myselfBudget.spentThisMonth,
      remainingNgn: remaining,
      note:
        remaining >= 15000
          ? `Your Treasury "Myself" allowance has ₦${remaining.toLocaleString()} left this month.`
          : `Careful: only ₦${remaining.toLocaleString()} left in your Treasury "Myself" allowance this month — consider a ₦3.5k–₦8k small bottle, oil or decant, or keep it on your Watch List.`,
    };
  } catch {
    return {
      available: false,
      hasBudgetSet: false,
      categoryName: 'Myself',
      remainingNgn: null,
      note: 'Treasury budget check unavailable (Treasury may be disabled).',
    };
  }
}

export async function logScentPurchaseToTreasury(userId, { scentSlug, amountNgn, note = '' }) {
  await ensureSeededScentCatalog();
  const item = await ScentItem.findOne({ slug: scentSlug, ...buildVisibleFilter(userId) }).lean();
  if (!item) return null;

  const safeAmount = Math.max(500, Math.min(500000, Number(amountNgn) || item.minNgn));
  let treasuryTx = null;
  try {
    treasuryTx = await createTreasuryTransaction(userId, {
      amount: safeAmount,
      currency: 'NGN',
      direction: 'expense',
      categoryName: 'Myself',
      recipient: 'me',
      reasonTag: 'planned',
      note: note || `Scent Guide purchase: ${item.house} ${item.name}`,
      source: 'manual',
    });
  } catch {
    // Allow shelf update even if Treasury is temporarily disabled
  }

  const shelf = await UserScentShelf.findOneAndUpdate(
    { userId, scentSlug },
    {
      $set: {
        status: 'owned',
        purchasedNgn: safeAmount,
        treasuryTxId: treasuryTx?.id || null,
      },
    },
    { upsert: true, new: true }
  ).lean();

  return {
    shelf,
    treasuryLogged: Boolean(treasuryTx),
    treasuryTxId: treasuryTx?.id || null,
  };
}

/**
 * Removes a scent entry from the authenticated user's shelf / Watch List.
 */
export async function removeFromScentShelf(userId, scentSlug) {
  const deleted = await UserScentShelf.findOneAndDelete({ userId, scentSlug }).lean();
  return {
    removed: Boolean(deleted),
    scentSlug,
    previous: deleted || null,
  };
}

/**
 * Lists recent search strings stored per account.
 */
export async function getRecentSearches(userId) {
  const pref = await UserScentPreference.findOne({ userId }).lean();
  return (pref?.recentSearches || []).map((entry) => entry.query);
}

/**
 * Saves a search term for the user, keeping up to 10 most recent unique queries.
 */
export async function recordRecentSearch(userId, query) {
  const trimmed = String(query || '').trim().slice(0, 80);
  if (trimmed.length < 2) {
    return getRecentSearches(userId);
  }
  const existing = await UserScentPreference.findOne({ userId }).lean();
  const current = existing?.recentSearches || [];
  const filtered = current.filter(
    (entry) => entry.query.toLowerCase() !== trimmed.toLowerCase()
  );
  const next = [{ query: trimmed, searchedAt: new Date() }, ...filtered].slice(0, 10);

  await UserScentPreference.findOneAndUpdate(
    { userId },
    { $set: { recentSearches: next } },
    { upsert: true, new: true }
  );
  return next.map((e) => e.query);
}

/**
 * Clears recent searches for the authenticated account.
 */
export async function clearRecentSearches(userId) {
  await UserScentPreference.findOneAndUpdate(
    { userId },
    { $set: { recentSearches: [] } },
    { upsert: true }
  );
  return [];
}

/**
 * Creates a user-owned custom perfume with multi-size bottle variants and optional images.
 */
export async function createCustomScentItem(userId, payload = {}) {
  await ensureSeededScentCatalog();
  const name = String(payload.name || '').trim();
  const house = String(payload.house || '').trim();
  if (!name || !house) {
    const err = new Error('Perfume name and brand/house are required.');
    err.status = 400;
    throw err;
  }

  const family = VALID_FAMILIES.has(payload.family) ? payload.family : 'fresh_citrus';
  const type = VALID_TYPES.has(payload.type) ? payload.type : 'edp';
  const genderStyle = VALID_GENDERS.has(payload.genderStyle) ? payload.genderStyle : 'unisex';
  const suffix = crypto.randomBytes(3).toString('hex');
  const slug = `custom-${slugify(house)}-${slugify(name)}-${suffix}`;

  const variants = normalizeVariants(payload.variants, {
    slug,
    sizeMl: payload.sizeMl,
    priceNgn: payload.priceNgn,
    minNgn: payload.minNgn,
    maxNgn: payload.maxNgn,
    isEstimate: payload.priceIsEstimate !== false,
  });

  const minNgn = Math.min(...variants.map((v) => v.minNgn ?? v.priceNgn));
  const maxNgn = Math.max(...variants.map((v) => v.maxNgn ?? v.priceNgn));
  const primarySizeMl = variants[variants.length - 1]?.sizeMl || 100;

  const sanitizeNoteList = (list) =>
    (Array.isArray(list) ? list : String(list || '').split(','))
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .slice(0, 10);

  const rawImages = (Array.isArray(payload.images) ? payload.images : [])
    .filter((img) => img && String(img.url || '').trim())
    .slice(0, MAX_IMAGES_PER_ITEM);

  const existingHashes = [];
  const safeImages = [];
  for (let i = 0; i < rawImages.length; i += 1) {
    const rawImg = rawImages[i];
    const downloaded = await downloadRemoteImage(String(rawImg.url).trim());
    const stored = await processAndStoreScentImage({
      buffer: downloaded.buffer,
      slug,
      label: VALID_IMAGE_LABELS.has(rawImg.label) ? rawImg.label : 'other',
      index: i + 1,
      isPrivate: true,
      userId,
      enforceMinSize: false,
      sourceUrl: downloaded.finalUrl,
      sourceSite: new URL(downloaded.finalUrl).hostname,
      license: 'User Provided',
      caption: String(rawImg.caption || '').trim().slice(0, 120),
      order: i,
      existingHashes,
    });
    existingHashes.push(stored.sha256);
    safeImages.push(stored);
  }

  const doc = await ScentItem.create({
    slug,
    name: name.slice(0, 120),
    house: house.slice(0, 80),
    type,
    sizeMl: primarySizeMl,
    notes: {
      top: sanitizeNoteList(payload.notes?.top),
      heart: sanitizeNoteList(payload.notes?.heart),
      base: sanitizeNoteList(payload.notes?.base),
    },
    family,
    occasions: sanitizeNoteList(payload.occasions).slice(0, 6),
    climateFit: sanitizeNoteList(payload.climateFit).length ? sanitizeNoteList(payload.climateFit) : ['heat'],
    genderStyle,
    projectionScore: Math.max(1, Math.min(5, Number(payload.projectionScore) || 3)),
    longevityHours: Math.max(1, Math.min(24, Number(payload.longevityHours) || 6)),
    minNgn,
    maxNgn,
    tier: deriveTier(minNgn, maxNgn),
    variants,
    images: safeImages,
    priceIsEstimate: payload.priceIsEstimate !== false,
    isCustom: true,
    createdByUserId: userId,
    similarInSpiritTo: String(payload.similarInSpiritTo || '').trim().slice(0, 140),
    sourceName: 'Personal Custom Entry',
    sourceUrl: 'https://roomzero.local/custom-scent',
    lastVerifiedDate: new Date().toISOString().slice(0, 10),
    authenticityNotes: String(payload.authenticityNotes || '').trim().slice(0, 300),
    decantTip: String(payload.decantTip || '').trim().slice(0, 300),
  });

  if (payload.addToWatchList) {
    await UserScentShelf.findOneAndUpdate(
      { userId, scentSlug: slug },
      { $setOnInsert: { status: 'wishlist' } },
      { upsert: true }
    );
  }

  return hydrateItemForResponse(doc.toObject(), payload.addToWatchList ? { status: 'wishlist' } : null);
}

/**
 * Updates prices, bottle variants, estimate flag, or metadata on an accessible scent item.
 */
export async function updateScentItem(userId, slug, payload = {}) {
  await ensureSeededScentCatalog();
  const item = await ScentItem.findOne({ slug });
  if (!item) return null;

  if (item.isCustom && String(item.createdByUserId) !== String(userId)) {
    const err = new Error('Forbidden: you do not own this custom perfume.');
    err.status = 403;
    throw err;
  }

  const updates = {};
  if (Array.isArray(payload.variants) && payload.variants.length > 0) {
    const variants = normalizeVariants(payload.variants, item);
    updates.variants = variants;
    updates.minNgn = Math.min(...variants.map((v) => v.minNgn ?? v.priceNgn));
    updates.maxNgn = Math.max(...variants.map((v) => v.maxNgn ?? v.priceNgn));
    updates.sizeMl = variants[variants.length - 1]?.sizeMl || item.sizeMl;
    updates.tier = deriveTier(updates.minNgn, updates.maxNgn);
  }
  if (typeof payload.priceIsEstimate === 'boolean') {
    updates.priceIsEstimate = payload.priceIsEstimate;
  }
  if (typeof payload.authenticityNotes === 'string') {
    updates.authenticityNotes = payload.authenticityNotes.trim().slice(0, 400);
  }
  if (typeof payload.decantTip === 'string') {
    updates.decantTip = payload.decantTip.trim().slice(0, 400);
  }

  if (item.isCustom) {
    if (typeof payload.name === 'string' && payload.name.trim()) updates.name = payload.name.trim().slice(0, 120);
    if (typeof payload.house === 'string' && payload.house.trim()) updates.house = payload.house.trim().slice(0, 80);
    if (VALID_FAMILIES.has(payload.family)) updates.family = payload.family;
    if (VALID_TYPES.has(payload.type)) updates.type = payload.type;
    if (VALID_GENDERS.has(payload.genderStyle)) updates.genderStyle = payload.genderStyle;
    if (payload.notes && typeof payload.notes === 'object') {
      const clean = (arr) =>
        (Array.isArray(arr) ? arr : String(arr || '').split(','))
          .map((s) => String(s || '').trim())
          .filter(Boolean)
          .slice(0, 10);
      updates.notes = {
        top: clean(payload.notes.top ?? item.notes?.top),
        heart: clean(payload.notes.heart ?? item.notes?.heart),
        base: clean(payload.notes.base ?? item.notes?.base),
      };
    }
  }

  const updated = await ScentItem.findOneAndUpdate({ _id: item._id }, { $set: updates }, { new: true }).lean();
  const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
  return hydrateItemForResponse(updated, shelf);
}

/**
 * Deletes a user-owned custom perfume and any of its shelf entries/uploaded files.
 */
export async function deleteCustomScentItem(userId, slug) {
  const item = await ScentItem.findOne({ slug }).lean();
  if (!item) return null;
  if (!item.isCustom || String(item.createdByUserId) !== String(userId)) {
    const err = new Error('Only custom perfumes you created can be deleted.');
    err.status = 403;
    throw err;
  }

  for (const img of item.images || []) {
    await removeStoredImageFiles(img, { isPrivate: true, userId, slug });
  }

  await Promise.all([
    ScentItem.deleteOne({ _id: item._id }),
    UserScentShelf.deleteMany({ userId, scentSlug: slug }),
    UserScentCombo.deleteMany({ userId, $or: [{ firstSlug: slug }, { secondSlug: slug }] }),
  ]);

  return { deleted: true, slug };
}

function assertItemWriteAccess(userId, item) {
  if (item.isCustom && String(item.createdByUserId) !== String(userId)) {
    const err = new Error('Forbidden: cannot edit another user custom perfume.');
    err.status = 403;
    throw err;
  }
}

/**
 * Adds or replaces a scent image from a file buffer or remote URL (SSRF-safe, converted to WebP/JPEG locally).
 */
export async function addScentImage(
  userId,
  slug,
  { fileBuffer, imageUrl, label = 'other', caption = '', replaceImageId = null }
) {
  await ensureSeededScentCatalog();
  const item = await ScentItem.findOne({ slug });
  if (!item) return null;
  assertItemWriteAccess(userId, item);

  const currentImages = Array.isArray(item.images) ? item.images : [];
  const replaceIdx = replaceImageId
    ? currentImages.findIndex((img) => img.id === replaceImageId)
    : -1;
  if (replaceImageId && replaceIdx === -1) {
    const err = new Error('Target image to replace was not found.');
    err.status = 404;
    throw err;
  }
  if (!replaceImageId && currentImages.length >= MAX_IMAGES_PER_ITEM) {
    const err = new Error(`Maximum of ${MAX_IMAGES_PER_ITEM} images per perfume reached.`);
    err.status = 400;
    throw err;
  }

  const safeLabel = VALID_IMAGE_LABELS.has(label) ? label : 'other';
  const isPrivate = Boolean(item.isCustom);
  let buffer = fileBuffer || null;
  let sourceUrl = '';
  let sourceSite = 'User Upload';
  let license = 'User Upload';

  if (buffer) {
    if (buffer.length > MAX_SCENT_IMAGE_BYTES) {
      const err = new Error('Image exceeds 8MB limit.');
      err.status = 400;
      throw err;
    }
  } else if (imageUrl && String(imageUrl).trim()) {
    const downloaded = await downloadRemoteImage(String(imageUrl).trim());
    buffer = downloaded.buffer;
    sourceUrl = downloaded.finalUrl;
    sourceSite = new URL(downloaded.finalUrl).hostname;
    license = 'User Provided URL';
  } else {
    const err = new Error('Provide either an uploaded image file or a valid http(s) imageUrl.');
    err.status = 400;
    throw err;
  }

  const otherImages = currentImages.filter((_, idx) => idx !== replaceIdx);
  const existingHashes = otherImages.map((img) => img.sha256).filter(Boolean);
  const labelCount = otherImages.filter((img) => img.label === safeLabel).length;
  const nextIndex = replaceIdx >= 0 ? replaceIdx + 1 : labelCount + 1;
  const targetOrder = replaceIdx >= 0 ? currentImages[replaceIdx].order ?? replaceIdx : currentImages.length;

  const processed = await processAndStoreScentImage({
    buffer,
    slug,
    label: safeLabel,
    index: nextIndex,
    imageId: replaceIdx >= 0 ? currentImages[replaceIdx].id : '',
    isPrivate,
    userId,
    enforceMinSize: false,
    sourceUrl,
    sourceSite,
    license,
    caption,
    order: targetOrder,
    existingHashes,
  });

  if (replaceIdx >= 0) {
    const oldImg = currentImages[replaceIdx];
    await removeStoredImageFiles(oldImg, {
      isPrivate,
      userId: isPrivate ? item.createdByUserId : userId,
      slug,
    });
    const nextList = currentImages.map((img, idx) => (idx === replaceIdx ? processed : img));
    const updated = await ScentItem.findOneAndUpdate(
      { _id: item._id },
      { $set: { images: nextList } },
      { new: true }
    ).lean();
    const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
    return hydrateItemForResponse(updated, shelf);
  }

  const updated = await ScentItem.findOneAndUpdate(
    { _id: item._id },
    { $push: { images: processed } },
    { new: true }
  ).lean();
  const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
  return hydrateItemForResponse(updated, shelf);
}

/**
 * Updates label (in_carton / out_of_carton / other) or caption for an existing perfume photo.
 */
export async function updateScentImageMeta(userId, slug, imageId, { label, caption }) {
  const item = await ScentItem.findOne({ slug });
  if (!item) return null;
  assertItemWriteAccess(userId, item);

  const currentImages = Array.isArray(item.images) ? item.images : [];
  const idx = currentImages.findIndex((img) => img.id === imageId);
  if (idx === -1) {
    const err = new Error('Image not found on this perfume.');
    err.status = 404;
    throw err;
  }

  const target = { ...(currentImages[idx].toObject ? currentImages[idx].toObject() : currentImages[idx]) };
  if (label !== undefined) {
    if (!VALID_IMAGE_LABELS.has(label)) {
      const err = new Error('Invalid image label. Use in_carton, out_of_carton, or other.');
      err.status = 400;
      throw err;
    }
    target.label = label;
  }
  if (caption !== undefined) {
    target.caption = String(caption || '').trim().slice(0, 120);
  }

  const nextList = currentImages.map((img, i) => (i === idx ? target : img));
  const updated = await ScentItem.findOneAndUpdate(
    { _id: item._id },
    { $set: { images: nextList } },
    { new: true }
  ).lean();
  const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
  return hydrateItemForResponse(updated, shelf);
}

/**
 * Reorders images on a perfume according to an explicit list of image IDs.
 */
export async function reorderScentImages(userId, slug, imageIds = []) {
  if (!Array.isArray(imageIds) || imageIds.length === 0) {
    const err = new Error('imageIds array is required.');
    err.status = 400;
    throw err;
  }
  const item = await ScentItem.findOne({ slug });
  if (!item) return null;
  assertItemWriteAccess(userId, item);

  const currentImages = (item.images || []).map((img) => (img.toObject ? img.toObject() : img));
  const byId = new Map(currentImages.map((img) => [img.id, img]));
  const reordered = [];
  const seen = new Set();

  for (const id of imageIds) {
    const match = byId.get(id);
    if (match && !seen.has(id)) {
      seen.add(id);
      reordered.push({ ...match, order: reordered.length });
    }
  }
  for (const img of currentImages) {
    if (!seen.has(img.id)) {
      reordered.push({ ...img, order: reordered.length });
    }
  }

  const updated = await ScentItem.findOneAndUpdate(
    { _id: item._id },
    { $set: { images: reordered } },
    { new: true }
  ).lean();
  const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
  return hydrateItemForResponse(updated, shelf);
}

/**
 * Deletes an image from a perfume and unlinks all generated WebP/JPEG files.
 */
export async function deleteScentImage(userId, slug, imageId) {
  const item = await ScentItem.findOne({ slug });
  if (!item) return null;
  assertItemWriteAccess(userId, item);

  const target = (item.images || []).find((img) => img.id === imageId);
  if (!target) {
    const err = new Error('Image not found on this perfume.');
    err.status = 404;
    throw err;
  }

  const isPrivate = Boolean(item.isCustom);
  await removeStoredImageFiles(target, {
    isPrivate,
    userId: isPrivate ? item.createdByUserId : userId,
    slug,
  });

  const remaining = (item.images || [])
    .filter((img) => img.id !== imageId)
    .map((img, i) => ({ ...(img.toObject ? img.toObject() : img), order: i }));

  const updated = await ScentItem.findOneAndUpdate(
    { _id: item._id },
    { $set: { images: remaining } },
    { new: true }
  ).lean();
  const shelf = await UserScentShelf.findOne({ userId, scentSlug: slug }).lean();
  return hydrateItemForResponse(updated, shelf);
}

/**
 * Resolves a stored private uploaded image path only if authorized for the requesting user.
 */
export async function resolveAuthorizedScentImage(userId, rawFilename) {
  const filename = path.basename(String(rawFilename || ''));
  if (!SAFE_MEDIA_FILENAME_RE.test(filename)) return null;

  const suffixRe = new RegExp(`${filename.replace(/\./g, '\\.')}$`);
  const item = await ScentItem.findOne({
    $or: [
      { 'images.filename': filename },
      { 'images.thumbUrl': suffixRe },
      { 'images.cardUrl': suffixRe },
      { 'images.detailUrl': suffixRe },
      { 'images.fallbackUrl': suffixRe },
    ],
  }).lean();

  if (!item) return null;
  if (item.isCustom && String(item.createdByUserId) !== String(userId)) {
    return null;
  }

  const userCandidate = path.join(SCENT_PRIVATE_STORAGE_ROOT, String(userId), filename);
  try {
    await fs.access(userCandidate);
    return userCandidate;
  } catch {
    if (!item.isCustom) {
      const publicCandidate = path.join(SCENT_PUBLIC_MEDIA_ROOT, item.slug, filename);
      try {
        await fs.access(publicCandidate);
        return publicCandidate;
      } catch {
        // continue checking private dirs
      }
      const entries = await fs.readdir(SCENT_PRIVATE_STORAGE_ROOT).catch(() => []);
      for (const dirName of entries) {
        const p = path.join(SCENT_PRIVATE_STORAGE_ROOT, dirName, filename);
        try {
          await fs.access(p);
          return p;
        } catch {
          // continue
        }
      }
    }
    return null;
  }
}

/**
 * Resolves a curated catalog processed image inside uploads/scents/<slug>/<filename>.
 */
export async function resolvePublicScentMedia(rawSlug, rawFilename) {
  const slug = path.basename(String(rawSlug || ''));
  const filename = path.basename(String(rawFilename || ''));
  if (!SAFE_MEDIA_SLUG_RE.test(slug) || !SAFE_MEDIA_FILENAME_RE.test(filename)) {
    return null;
  }
  const fullPath = path.resolve(SCENT_PUBLIC_MEDIA_ROOT, slug, filename);
  if (!fullPath.startsWith(SCENT_PUBLIC_MEDIA_ROOT)) {
    return null;
  }
  try {
    await fs.access(fullPath);
    return fullPath;
  } catch {
    return null;
  }
}

function buildRuleComboSuggestion(first, second, occasion = 'versatile') {
  const heavyFamilies = new Set(['oud_oriental', 'amber_sweet', 'woody_spicy']);
  const firstWeight = (heavyFamilies.has(first.family) ? 3 : 0) + (first.longevityHours || 6) * 0.25;
  const secondWeight = (heavyFamilies.has(second.family) ? 3 : 0) + (second.longevityHours || 6) * 0.25;

  const baseScent = firstWeight >= secondWeight ? first : second;
  const topScent = baseScent.slug === first.slug ? second : first;

  const uniqueNotes = [
    ...new Set([
      ...(topScent.notes?.top || []).slice(0, 2),
      ...(baseScent.notes?.heart || []).slice(0, 2),
      ...(baseScent.notes?.base || []).slice(0, 2),
    ]),
  ];

  const vibeByFamily = {
    'fresh_citrus+woody_spicy': 'Crisp citrus opening gliding into a grounded, woody-spicy trail that handles Lagos heat then AC effortlessly.',
    'fresh_citrus+amber_sweet': 'Bright sparkling citrus lifting a warm, addictive vanilla-amber base without feeling cloying.',
    'fresh_citrus+oud_oriental': 'Clean zesty brightness softening deep smoky oud — refined evening and formal confidence.',
    'aquatic_clean+amber_sweet': 'Breezy clean freshness anchored by cozy amber sweetness for long date-night or campus wear.',
    'oud_oriental+amber_sweet': 'Rich Middle Eastern warmth — resinous depth rounded with sweet amber/vanilla smoothness (best in evenings or cool AC).',
  };

  const pairKeyA = `${topScent.family}+${baseScent.family}`;
  const pairKeyB = `${baseScent.family}+${topScent.family}`;
  const expectedVibe =
    vibeByFamily[pairKeyA] ||
    vibeByFamily[pairKeyB] ||
    `${baseScent.house} ${baseScent.name} provides a steady anchor while ${topScent.house} ${topScent.name} adds lift across the ${occasion} setting.`;

  return {
    title: `${baseScent.name} × ${topScent.name}`,
    firstSlug: baseScent.slug,
    secondSlug: topScent.slug,
    sprayOrder: `Spray 2 sprays of ${baseScent.house} ${baseScent.name} first on chest/neck as your base layer, wait 30 seconds, then mist 1–2 sprays of ${topScent.house} ${topScent.name} over collar/wrists.`,
    ratioTip: baseScent.type === 'oil_attar'
      ? `Dab ${baseScent.name} oil lightly on pulse points first, then mist ${topScent.name} over your shirt.`
      : '2 sprays base + 1–2 sprays top (avoid overspraying in hot sun).',
    expectedVibe,
    blendedNotes: uniqueNotes,
    occasions: [...new Set([...(first.occasions || []), ...(second.occasions || [])])].slice(0, 4),
    climateFit: [...new Set([...(first.climateFit || []), ...(second.climateFit || [])])].slice(0, 3),
    isSuggestion: true,
    source: 'rule',
  };
}

/**
 * Generates a fragrance layering suggestion between two perfumes (curated first, then AI with rule fallback).
 */
export async function suggestScentCombo(userId, { firstSlug, secondSlug, occasion = 'versatile' }) {
  await ensureSeededScentCatalog();
  if (!firstSlug || !secondSlug || firstSlug === secondSlug) {
    const err = new Error('Please choose two distinct perfumes to combine.');
    err.status = 400;
    throw err;
  }

  const items = await ScentItem.find({
    slug: { $in: [firstSlug, secondSlug] },
    ...buildVisibleFilter(userId),
  }).lean();
  const first = items.find((i) => i.slug === firstSlug);
  const second = items.find((i) => i.slug === secondSlug);
  if (!first || !second) {
    const err = new Error('One or both selected perfumes could not be found.');
    err.status = 404;
    throw err;
  }

  const curatedMatch = CURATED_SCENT_COMBOS.find(
    (c) =>
      (c.firstSlug === firstSlug && c.secondSlug === secondSlug) ||
      (c.firstSlug === secondSlug && c.secondSlug === firstSlug)
  );
  if (curatedMatch) {
    return {
      ...curatedMatch,
      firstItem: hydrateItemForResponse(items.find((i) => i.slug === curatedMatch.firstSlug), null),
      secondItem: hydrateItemForResponse(items.find((i) => i.slug === curatedMatch.secondSlug), null),
      isSuggestion: true,
      source: 'curated',
    };
  }

  const ruleFallback = buildRuleComboSuggestion(first, second, occasion);
  const aiResult = await aiGateway.completeWithGracefulFallback({
    feature: 'scent_layering',
    responseFormat: { type: 'json_object' },
    maxTokens: 350,
    messages: [
      {
        role: 'system',
        content:
          'You are a practical fragrance layering assistant for Nigerian climate (Lagos heat/humidity/evening AC). Always frame layering advice as a helpful suggestion, never an absolute rule. Reply ONLY in strict JSON: { "title": string, "firstSlug": string, "secondSlug": string, "sprayOrder": string, "ratioTip": string, "expectedVibe": string, "blendedNotes": string[] }.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          occasion,
          scentA: { slug: first.slug, name: first.name, house: first.house, family: first.family, notes: first.notes, type: first.type },
          scentB: { slug: second.slug, name: second.name, house: second.house, family: second.family, notes: second.notes, type: second.type },
        }),
      },
    ],
    ruleFallbackFn: () => JSON.stringify(ruleFallback),
  });

  let parsed = ruleFallback;
  try {
    const cleaned = String(aiResult.content || '')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
    const json = JSON.parse(cleaned);
    if (json && json.sprayOrder && json.expectedVibe) {
      const validFirst = json.firstSlug === first.slug || json.firstSlug === second.slug ? json.firstSlug : ruleFallback.firstSlug;
      const validSecond = validFirst === first.slug ? second.slug : first.slug;
      parsed = {
        ...ruleFallback,
        title: String(json.title || ruleFallback.title).slice(0, 120),
        firstSlug: validFirst,
        secondSlug: validSecond,
        sprayOrder: String(json.sprayOrder).slice(0, 320),
        ratioTip: String(json.ratioTip || ruleFallback.ratioTip).slice(0, 200),
        expectedVibe: String(json.expectedVibe).slice(0, 320),
        blendedNotes: Array.isArray(json.blendedNotes) && json.blendedNotes.length
          ? json.blendedNotes.map(String).slice(0, 6)
          : ruleFallback.blendedNotes,
        source: aiResult.isFallback ? 'rule' : 'ai',
      };
    }
  } catch {
    parsed = ruleFallback;
  }

  return {
    ...parsed,
    firstItem: hydrateItemForResponse(items.find((i) => i.slug === parsed.firstSlug), null),
    secondItem: hydrateItemForResponse(items.find((i) => i.slug === parsed.secondSlug), null),
    isSuggestion: true,
  };
}

/**
 * Returns full detail for one perfume plus curated & suggested layering partners.
 */
export async function getItemDetailWithPairings(userId, slug) {
  await ensureSeededScentCatalog();
  const item = await ScentItem.findOne({ slug, ...buildVisibleFilter(userId) }).lean();
  if (!item) return null;

  const [shelf, allCatalog] = await Promise.all([
    UserScentShelf.findOne({ userId, scentSlug: slug }).lean(),
    ScentItem.find({ slug: { $ne: slug }, ...buildVisibleFilter(userId) }).lean(),
  ]);

  const bySlug = new Map(allCatalog.map((i) => [i.slug, i]));
  const curatedPairings = CURATED_SCENT_COMBOS.filter(
    (c) => c.firstSlug === slug || c.secondSlug === slug
  )
    .map((c) => {
      const partnerSlug = c.firstSlug === slug ? c.secondSlug : c.firstSlug;
      const partner = bySlug.get(partnerSlug);
      if (!partner) return null;
      return {
        ...c,
        partner: hydrateItemForResponse(partner, null),
      };
    })
    .filter(Boolean);

  const usedPartners = new Set(curatedPairings.map((p) => p.partner.slug));
  const suggestedPairings = [];

  if (curatedPairings.length < 3) {
    const complementary = allCatalog
      .filter((c) => !usedPartners.has(c.slug) && c.family !== item.family)
      .slice(0, 3 - curatedPairings.length);
    for (const partner of complementary) {
      suggestedPairings.push({
        ...buildRuleComboSuggestion(item, partner),
        partner: hydrateItemForResponse(partner, null),
      });
    }
  }

  return {
    item: hydrateItemForResponse(item, shelf),
    curatedPairings,
    suggestedPairings,
  };
}

/**
 * Lists curated combos plus the user's saved layering combinations, hydrated with item info.
 */
export async function listCombos(userId) {
  await ensureSeededScentCatalog();
  const [visibleItems, savedDocs] = await Promise.all([
    ScentItem.find(buildVisibleFilter(userId)).lean(),
    UserScentCombo.find({ userId }).sort({ createdAt: -1 }).lean(),
  ]);
  const bySlug = new Map(visibleItems.map((i) => [i.slug, hydrateItemForResponse(i, null)]));

  const hydrateCombo = (combo) => ({
    ...combo,
    firstItem: bySlug.get(combo.firstSlug) || null,
    secondItem: bySlug.get(combo.secondSlug) || null,
    combinedMinNgn:
      (bySlug.get(combo.firstSlug)?.effectiveMinNgn || 0) +
      (bySlug.get(combo.secondSlug)?.effectiveMinNgn || 0),
  });

  return {
    curated: CURATED_SCENT_COMBOS.map(hydrateCombo).filter((c) => c.firstItem && c.secondItem),
    saved: savedDocs.map(hydrateCombo),
  };
}

/**
 * Saves a layering combo for the authenticated user.
 */
export async function saveCombo(userId, payload = {}) {
  await ensureSeededScentCatalog();
  const { firstSlug, secondSlug } = payload;
  if (!firstSlug || !secondSlug || firstSlug === secondSlug) {
    const err = new Error('Two distinct perfumes are required.');
    err.status = 400;
    throw err;
  }

  const count = await ScentItem.countDocuments({
    slug: { $in: [firstSlug, secondSlug] },
    ...buildVisibleFilter(userId),
  });
  if (count < 2) {
    const err = new Error('Referenced perfumes not found.');
    err.status = 404;
    throw err;
  }

  const doc = await UserScentCombo.create({
    userId,
    title: String(payload.title || `${firstSlug} × ${secondSlug}`).trim().slice(0, 120),
    firstSlug,
    secondSlug,
    sprayOrder: String(payload.sprayOrder || 'Spray base first, wait 30s, then layer second scent.').trim().slice(0, 320),
    ratioTip: String(payload.ratioTip || '').trim().slice(0, 200),
    expectedVibe: String(payload.expectedVibe || 'Custom personal layering blend.').trim().slice(0, 320),
    blendedNotes: Array.isArray(payload.blendedNotes) ? payload.blendedNotes.map(String).slice(0, 8) : [],
    occasions: Array.isArray(payload.occasions) ? payload.occasions.map(String).slice(0, 6) : [],
    climateFit: Array.isArray(payload.climateFit) ? payload.climateFit.map(String).slice(0, 4) : [],
    notes: String(payload.notes || '').trim().slice(0, 300),
    isSuggestion: true,
    source: ['curated', 'ai', 'rule', 'user'].includes(payload.source) ? payload.source : 'user',
  });

  return doc.toObject();
}

/**
 * Deletes a user's saved layering combo (ownership-scoped).
 */
export async function deleteCombo(userId, comboId) {
  const deleted = await UserScentCombo.findOneAndDelete({ _id: comboId, userId }).lean();
  return Boolean(deleted);
}

export { SCENT_TIERS, SCENT_HONESTY_NOTES, CURATED_SCENT_COMBOS };
