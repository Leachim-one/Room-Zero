import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import { encryptTreasuryText, decryptTreasuryText } from './treasuryCrypto.js';
import { NIGERIA_INVESTMENT_OPTIONS } from './treasurySeed.data.js';
import { formatCurrencyAmount, majorToMinor, minorToMajor } from './treasuryMoneyFormatter.js';

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function formatNaira(amount) {
  return formatCurrencyAmount(amount, { currency: 'NGN', fromMinor: false });
}

export function resolveTxKind(tx = {}) {
  if (['expense', 'income', 'investment', 'savings', 'transfer'].includes(tx.kind)) {
    return tx.kind;
  }
  if (tx.direction === 'income' || /^income$/i.test(String(tx.category || ''))) {
    return 'income';
  }
  if (/^investments?$/i.test(String(tx.category || ''))) {
    return 'investment';
  }
  if (/^savings?$/i.test(String(tx.category || ''))) {
    return 'savings';
  }
  if (tx.direction === 'transfer' || /^transfer$/i.test(String(tx.category || ''))) {
    return 'transfer';
  }
  return 'expense';
}

export function getRemainingDaysInLocalMonth(todayKey = '2026-12-01') {
  const m = String(todayKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 1;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Math.max(1, daysInMonth - day + 1);
}

export function computeGoalNeededPerMonth(goal = {}, todayKey = null) {
  const targetMinor = majorToMinor(goal.target || 0);
  const currentMinor = majorToMinor(goal.current || 0);
  const remainingMinor = Math.max(0, targetMinor - currentMinor);
  if (remainingMinor === 0 || !goal.targetDate || !todayKey) {
    return { remainingMinor, monthsLeft: null, neededPerMonthMinor: null, neededPerMonth: null };
  }
  const tMatch = String(goal.targetDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const cMatch = String(todayKey).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!tMatch || !cMatch) {
    return { remainingMinor, monthsLeft: null, neededPerMonthMinor: null, neededPerMonth: null };
  }
  const tMonths = Number(tMatch[1]) * 12 + Number(tMatch[2]);
  const cMonths = Number(cMatch[1]) * 12 + Number(cMatch[2]);
  const diffDays =
    Math.round(
      (Date.UTC(Number(tMatch[1]), Number(tMatch[2]) - 1, Number(tMatch[3])) -
        Date.UTC(Number(cMatch[1]), Number(cMatch[2]) - 1, Number(cMatch[3]))) /
        86400000
    );
  const monthsLeft = Math.max(1, Math.max(tMonths - cMonths + (Number(tMatch[3]) >= Number(cMatch[3]) ? 0 : 0), Math.ceil(diffDays / 30)));
  const neededPerMonthMinor = Math.ceil(remainingMinor / monthsLeft);
  return {
    remainingMinor,
    monthsLeft,
    neededPerMonthMinor,
    neededPerMonth: minorToMajor(neededPerMonthMinor),
  };
}

/**
 * Exact integer minor-unit computation across types (expense, income, investment, savings, transfer).
 * Semantics:
 * - Earned (totalIncome): sum of income entries.
 * - Spent (totalExpense): sum of expense entries (+ savings ONLY when legacy savingsCountsAsSpending=true).
 * - Invested (totalInvested): sum of investment transfers/entries.
 * - Saved (totalSaved): sum of savings transfers/entries.
 * - Unallocated (unallocated, legacy alias leftToUse): Earned - Spent - Invested - Saved.
 * - Transfers (transfer): neutral internal moves between accounts (not counted in flow metrics).
 * - Category totals (`byCategory`) and budget usage strictly count ONLY `type === 'expense'`.
 */
export function computeTreasuryMetrics(
  transactions = [],
  budgets = [],
  { savingsCountsAsSpending = false, todayKey = null } = {}
) {
  let incomeMinor = 0;
  let expenseMinor = 0;
  let savedMinor = 0;
  let investedMinor = 0;
  let transferMinor = 0;
  let goodDeedsMinor = 0;

  const byCategoryMinor = {};
  const byKindMinor = { expense: 0, income: 0, investment: 0, savings: 0, transfer: 0 };
  const byForWhomMinor = { myself: 0, girlfriend: 0, family: 0, others: 0 };
  const byRecipientMinor = {
    me: 0,
    girlfriend: 0,
    others: 0,
    responsibilities: 0,
    general: 0,
  };

  for (const tx of transactions) {
    const rawMinor =
      Number.isInteger(tx.amountMinor) && tx.amountMinor >= 0
        ? tx.amountMinor
        : majorToMinor(tx.amount || 0);
    const minor = Math.max(0, rawMinor);
    const kind = resolveTxKind(tx);
    const cat =
      tx.category ||
      (kind === 'income'
        ? 'Income'
        : kind === 'investment'
        ? 'Investments'
        : kind === 'savings'
        ? 'Savings'
        : kind === 'transfer'
        ? 'Transfer'
        : 'Uncategorized');
    const rec = tx.recipient || 'me';
    const fw = tx.forWhom || '';

    byKindMinor[kind] = (byKindMinor[kind] || 0) + minor;

    if (kind === 'income') {
      incomeMinor += minor;
    } else if (kind === 'investment') {
      investedMinor += minor;
    } else if (kind === 'savings') {
      savedMinor += minor;
      if (savingsCountsAsSpending) {
        expenseMinor += minor;
      }
    } else if (kind === 'transfer') {
      transferMinor += minor;
    } else {
      expenseMinor += minor;
      // Strict separation: ONLY type='expense' entries enter byCategory and expense totals
      byCategoryMinor[cat] = (byCategoryMinor[cat] || 0) + minor;
      if (byRecipientMinor[rec] !== undefined) {
        byRecipientMinor[rec] += minor;
      } else {
        byRecipientMinor.general += minor;
      }
      if (fw && byForWhomMinor[fw] !== undefined) {
        byForWhomMinor[fw] += minor;
      }
      if (/good\s*deeds/i.test(cat)) {
        goodDeedsMinor += minor;
      }
    }
  }

  const savingsAndInvestmentMinor = savedMinor + investedMinor;
  const consumptionMinor = savingsCountsAsSpending
    ? Math.max(0, expenseMinor - savedMinor)
    : expenseMinor;
  const unallocatedMinor =
    incomeMinor - expenseMinor - investedMinor - (savingsCountsAsSpending ? 0 : savedMinor);
  const netCashflowMinor = incomeMinor - expenseMinor;

  const byCategory = {};
  for (const [k, v] of Object.entries(byCategoryMinor)) {
    byCategory[k] = minorToMajor(v);
  }
  const byForWhom = {};
  for (const [k, v] of Object.entries(byForWhomMinor)) {
    byForWhom[k] = minorToMajor(v);
  }
  const byRecipient = {};
  for (const [k, v] of Object.entries(byRecipientMinor)) {
    byRecipient[k] = minorToMajor(v);
  }
  const byKind = {
    expense: minorToMajor(byKindMinor.expense),
    income: minorToMajor(byKindMinor.income),
    investment: minorToMajor(byKindMinor.investment),
    savings: minorToMajor(byKindMinor.savings),
    transfer: minorToMajor(byKindMinor.transfer),
  };

  const remainingDaysInMonth = getRemainingDaysInLocalMonth(todayKey || '2026-12-01');

  const budgetStatuses = budgets
    .filter((b) => b.active !== false)
    .map((b) => {
      const spentMinor = byCategoryMinor[b.category] || 0;
      const limitMinor = majorToMinor(b.limit || 0);
      const remainingMinor = Math.max(0, limitMinor - spentMinor);
      const overByMinor = Math.max(0, spentMinor - limitMinor);
      const pct = limitMinor > 0 ? Math.round((spentMinor / limitMinor) * 100) : 0;
      const status =
        limitMinor > 0 && spentMinor > limitMinor
          ? 'over_limit'
          : limitMinor > 0 && pct >= 80
          ? 'near_limit'
          : 'on_track';
      const divDays = b.period === 'weekly' ? 7 : remainingDaysInMonth;
      const remainingPerDayMinor = Math.floor(remainingMinor / Math.max(1, divDays));

      return {
        id: String(b._id || b.id || ''),
        category: b.category,
        period: b.period,
        limit: minorToMajor(limitMinor),
        limitMinor,
        spent: minorToMajor(spentMinor),
        spentMinor,
        remaining: minorToMajor(remainingMinor),
        remainingMinor,
        remainingPerDay: minorToMajor(remainingPerDayMinor),
        remainingPerDayMinor,
        overBy: minorToMajor(overByMinor),
        overByMinor,
        pct,
        status,
        nearLimit: status === 'near_limit',
        overLimit: status === 'over_limit',
        envelopeMode: Boolean(b.envelopeMode),
        waitRule24h: Boolean(b.waitRule24h),
      };
    });

  const totalIncome = minorToMajor(incomeMinor);
  const investedPctOfIncome =
    incomeMinor > 0
      ? Number(((investedMinor / incomeMinor) * 100).toFixed(1))
      : investedMinor > 0
      ? null
      : 0;
  const savedPctOfIncome =
    incomeMinor > 0
      ? Number(((savedMinor / incomeMinor) * 100).toFixed(1))
      : savedMinor > 0
      ? null
      : 0;
  const setAsidePctOfIncome =
    incomeMinor > 0
      ? Number(((savingsAndInvestmentMinor / incomeMinor) * 100).toFixed(1))
      : savingsAndInvestmentMinor > 0
      ? null
      : 0;

  const investedHigh =
    (investedPctOfIncome !== null && investedPctOfIncome > 70) ||
    (incomeMinor === 0 && investedMinor > 0);
  const savedHigh =
    (savedPctOfIncome !== null && savedPctOfIncome > 70) ||
    (incomeMinor === 0 && savedMinor > 0);
  const setAsideExceedsIncome =
    (setAsidePctOfIncome !== null && setAsidePctOfIncome > 100) ||
    (incomeMinor === 0 && savingsAndInvestmentMinor > 0);

  const warnings = [];
  if (setAsideExceedsIncome) {
    warnings.push(
      incomeMinor > 0
        ? `Set aside (${setAsidePctOfIncome}%) exceeds 100% of logged income — verify misclassified entries or prior-month reserves.`
        : 'Savings or investments logged with ₦0 income in this period.'
    );
  } else {
    if (investedHigh) {
      warnings.push(`Invested is ${investedPctOfIncome}% of logged income (above 70%).`);
    }
    if (savedHigh) {
      warnings.push(`Saved is ${savedPctOfIncome}% of logged income (above 70%).`);
    }
  }

  const ratioFlags = {
    investedPctOfIncome,
    savedPctOfIncome,
    setAsidePctOfIncome,
    investedHigh,
    savedHigh,
    setAsideExceedsIncome,
    unusual: setAsideExceedsIncome || investedHigh || savedHigh,
    warnings,
  };

  // Cap headline savingsRatePct safely? Keep exact math in ratioFlags.setAsidePctOfIncome and guard narrative insights.
  const savingsRatePct =
    incomeMinor > 0
      ? Number(((savingsAndInvestmentMinor / incomeMinor) * 100).toFixed(1))
      : 0;

  return {
    transactionCount: transactions.length,
    totalIncome,
    incomeMinor,
    totalExpense: minorToMajor(expenseMinor),
    expenseMinor,
    consumptionSpend: minorToMajor(consumptionMinor),
    totalSaved: minorToMajor(savedMinor),
    savedMinor,
    totalInvested: minorToMajor(investedMinor),
    investedMinor,
    totalTransfer: minorToMajor(transferMinor),
    transferMinor,
    savingsAndInvestmentTotal: minorToMajor(savingsAndInvestmentMinor),
    savingsAndInvestmentMinor,
    unallocated: minorToMajor(unallocatedMinor),
    unallocatedMinor,
    leftToUse: minorToMajor(unallocatedMinor),
    leftToUseMinor: unallocatedMinor,
    totalGoodDeeds: minorToMajor(goodDeedsMinor),
    netCashflow: minorToMajor(netCashflowMinor),
    savingsRatePct,
    ratioFlags,
    formulas: {
      earned: 'Earned = sum of income',
      spent: 'Spent = sum of expenses',
      invested: 'Invested = sum of investment transfers',
      saved: 'Saved = sum of transfers into Savings accounts',
      unallocated: 'Unallocated = Earned − Spent − Invested − Saved',
    },
    byKind,
    byKindMinor,
    byCategory,
    byCategoryMinor,
    byForWhom,
    byForWhomMinor,
    byRecipient,
    byRecipientMinor,
    budgetStatuses,
    remainingDaysInMonth,
  };
}

/**
 * Checks whether advice on a topic was previously given >= 14 days ago without being followed.
 */
export function shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs = [], nowMs = Date.now()) {
  const matching = (priorAdviceLogs || [])
    .filter((log) => log.topicKey === topicKey)
    .sort((a, b) => new Date(a.createdAt || a.date).getTime() - new Date(b.createdAt || b.date).getTime());

  if (matching.length === 0) return false;
  if (matching.some((l) => Boolean(l.followedAt))) return false;

  const oldestMs = new Date(matching[0].createdAt || `${matching[0].date}T00:00:00Z`).getTime();
  return Number.isFinite(oldestMs) && nowMs - oldestMs >= FOURTEEN_DAYS_MS;
}

/**
 * Builds daily, weekly, and monthly chart series strictly from decrypted transactions.
 */
export function buildTrendSeries(transactions = [], { todayKey = '2026-12-01', savingsCountsAsSpending = false } = {}) {
  const dailyMap = new Map();
  const weeklyMap = new Map();
  const monthlyMap = new Map();

  for (const tx of transactions) {
    if (!tx.date) continue;
    const minor = Number.isInteger(tx.amountMinor) ? tx.amountMinor : majorToMinor(tx.amount || 0);
    const kind = resolveTxKind(tx);
    const dayKey = tx.date;
    const monthKey = dayKey.slice(0, 7);

    // ISO-like Monday week bucket from UTC date of YYYY-MM-DD
    const [y, m, d] = dayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = (dt.getUTCDay() + 6) % 7;
    const weekStart = new Date(dt.getTime() - dow * 86400000).toISOString().slice(0, 10);

    const accum = (map, key) => {
      if (!map.has(key)) {
        map.set(key, { key, expenseMinor: 0, incomeMinor: 0, investmentMinor: 0, savingsMinor: 0 });
      }
      const b = map.get(key);
      if (kind === 'income') b.incomeMinor += minor;
      else if (kind === 'investment') b.investmentMinor += minor;
      else if (kind === 'savings') {
        b.savingsMinor += minor;
        if (savingsCountsAsSpending) b.expenseMinor += minor;
      } else b.expenseMinor += minor;
    };

    accum(dailyMap, dayKey);
    accum(weeklyMap, weekStart);
    accum(monthlyMap, monthKey);
  }

  const finalize = (arr) =>
    arr
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((r) => ({
        key: r.key,
        expense: minorToMajor(r.expenseMinor),
        income: minorToMajor(r.incomeMinor),
        investment: minorToMajor(r.investmentMinor),
        savings: minorToMajor(r.savingsMinor),
      }));

  return {
    daily: finalize([...dailyMap.values()]).slice(-14),
    weekly: finalize([...weeklyMap.values()]).slice(-8),
    monthly: finalize([...monthlyMap.values()]).slice(-6),
    todayKey,
  };
}

/**
 * Generates warm, factual, dash-free insights grounded strictly in real DB numbers.
 */
export function buildGroundedAdviceCards({
  monthMetrics,
  weekMetrics,
  prevMonthMetrics = null,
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
      title: 'Clean Slate: Your Real Numbers Start Here',
      body: 'No transactions are logged this month yet. Add one entry via Quick Log or /finance so your insights stay 100% grounded in real records.',
      alternative: 'Start by logging your next meal, transport fare, or inflow so your daily baseline takes shape naturally.',
    });
    return cards;
  }

  // 1. Month-over-month spend comparison
  if (prevMonthMetrics && prevMonthMetrics.expenseMinor > 0 && monthMetrics.expenseMinor > 0) {
    const diffMinor = monthMetrics.expenseMinor - prevMonthMetrics.expenseMinor;
    const pctChange = Math.round((diffMinor / prevMonthMetrics.expenseMinor) * 100);
    cards.push({
      topicKey: 'month_over_month',
      kind: 'insight',
      strategyTier: 'gentle',
      title: `Month Spend Pace: ${pctChange >= 0 ? `${pctChange}% higher` : `${Math.abs(pctChange)}% lower`} than last month`,
      body: `This month's expenses stand at ${formatNaira(monthMetrics.totalExpense)} compared to ${formatNaira(prevMonthMetrics.totalExpense)} across last month.`,
      alternative:
        diffMinor > 0
          ? 'Review the top one or two categories below to decide whether that rise was intentional or worth trimming.'
          : 'You are pacing leaner than last month. Consider routing part of the difference toward Investments or a Family goal.',
    });
  }

  // 2. Savings & Good Deeds positive framing
  if (monthMetrics.savedMinor > 0 || monthMetrics.investedMinor > 0 || monthMetrics.totalGoodDeeds > 0) {
    cards.push({
      topicKey: 'positive_allocation',
      kind: 'insight',
      strategyTier: 'gentle',
      title: 'Positive Allocation: Savings, Investments, and Good Deeds',
      body: `You set aside ${formatNaira(monthMetrics.totalSaved)} in Savings, allocated ${formatNaira(monthMetrics.totalInvested)} to Investments, and gave ${formatNaira(monthMetrics.totalGoodDeeds)} in Good deeds this month.`,
      alternative: 'Keeping generosity and long-term wealth building visible separately from everyday consumption protects both priorities.',
    });
  }

  // 3. Partner generosity review (warm, zero shame)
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
        : 'Generosity to Your Partner: Seen Clearly, Zero Guilt',
      body: firmer && overBudget
        ? `Being generous to your partner is a good thing, and this month stands at ${formatNaira(gfSpend)} (${formatNaira(overBudget.overBy)} above your ${formatNaira(overBudget.limit)} plan).`
        : `Showing up for your girlfriend is meaningful. This month totals ${formatNaira(gfSpend)} in Girlfriend (${formatNaira(weekMetrics.byCategory['Girlfriend'] || 0)} this week).`,
      alternative: firmer && overBudget
        ? `Set a clear monthly Girlfriend Envelope of ${formatNaira(overBudget.limit)} and apply a 24-hour pause before unplanned extras.`
        : 'Keep a planned date budget so treating her stays joyful alongside your savings goals.',
    });
  }

  // 4. Top discretionary spending insight (Food and drink / Myself)
  const myselfSpend = monthMetrics.byCategory['Myself'] || 0;
  const foodSpend = (monthMetrics.byCategory['Food and drink'] || 0) + (monthMetrics.byCategory['Food and transport'] || 0);
  const topDiscretionary =
    myselfSpend >= foodSpend && myselfSpend > 0
      ? { name: 'Myself', total: myselfSpend, week: weekMetrics.byCategory['Myself'] || 0 }
      : foodSpend > 0
      ? {
          name: 'Food and drink',
          total: foodSpend,
          week: (weekMetrics.byCategory['Food and drink'] || 0) + (weekMetrics.byCategory['Food and transport'] || 0),
        }
      : null;

  if (topDiscretionary) {
    const topicKey = `category:${topDiscretionary.name}`;
    const firmer = shouldEscalateToFirmerStrategy(topicKey, priorAdviceLogs, nowMs);
    const matchedBudget = monthMetrics.budgetStatuses.find((b) => b.category === topDiscretionary.name);
    const isOver = matchedBudget?.overLimit;

    cards.push({
      topicKey,
      kind: firmer && isOver ? 'firmer_strategy' : 'insight',
      strategyTier: firmer && isOver ? 'firmer' : 'gentle',
      title: `${topDiscretionary.name}: Plain-Naira View`,
      body: `${topDiscretionary.name} totals ${formatNaira(topDiscretionary.total)} this month (${formatNaira(topDiscretionary.week)} over the last 7 days).`,
      alternative:
        topDiscretionary.name === 'Food and drink'
          ? 'Prep one staple meal or carry water before commuting so daily food stays relaxed without overspending.'
          : 'Pick one weekly personal treat figure up front so unplanned buys stay easy to spot.',
    });
  }

  // 5. Savings policy pacing against earned income (with impossible >100% / >70% guardrails)
  if (monthMetrics.totalIncome > 0 || monthMetrics.ratioFlags?.setAsideExceedsIncome) {
    const targetPct = Number(savingsPolicy.savingsRatePct ?? 25);
    const targetSaveNaira = Math.round((monthMetrics.totalIncome * targetPct) / 100);
    const actualSaved = monthMetrics.savingsAndInvestmentTotal;
    const gap = Math.max(0, targetSaveNaira - actualSaved);
    const flags = monthMetrics.ratioFlags || {};

    if (flags.setAsideExceedsIncome) {
      const pctText =
        flags.setAsidePctOfIncome !== null ? `${flags.setAsidePctOfIncome}%` : 'over 100%';
      cards.push({
        topicKey: 'savings_policy_unusual',
        kind: 'savings_policy',
        strategyTier: 'firmer',
        title: `Unusual Set-Aside Ratio (${pctText} of Income)`,
        body:
          monthMetrics.totalIncome > 0
            ? `Saved (${formatNaira(monthMetrics.totalSaved)}) + Invested (${formatNaira(monthMetrics.totalInvested)}) = ${formatNaira(actualSaved)}, which exceeds logged Earned (${formatNaira(monthMetrics.totalIncome)}) this month.`
            : `You logged ${formatNaira(actualSaved)} in Savings/Investments with ₦0 income recorded this month.`,
        alternative:
          'Check "Review entries" in Ledger & Capture in case an income or expense entry was misclassified as Savings, or confirm if this funded from prior-month balances.',
      });
    } else {
      const highRatioNote =
        flags.investedHigh || flags.savedHigh
          ? ` Note: ${(flags.warnings || []).join(' ')}`
          : '';
      cards.push({
        topicKey: 'savings_policy',
        kind: 'savings_policy',
        strategyTier: 'gentle',
        title:
          gap === 0
            ? `Savings Policy On Track (${monthMetrics.savingsRatePct}% Set Aside)`
            : `Savings Policy: ${targetPct}% Target From ${formatNaira(monthMetrics.totalIncome)} Earned`,
        body:
          (gap === 0
            ? `You earned ${formatNaira(monthMetrics.totalIncome)} and set aside ${formatNaira(actualSaved)} (${monthMetrics.savingsRatePct}%), hitting your ${targetPct}% target.`
            : `From ${formatNaira(monthMetrics.totalIncome)} earned this month, a ${targetPct}% reserve is ${formatNaira(targetSaveNaira)}. You have ${formatNaira(actualSaved)} in Savings and Investments (${formatNaira(gap)} remaining to target).`) +
          highRatioNote,
        alternative: `Remember: ${NIGERIA_INVESTMENT_OPTIONS.disclaimer}`,
      });
    }
  }

  return cards.slice(0, 5);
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
    return `Nightly Treasury check (${dateKey}): No entries logged today. Month spent so far: ${formatNaira(monthMetrics.totalExpense)} | Month earned: ${formatNaira(monthMetrics.totalIncome)}.`;
  }
  const topCat = Object.entries(todayMetrics.byCategory)
    .filter(([k]) => k !== 'Income')
    .sort((a, b) => b[1] - a[1])[0];

  return (
    `Nightly Treasury Summary (${dateKey}):\n` +
    `• Today spent: ${formatNaira(todayMetrics.totalExpense)} across ${todayMetrics.transactionCount} entr${todayMetrics.transactionCount === 1 ? 'y' : 'ies'}\n` +
    (todayMetrics.totalIncome > 0 ? `• Today earned: ${formatNaira(todayMetrics.totalIncome)}\n` : '') +
    (topCat ? `• Top category today: ${topCat[0]} (${formatNaira(topCat[1])})\n` : '') +
    `• Month spent: ${formatNaira(monthMetrics.totalExpense)} | Month earned: ${formatNaira(monthMetrics.totalIncome)} | Unallocated: ${formatNaira(monthMetrics.unallocated)}`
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
    `• Week spent: ${formatNaira(weekMetrics.totalExpense)} | Week earned: ${formatNaira(weekMetrics.totalIncome)}\n` +
    `• Saved and invested this week: ${formatNaira(weekMetrics.savingsAndInvestmentTotal)} | Good deeds: ${formatNaira(weekMetrics.totalGoodDeeds)}\n` +
    `• By recipient (week): Me ${formatNaira(weekMetrics.byRecipient.me)}, Girlfriend ${formatNaira(weekMetrics.byRecipient.girlfriend)}, Responsibilities ${formatNaira(weekMetrics.byRecipient.responsibilities)}, Others ${formatNaira(weekMetrics.byRecipient.others)}\n` +
    (topCats ? `• Top week categories: ${topCats}\n` : '') +
    `• Month running total: Spent ${formatNaira(monthMetrics.totalExpense)} vs Earned ${formatNaira(monthMetrics.totalIncome)} (Savings rate: ${monthMetrics.savingsRatePct}%)`
  );
}
