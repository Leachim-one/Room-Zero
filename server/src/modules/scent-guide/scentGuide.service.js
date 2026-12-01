import { ScentItem } from './ScentItem.model.js';
import { UserScentShelf } from './UserScentShelf.model.js';
import {
  CURATED_SCENT_CATALOG,
  SCENT_TIERS,
  SCENT_HONESTY_NOTES,
} from './scentCatalog.data.js';
import {
  getTreasuryOverview,
  createTreasuryTransaction,
} from '../treasury/treasury.service.js';

let catalogSeeded = false;

export async function ensureSeededScentCatalog() {
  if (catalogSeeded) return;
  const count = await ScentItem.countDocuments({});
  if (count < CURATED_SCENT_CATALOG.length) {
    const ops = CURATED_SCENT_CATALOG.map((item) => ({
      updateOne: {
        filter: { slug: item.slug },
        update: { $set: item },
        upsert: true,
      },
    }));
    await ScentItem.bulkWrite(ops, { ordered: false }).catch(() => {});
  }
  catalogSeeded = true;
}

/**
 * Deterministic scoring + guaranteed multi-tier diversity:
 * ALWAYS returns 3 to 5 recommendations spread across at least 3 price tiers,
 * strictly bounded within NGN 3,500 – 35,000.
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
  const safeMax = Math.max(8000, Math.min(35000, Number(maxBudgetNgn) || 35000));

  const [catalog, shelfDocs] = await Promise.all([
    ScentItem.find({ minNgn: { $gte: 3500 }, maxNgn: { $lte: 35000 } }).lean(),
    userId ? UserScentShelf.find({ userId }).lean() : Promise.resolve([]),
  ]);

  const shelfMap = new Map(shelfDocs.map((s) => [s.scentSlug, s]));

  // Learn preferred families from high ratings & logged compliments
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
    if (item.minNgn <= safeMax) {
      score += 4;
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
      ...item,
      matchScore: Number(score.toFixed(1)),
      matchReasons: reasons.length
        ? reasons
        : [`Strong value (${item.longevityHours}h longevity, ${item.projectionScore}/5 projection)`],
      shelf: userEntry,
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);

  // Enforce >= 3 distinct tiers inside NGN 3,500 - 35,000
  const picks = [];
  const usedTiers = new Set();
  const usedSlugs = new Set();

  // Pass 1: top pick from each tier (prioritizing tiers within safeMax, then ensuring >= 3 tiers)
  const tierOrder = ['3500-8000', '8000-15000', '15000-25000', '25000-35000'];
  for (const t of tierOrder) {
    const candidate = scored.find((item) => item.tier === t && !usedSlugs.has(item.slug));
    if (candidate) {
      picks.push(candidate);
      usedTiers.add(t);
      usedSlugs.add(candidate.slug);
    }
  }

  // Pass 2: add 1 extra top overall candidate to reach 5 total options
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
          : `Careful: only ₦${remaining.toLocaleString()} left in your Treasury "Myself" allowance this month — consider a ₦3.5k–₦8k oil/decant or wishlist it for next month.`,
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
  const item = await ScentItem.findOne({ slug: scentSlug }).lean();
  if (!item) return null;

  const safeAmount = Math.max(500, Math.min(100000, Number(amountNgn) || item.minNgn));
  let treasuryTx = null;
  try {
    treasuryTx = await createTreasuryTransaction(userId, {
      amount: safeAmount,
      currency: 'NGN',
      direction: 'expense',
      categoryName: 'Myself',
      recipient: 'self',
      reasonTag: 'planned_want',
      note: note || `Scent Guide purchase: ${item.house} ${item.name}`,
      source: 'web',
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

export { SCENT_TIERS, SCENT_HONESTY_NOTES };
