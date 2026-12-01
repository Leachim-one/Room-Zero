import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import {
  encryptTreasuryText,
  decryptTreasuryText,
} from './treasuryCrypto.js';
import { NIGERIA_INVESTMENT_OPTIONS } from './treasurySeed.data.js';

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function formatNaira(amount) {
  const n = Math.round(Number(amount || 0));
  return `₦${n.toLocaleString('en-US')}`;
}

/**
 * Computes exact totals strictly from decrypted transactions (single source of truth).
 * NEVER invents or estimates numbers.
 */
export function computeTreasuryMetrics(transactions = [], budgets = []) {
  let totalIncome = 0;
  let totalExpense = 0;
  let totalSaved = 0;
  let totalInvested = 0;
  let totalGoodDeeds = 0;

  const byCategory = {};
  const byRecipient = {
    me: 0,
    girlfriend: 0,
    others: 0,
    responsibilities: 0,
    general: 0,
  };

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amount || 0));
    const cat = tx.category || 'Myself';
    const rec = tx.recipient || 'me';

    if (tx.direction === 'income') {
      totalIncome += amt;
      byCategory[cat] = (byCategory[cat] || 0) + amt;
    } else if (tx.direction === 'expense') {
      totalExpense += amt;
      byCategory[cat] = (byCategory[cat] || 0) + amt;
      if (byRecipient[rec] !== undefined) {
        byRecipient[rec] += amt;
      } else {
        byRecipient.general += amt;
      }

      if (cat === 'Savings') totalSaved += amt;
      if (cat === 'Investment') totalInvested += amt;
      if (cat === 'Good deeds') totalGoodDeeds += amt;
    } else if (tx.direction === 'transfer') {
      if (cat === 'Savings') totalSaved += amt;
      if (cat === 'Investment') totalInvested += amt;
      byCategory[cat] = (byCategory[cat] || 0) + amt;
    }
  }

  const savingsAndInvestmentTotal = totalSaved + totalInvested;
  const consumptionSpend = Math.max(0, totalExpense - totalSaved - totalInvested);
  const netCashflow = Math.round((totalIncome - totalExpense) * 100) / 100;
  const savingsRatePct =
    totalIncome > 0
      ? Number(((savingsAndInvestmentTotal / totalIncome) * 100).toFixed(1))
      : 0;

  const budgetStatuses = budgets
    .filter((b) => b.active !== false)
    .map((b) => {
      const spent = byCategory[b.category] || 0;
      const limit = Math.max(0, Number(b.limit || 0));
      const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
      return {
        id: String(b._id || b.id || ''),
        category: b.category,
        period: b.period,
        limit,
        spent,
        remaining: Math.max(0, limit - spent),
        overBy: Math.max(0, spent - limit),
        pct,
        overLimit: limit > 0 && spent > limit,
        envelopeMode: Boolean(b.envelopeMode),
        waitRule24h: Boolean(b.waitRule24h),
      };
    });

  return {
    transactionCount: transactions.length,
    totalIncome,
    totalExpense,
    consumptionSpend,
    totalSaved,
    totalInvested,
    savingsAndInvestmentTotal,
    totalGoodDeeds,
    netCashflow,
    savingsRatePct,
    byCategory,
    byRecipient,
    budgetStatuses,
  };
}

/**
 * Checks whether advice on a topic was previously given >= 14 days ago without being followed.
 * If so, escalates from 'gentle' to 'firmer' (envelope budgets + 24-hour wait rule).
 */
export function shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs = [], nowMs = Date.now()) {
  const matching = (priorAdviceLogs || [])
    .filter((log) => log.topicKey === topicKey)
    .sort((a, b) => new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime());

  if (matching.length === 0) return false;
  const anyFollowed = matching.some((l) => Boolean(l.followedAt));
  if (anyFollowed) return false;

  const oldestMs = new Date(matching[0].createdAt || `${matching[0].date}T00:00:00Z`).getTime();
  return Number.isFinite(oldestMs) && nowMs - oldestMs >= FOURTEEN_DAYS_MS;
}

/**
 * Generates warm, non-judgmental, strictly DB-grounded advice cards.
 * Every single number comes strictly from `metrics` (real database transactions).
 */
export function buildGroundedAdviceCards({
  monthMetrics,
  weekMetrics,
  savingsPolicy = {
    savingsRatePct: 25,
    investmentShareOfSavingsPct: 60,
    goodDeedsShareOfSavingsPct: 20,
  },
  priorAdviceLogs = [],
  nowMs = Date.now(),
}) {
  const cards = [];

  if (monthMetrics.transactionCount === 0) {
    cards.push({
      topicKey: 'getting_started',
      kind: 'insight',
      strategyTier: 'gentle',
      title: 'Clean Slate — Your Real Numbers Start Here',
      body: 'No transactions logged this month yet. Log your next spend or allowance via Quick Add or Telegram (/finance bought data 2000) so insights stay 100% grounded in your real numbers.',
      alternative: 'Try logging just today’s expenses tonight — awareness alone saves money without strict guilt.',
    });
    return cards;
  }

  // 1. Non-judgmental review of cravings / enjoyment / partner generosity (NEVER shame!)
  const gfSpend = monthMetrics.byCategory['Girlfriend'] || 0;
  if (gfSpend > 0) {
    const topicKey = 'category:Girlfriend';
    const firmer = shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs, nowMs);
    const overBudget = monthMetrics.budgetStatuses.find(
      (b) => b.category === 'Girlfriend' && b.overLimit
    );
    cards.push({
      topicKey,
      kind: firmer && overBudget ? 'firmer_strategy' : 'insight',
      strategyTier: firmer && overBudget ? 'firmer' : 'gentle',
      title: firmer && overBudget
        ? 'Firmer Guardrail: Dedicated Girlfriend Envelope'
        : 'Generosity to Your Partner — Seen Clearly, Zero Guilt',
      body: firmer && overBudget
        ? `Being generous to your partner is a good thing, and this month you have spent ${formatNaira(gfSpend)} (${formatNaira(overBudget.overBy)} above your ${formatNaira(overBudget.limit)} limit). Since the gentle nudge has gone unfollowed for two weeks, let us switch strategy instead of repeating the same reminder.`
        : `Being generous and showing up for your girlfriend is normal and good. This month you have spent ${formatNaira(gfSpend)} in Girlfriend (${formatNaira(weekMetrics.byCategory['Girlfriend'] || 0)} this week).`,
      alternative: firmer && overBudget
        ? `Switch Girlfriend to an Envelope Budget of ${formatNaira(overBudget.limit)} moved into a separate sub-wallet at the start of the month, and apply a 24-hour wait rule on unplanned gifts above ${formatNaira(Math.round(overBudget.limit * 0.25))}.`
        : 'Plan one intentional date budget each month (or swap one restaurant meal for a home-cooked evening) so generosity stays joyful and never crowds out your savings target.',
    });
  }

  // 2. Myself / Cravings insight (non-shaming, plain Naira + concrete alternative)
  const myselfSpend = monthMetrics.byCategory['Myself'] || 0;
  const foodSpend = monthMetrics.byCategory['Food and transport'] || 0;
  const topDiscretionary =
    myselfSpend >= foodSpend && myselfSpend > 0
      ? { name: 'Myself', total: myselfSpend, week: weekMetrics.byCategory['Myself'] || 0 }
      : foodSpend > 0
      ? { name: 'Food and transport', total: foodSpend, week: weekMetrics.byCategory['Food and transport'] || 0 }
      : null;

  if (topDiscretionary) {
    const topicKey = `category:${topDiscretionary.name}`;
    const firmer = shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs, nowMs);
    const matchedBudget = monthMetrics.budgetStatuses.find((b) => b.category === topDiscretionary.name);
    const isOver = matchedBudget?.overLimit;

    if (firmer && (isOver || (monthMetrics.totalIncome > 0 && topDiscretionary.total > monthMetrics.totalIncome * 0.35))) {
      cards.push({
        topicKey,
        kind: 'firmer_strategy',
        strategyTier: 'firmer',
        title: `Switch Strategy on ${topDiscretionary.name}: Envelope + 24h Wait Rule`,
        body: `Cravings and comfort spending are completely human, and ${topDiscretionary.name} stands at ${formatNaira(topDiscretionary.total)} this month (${formatNaira(topDiscretionary.week)} this week). Because the gentle note on this category has been open for over two weeks, try structure instead of willpower.`,
        alternative: `Turn on Envelope Mode for ${topDiscretionary.name} (weekly cash/sub-account cap) plus a 24-hour wait rule before any unplanned purchase — most cravings fade after 24 hours, and the ones that stay feel earned.`,
      });
    } else {
      cards.push({
        topicKey,
        kind: 'insight',
        strategyTier: 'gentle',
        title: `${topDiscretionary.name}: Plain-Naira View`,
        body: `Cravings and treating yourself are normal. Right now ${topDiscretionary.name} totals ${formatNaira(topDiscretionary.total)} this month (${formatNaira(topDiscretionary.week)} this week).`,
        alternative:
          topDiscretionary.name === 'Food and transport'
            ? 'Batch-prep 2 simple meals or pack water/snacks before commuting to keep daily food & transport comfortable without feeling deprived.'
            : 'Give yourself a guilt-free weekly "enjoyment allowance" so cravings are planned rather than accidental.',
      });
    }
  }

  // 3. Any over-limit budgets (escalates cleanly if ignored >= 14 days)
  for (const b of monthMetrics.budgetStatuses) {
    if (!b.overLimit) continue;
    const topicKey = `budget:${b.category}`;
    if (cards.some((c) => c.topicKey === `category:${b.category}`)) continue;
    const firmer = shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs, nowMs);
    cards.push({
      topicKey,
      kind: firmer ? 'firmer_strategy' : 'insight',
      strategyTier: firmer ? 'firmer' : 'gentle',
      title: firmer
        ? `Firmer Strategy Needed: ${b.category} Envelope`
        : `${b.category} Is Above Monthly Plan`,
      body: `${b.category} is at ${formatNaira(b.spent)} against your ${formatNaira(b.limit)} ${b.period} plan (${formatNaira(b.overBy)} over).`,
      alternative: firmer
        ? `Enable Envelope Mode and the 24-hour wait rule on ${b.category} so extra buys pause automatically.`
        : `Pause non-urgent ${b.category} spends for the next 3 days or move unused budget from a lower category.`,
    });
  }

  // 4. Savings Policy (percentage of income/allowance -> mostly Investment & Good deeds)
  if (monthMetrics.totalIncome > 0) {
    const targetPct = Number(savingsPolicy.savingsRatePct ?? 25);
    const targetSaveNaira = Math.round((monthMetrics.totalIncome * targetPct) / 100);
    const invSharePct = Number(savingsPolicy.investmentShareOfSavingsPct ?? 60);
    const goodDeedsSharePct = Number(savingsPolicy.goodDeedsShareOfSavingsPct ?? 20);
    const suggestedInvest = Math.round((targetSaveNaira * invSharePct) / 100);
    const suggestedGoodDeeds = Math.round((targetSaveNaira * goodDeedsSharePct) / 100);
    const actualSaved = monthMetrics.savingsAndInvestmentTotal;
    const gap = Math.max(0, targetSaveNaira - actualSaved);
    const topicKey = 'savings_policy';
    const firmer = gap > 0 && shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs, nowMs);

    cards.push({
      topicKey,
      kind: firmer ? 'firmer_strategy' : 'savings_policy',
      strategyTier: firmer ? 'firmer' : 'gentle',
      title:
        gap === 0
          ? `Savings Policy On Track (${monthMetrics.savingsRatePct}% Saved)`
          : firmer
          ? 'Firmer Savings Rule: Pay Savings First On Day 1'
          : `Savings Policy: ${targetPct}% Target From ${formatNaira(monthMetrics.totalIncome)} Income`,
      body:
        gap === 0
          ? `You recorded ${formatNaira(monthMetrics.totalIncome)} in income and set aside ${formatNaira(actualSaved)} (${monthMetrics.savingsRatePct}%), hitting your ${targetPct}% target (${formatNaira(targetSaveNaira)}).`
          : `From ${formatNaira(monthMetrics.totalIncome)} logged income this month, a ${targetPct}% savings target is ${formatNaira(targetSaveNaira)}. You have logged ${formatNaira(actualSaved)} in Savings + Investment so far (${formatNaira(gap)} left to reach target).`,
      alternative:
        `Suggested split of ${formatNaira(targetSaveNaira)}: ${formatNaira(suggestedInvest)} (${invSharePct}%) toward Investment, ${formatNaira(suggestedGoodDeeds)} (${goodDeedsSharePct}%) toward Good deeds, and ${formatNaira(Math.max(0, targetSaveNaira - suggestedInvest - suggestedGoodDeeds))} in liquid emergency savings. (${NIGERIA_INVESTMENT_OPTIONS.disclaimer})`,
    });
  }

  return cards;
}

export async function recordAdviceLogEntry(userId, { date, kind, topicKey, strategyTier = 'gentle', body, alternative = '' }) {
  const saved = await TreasuryAdviceLog.create({
    userId,
    date,
    kind,
    topicKey,
    strategyTier,
    bodyEnc: encryptTreasuryText(body),
    alternativeEnc: encryptTreasuryText(alternative),
  });

  return {
    id: String(saved._id),
    date: saved.date,
    kind: saved.kind,
    topicKey: saved.topicKey,
    strategyTier: saved.strategyTier,
    body,
    alternative,
    acknowledgedAt: saved.acknowledgedAt,
    followedAt: saved.followedAt,
    createdAt: saved.createdAt,
  };
}

export function decryptAdviceLogDoc(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    date: doc.date,
    kind: doc.kind,
    topicKey: doc.topicKey,
    strategyTier: doc.strategyTier,
    body: decryptTreasuryText(doc.bodyEnc),
    alternative: decryptTreasuryText(doc.alternativeEnc),
    acknowledgedAt: doc.acknowledgedAt,
    followedAt: doc.followedAt,
    createdAt: doc.createdAt,
  };
}

export function buildNightlySummaryText(dateKey, todayMetrics, monthMetrics) {
  if (todayMetrics.transactionCount === 0) {
    return `Nightly Treasury check (${dateKey}): No entries logged today. Month spent so far: ${formatNaira(monthMetrics.totalExpense)} | Month income: ${formatNaira(monthMetrics.totalIncome)}.`;
  }
  const topCat = Object.entries(todayMetrics.byCategory)
    .filter(([k]) => k !== 'Income')
    .sort((a, b) => b[1] - a[1])[0];

  return (
    `Nightly Treasury Summary (${dateKey}):\n` +
    `• Today spent: ${formatNaira(todayMetrics.totalExpense)} across ${todayMetrics.transactionCount} entr${todayMetrics.transactionCount === 1 ? 'y' : 'ies'}\n` +
    (todayMetrics.totalIncome > 0 ? `• Today income: ${formatNaira(todayMetrics.totalIncome)}\n` : '') +
    (topCat ? `• Top category today: ${topCat[0]} (${formatNaira(topCat[1])})\n` : '') +
    `• Month total spent: ${formatNaira(monthMetrics.totalExpense)} | Month income: ${formatNaira(monthMetrics.totalIncome)}`
  );
}

export function buildWeeklyReviewText(weekStart, weekEnd, weekMetrics, monthMetrics) {
  const topCats = Object.entries(weekMetrics.byCategory)
    .filter(([k]) => k !== 'Income')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat, amt]) => `${cat}: ${formatNaira(amt)}`)
    .join(', ');

  return (
    `Weekly Treasury Review (${weekStart} to ${weekEnd}):\n` +
    `• Week spent: ${formatNaira(weekMetrics.totalExpense)} | Week income: ${formatNaira(weekMetrics.totalIncome)}\n` +
    `• Saved & invested this week: ${formatNaira(weekMetrics.savingsAndInvestmentTotal)} | Good deeds: ${formatNaira(weekMetrics.totalGoodDeeds)}\n` +
    `• By recipient (week): Me ${formatNaira(weekMetrics.byRecipient.me)}, Girlfriend ${formatNaira(weekMetrics.byRecipient.girlfriend)}, Responsibilities ${formatNaira(weekMetrics.byRecipient.responsibilities)}, Others ${formatNaira(weekMetrics.byRecipient.others)}\n` +
    (topCats ? `• Top week categories: ${topCats}\n` : '') +
    `• Month running total: Spent ${formatNaira(monthMetrics.totalExpense)} vs Income ${formatNaira(monthMetrics.totalIncome)} (Savings rate: ${monthMetrics.savingsRatePct}%)`
  );
}
