import mongoose from 'mongoose';
import { TreasuryAccount } from './TreasuryAccount.model.js';
import {
  TreasuryTransaction,
  TRANSACTION_DIRECTIONS,
  TRANSACTION_RECIPIENTS,
  TRANSACTION_SOURCES,
} from './TreasuryTransaction.model.js';
import { TreasuryCategory } from './TreasuryCategory.model.js';
import { TreasuryBudget } from './TreasuryBudget.model.js';
import { TreasuryGoal } from './TreasuryGoal.model.js';
import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryIncomeQueue } from '../conquest/TreasuryIncomeQueue.model.js';
import {
  DEFAULT_TREASURY_ACCOUNTS,
  DEFAULT_TREASURY_CATEGORIES,
  NIGERIA_INVESTMENT_OPTIONS,
  NIGERIA_BANK_AGGREGATION_RESEARCH,
} from './treasurySeed.data.js';
import {
  encryptTreasuryNumber,
  decryptTreasuryNumber,
  encryptTreasuryText,
  decryptTreasuryText,
  getTreasuryEncryptionStatus,
} from './treasuryCrypto.js';
import {
  computeTreasuryMetrics,
  buildGroundedAdviceCards,
  decryptAdviceLogDoc,
  buildNightlySummaryText,
  buildWeeklyReviewText,
  recordAdviceLogEntry,
} from './treasuryAdvice.service.js';
import { parseBankAlertText, parseFinanceEntryText } from './treasuryParser.js';
import { parseCsvRecords } from '../conquest/csv.util.js';
import { triggerMotivationEvent } from '../motivation/motivationEngine.service.js';
import { User } from '../../models/User.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + deltaDays * 86400000).toISOString().slice(0, 10);
}

export async function getUserTodayKey(userId, now = new Date()) {
  const user = await User.findById(userId).select('timezone').lean();
  const tz = sanitizeTimezone(user?.timezone || env.DEFAULT_TZ || 'Africa/Lagos');
  return getAuthoritativeNow(tz, now).localDate;
}

export function decryptAccountDoc(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    name: doc.name,
    type: doc.type,
    currency: doc.currency || 'NGN',
    balance: decryptTreasuryNumber(doc.balanceEnc),
    isDefault: Boolean(doc.isDefault),
    archived: Boolean(doc.archived),
  };
}

export function decryptTransactionDoc(doc) {
  if (!doc) return null;
  const amount = decryptTreasuryNumber(doc.amountEnc);
  return {
    id: String(doc._id),
    accountId: doc.accountId ? String(doc.accountId) : null,
    date: doc.date,
    amount,
    amountMinor: Math.round(amount * 100),
    currency: doc.currency || 'NGN',
    direction: doc.direction,
    category: doc.category,
    subcategory: doc.subcategory || '',
    recipient: doc.recipient || 'me',
    reasonTag: doc.reasonTag || 'planned',
    note: decryptTreasuryText(doc.noteEnc),
    merchant: decryptTreasuryText(doc.merchantEnc),
    source: doc.source || 'manual',
    confidence: Number(doc.confidence ?? 1),
    needsClarification: Boolean(doc.needsClarification),
    createdAt: doc.createdAt,
  };
}

export function decryptBudgetDoc(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    category: doc.category,
    period: doc.period,
    limit: decryptTreasuryNumber(doc.limitEnc),
    envelopeMode: Boolean(doc.envelopeMode),
    waitRule24h: Boolean(doc.waitRule24h),
    active: doc.active !== false,
  };
}

export function decryptGoalDoc(doc) {
  if (!doc) return null;
  const target = decryptTreasuryNumber(doc.targetEnc);
  const current = decryptTreasuryNumber(doc.currentEnc);
  return {
    id: String(doc._id),
    name: doc.name,
    kind: doc.kind,
    target,
    current,
    progressPct: target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0,
    savingsPctOfIncome: Number(doc.savingsPctOfIncome || 0),
    targetDate: doc.targetDate || null,
    note: decryptTreasuryText(doc.noteEnc),
    status: doc.status || 'active',
  };
}

async function fireMotivationSafe(params) {
  try {
    return await triggerMotivationEvent({
      ...params,
      requestedChannels: ['inApp'],
    });
  } catch {
    return null;
  }
}

/**
 * Idempotently seeds default accounts, categories, and chat/savings-policy state,
 * and absorbs any queued Phase 3 Conquest 'Meta Ads' income rows into encrypted transactions.
 */
export async function ensureUserTreasurySeeded(userId) {
  const [acctCount, catCount, chatState] = await Promise.all([
    TreasuryAccount.countDocuments({ userId }),
    TreasuryCategory.countDocuments({ userId }),
    TreasuryChatState.findOne({ userId }),
  ]);

  if (acctCount === 0) {
    await TreasuryAccount.insertMany(
      DEFAULT_TREASURY_ACCOUNTS.map((a) => ({
        userId,
        name: a.name,
        type: a.type,
        currency: a.currency,
        balanceEnc: encryptTreasuryNumber(a.initialBalance),
        isDefault: a.isDefault,
        archived: false,
      }))
    );
  }

  if (catCount === 0) {
    await TreasuryCategory.bulkWrite(
      DEFAULT_TREASURY_CATEGORIES.map((c) => ({
        updateOne: {
          filter: { userId, slug: c.slug },
          update: {
            $setOnInsert: {
              userId,
              slug: c.slug,
              name: c.name,
              direction: c.direction,
              defaultRecipient: c.defaultRecipient,
              subcategories: c.subcategories,
              isDefault: true,
              sortOrder: c.sortOrder,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  if (!chatState) {
    await TreasuryChatState.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
          savingsRatePct: 25,
          investmentShareOfSavingsPct: 60,
          goodDeedsShareOfSavingsPct: 20,
          nightlySummaryTime: '21:00',
          missingEntriesPromptTime: '20:30',
          maskedTelegramAmounts: false,
          neverSendToAi: false,
          defaultCurrency: 'NGN',
        },
      },
      { upsert: true, new: true }
    );
  }

  // Seed Family Goals connected to P2 Motivation Engine if user has zero goals yet
  const goalCount = await TreasuryGoal.countDocuments({ userId });
  if (goalCount === 0) {
    await TreasuryGoal.insertMany([
      {
        userId,
        name: "Dad's comfort and retirement",
        kind: 'family',
        targetEnc: encryptTreasuryNumber(2000000),
        currentEnc: encryptTreasuryNumber(0),
        savingsPctOfIncome: 10,
        noteEnc: encryptTreasuryText('Step by step so Dad can finally rest.'),
        status: 'active',
      },
      {
        userId,
        name: 'Home and kitchen upgrade',
        kind: 'family',
        targetEnc: encryptTreasuryNumber(500000),
        currentEnc: encryptTreasuryNumber(0),
        savingsPctOfIncome: 5,
        noteEnc: encryptTreasuryText('Fridge, stove, plates, and home comfort.'),
        status: 'active',
      },
      {
        userId,
        name: 'Reliable car fund',
        kind: 'family',
        targetEnc: encryptTreasuryNumber(3500000),
        currentEnc: encryptTreasuryNumber(0),
        savingsPctOfIncome: 10,
        noteEnc: encryptTreasuryText('Retire the old car with a dependable ride.'),
        status: 'active',
      },
    ]);
  }

  await syncQueuedConquestIncome(userId);
}

/**
 * Absorbs queued Phase 3 Conquest 'Meta Ads' payments into encrypted Treasury transactions.
 */
export async function syncQueuedConquestIncome(userId) {
  const queued = await TreasuryIncomeQueue.find({ userId, status: 'queued' }).lean();
  if (queued.length === 0) return { syncedCount: 0 };

  const defaultAcct = await TreasuryAccount.findOne({ userId, isDefault: true }).lean();
  let syncedCount = 0;

  for (const item of queued) {
    const sourceRef = `conquest_queue:${item._id}`;
    const dateKey = item.paidAt
      ? new Date(item.paidAt).toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    try {
      await TreasuryTransaction.findOneAndUpdate(
        { userId, sourceRef },
        {
          $setOnInsert: {
            userId,
            accountId: defaultAcct?._id || null,
            date: dateKey,
            amountEnc: encryptTreasuryNumber(item.nairaAmount),
            direction: 'income',
            category: 'Income',
            subcategory: 'Meta Ads',
            recipient: 'me',
            noteEnc: encryptTreasuryText(item.note || `Meta Ads ${item.paymentKind}: ${item.client}`),
            merchantEnc: encryptTreasuryText(item.client || 'Meta Ads Client'),
            source: 'conquest',
            confidence: 1,
            needsClarification: false,
            sourceRef,
          },
        },
        { upsert: true, new: true }
      );
      await TreasuryIncomeQueue.updateOne({ _id: item._id }, { $set: { status: 'synced' } });
      syncedCount += 1;
    } catch {
      // Idempotent guard if already synced concurrently
    }
  }

  return { syncedCount };
}

export async function createTreasuryTransaction(userId, payload = {}, { now = new Date() } = {}) {
  await ensureUserTreasurySeeded(userId);
  const todayKey = await getUserTodayKey(userId, now);

  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw ApiError.badRequest('A positive transaction amount is required.');
  }

  const dateKey =
    payload.date && DATE_KEY_REGEX.test(payload.date) ? payload.date : todayKey;
  const direction = TRANSACTION_DIRECTIONS.includes(payload.direction)
    ? payload.direction
    : 'expense';
  const category = String(payload.category || (direction === 'income' ? 'Income' : 'Myself')).trim();
  const subcategory = String(payload.subcategory || '').trim();
  const recipient = TRANSACTION_RECIPIENTS.includes(payload.recipient)
    ? payload.recipient
    : category === 'Girlfriend'
    ? 'girlfriend'
    : category === 'Responsibilities'
    ? 'responsibilities'
    : category === 'Others and gifts' || category === 'Good deeds'
    ? 'others'
    : 'me';
  const source = TRANSACTION_SOURCES.includes(payload.source) ? payload.source : 'manual';

  let accountId = payload.accountId || null;
  if (!accountId || !mongoose.isValidObjectId(String(accountId))) {
    const def = await TreasuryAccount.findOne({ userId, isDefault: true }).select('_id').lean();
    accountId = def?._id || null;
  }

  const doc = await TreasuryTransaction.create({
    userId,
    accountId,
    date: dateKey,
    amountEnc: encryptTreasuryNumber(amount),
    currency: payload.currency === 'XOF' ? 'XOF' : 'NGN',
    direction,
    category,
    subcategory,
    recipient,
    reasonTag: payload.reasonTag || 'planned',
    noteEnc: encryptTreasuryText(payload.note || ''),
    merchantEnc: encryptTreasuryText(payload.merchant || ''),
    source,
    confidence: Math.max(0, Math.min(1, Number(payload.confidence ?? 1))),
    needsClarification: Boolean(payload.needsClarification),
  });

  // Wire Motivation Engine triggers (non-blocking; NEVER passes amounts to logs)
  if (category === 'Savings' || category === 'Investment') {
    await fireMotivationSafe({
      userId,
      trigger: 'saving_win',
      module: 'treasury',
    });
  } else if (direction === 'expense') {
    await fireMotivationSafe({
      userId,
      trigger: 'spend_log',
      module: 'treasury',
    });
  }

  return decryptTransactionDoc(doc.toJSON());
}

export async function updateTreasuryTransaction(userId, txId, updates = {}) {
  if (!mongoose.isValidObjectId(String(txId))) {
    throw ApiError.badRequest('Invalid transaction ID.');
  }
  const doc = await TreasuryTransaction.findOne({ _id: txId, userId });
  if (!doc) throw ApiError.notFound('Transaction not found.');

  if (updates.amount !== undefined) {
    const amt = Number(updates.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw ApiError.badRequest('Amount must be positive.');
    }
    doc.amountEnc = encryptTreasuryNumber(amt);
  }
  if (updates.date && DATE_KEY_REGEX.test(updates.date)) doc.date = updates.date;
  if (updates.direction && TRANSACTION_DIRECTIONS.includes(updates.direction)) {
    doc.direction = updates.direction;
  }
  if (typeof updates.category === 'string' && updates.category.trim()) {
    doc.category = updates.category.trim();
  }
  if (typeof updates.subcategory === 'string') {
    doc.subcategory = updates.subcategory.trim();
  }
  if (updates.recipient && TRANSACTION_RECIPIENTS.includes(updates.recipient)) {
    doc.recipient = updates.recipient;
  }
  if (typeof updates.note === 'string') {
    doc.noteEnc = encryptTreasuryText(updates.note.trim());
  }
  if (typeof updates.merchant === 'string') {
    doc.merchantEnc = encryptTreasuryText(updates.merchant.trim());
  }
  if (typeof updates.needsClarification === 'boolean') {
    doc.needsClarification = updates.needsClarification;
  }

  await doc.save();
  return decryptTransactionDoc(doc.toJSON());
}

export async function deleteTreasuryTransaction(userId, txId) {
  if (!mongoose.isValidObjectId(String(txId))) {
    throw ApiError.badRequest('Invalid transaction ID.');
  }
  const deleted = await TreasuryTransaction.findOneAndDelete({ _id: txId, userId });
  if (!deleted) throw ApiError.notFound('Transaction not found.');
  return { deletedId: String(deleted._id) };
}

export async function listTreasuryTransactions(
  userId,
  { from = null, to = null, category = null, recipient = null, direction = null, limit = 250 } = {}
) {
  await ensureUserTreasurySeeded(userId);
  const query = { userId };
  if (from && to && DATE_KEY_REGEX.test(from) && DATE_KEY_REGEX.test(to)) {
    query.date = { $gte: from, $lte: to };
  } else if (from && DATE_KEY_REGEX.test(from)) {
    query.date = { $gte: from };
  } else if (to && DATE_KEY_REGEX.test(to)) {
    query.date = { $lte: to };
  }
  if (category && category !== 'all') query.category = category;
  if (recipient && recipient !== 'all') query.recipient = recipient;
  if (direction && direction !== 'all') query.direction = direction;

  const docs = await TreasuryTransaction.find(query)
    .sort({ date: -1, createdAt: -1 })
    .limit(Math.min(1000, Math.max(1, Number(limit) || 250)))
    .lean();

  return docs.map(decryptTransactionDoc);
}

export async function getTreasuryOverview(
  userId,
  { period = 'month', category = 'all', recipient = 'all', direction = 'all', now = new Date() } = {}
) {
  await ensureUserTreasurySeeded(userId);
  const todayKey = await getUserTodayKey(userId, now);
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  const weekStart = shiftDateKey(todayKey, -6);

  const [
    accountDocs,
    categories,
    budgetDocs,
    goalDocs,
    adviceDocs,
    chatState,
    allRecentDocs,
  ] = await Promise.all([
    TreasuryAccount.find({ userId, archived: { $ne: true } }).sort({ isDefault: -1, name: 1 }).lean(),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1, name: 1 }).lean(),
    TreasuryBudget.find({ userId }).sort({ category: 1 }).lean(),
    TreasuryGoal.find({ userId }).sort({ status: 1, createdAt: -1 }).lean(),
    TreasuryAdviceLog.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    TreasuryChatState.findOne({ userId }).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(600).lean(),
  ]);

  const accounts = accountDocs.map(decryptAccountDoc);
  const budgets = budgetDocs.map(decryptBudgetDoc);
  const goals = goalDocs.map(decryptGoalDoc);
  const adviceLogs = adviceDocs.map(decryptAdviceLogDoc);
  const allTx = allRecentDocs.map(decryptTransactionDoc);

  // Period slices
  const todayTx = allTx.filter((t) => t.date === todayKey);
  const weekTx = allTx.filter((t) => t.date >= weekStart && t.date <= todayKey);
  const monthTx = allTx.filter((t) => t.date >= monthStart && t.date <= todayKey);

  const periodBaseTx =
    period === 'week' ? weekTx : period === 'all' ? allTx : monthTx;

  const filteredTx = periodBaseTx.filter((t) => {
    if (category && category !== 'all' && t.category !== category) return false;
    if (recipient && recipient !== 'all' && t.recipient !== recipient) return false;
    if (direction && direction !== 'all' && t.direction !== direction) return false;
    return true;
  });

  const todayMetrics = computeTreasuryMetrics(todayTx, budgets);
  const weekMetrics = computeTreasuryMetrics(weekTx, budgets);
  const monthMetrics = computeTreasuryMetrics(monthTx, budgets);
  const filteredMetrics = computeTreasuryMetrics(filteredTx, budgets);

  const savingsPolicy = {
    savingsRatePct: chatState?.savingsRatePct ?? 25,
    investmentShareOfSavingsPct: chatState?.investmentShareOfSavingsPct ?? 60,
    goodDeedsShareOfSavingsPct: chatState?.goodDeedsShareOfSavingsPct ?? 20,
    nightlySummaryTime: chatState?.nightlySummaryTime || '21:00',
    missingEntriesPromptTime: chatState?.missingEntriesPromptTime || '20:30',
  };

  const liveAdvice = buildGroundedAdviceCards({
    monthMetrics,
    weekMetrics,
    savingsPolicy,
    priorAdviceLogs: adviceLogs,
    nowMs: now.getTime(),
  });

  return {
    todayKey,
    period,
    weekStart,
    monthStart,
    accounts,
    categories,
    budgets,
    goals,
    transactions: filteredTx,
    metrics: {
      today: todayMetrics,
      week: weekMetrics,
      month: monthMetrics,
      filtered: filteredMetrics,
    },
    savingsPolicy,
    liveAdvice,
    adviceLogs,
    nightlyPreview: buildNightlySummaryText(todayKey, todayMetrics, monthMetrics),
    weeklyPreview: buildWeeklyReviewText(weekStart, todayKey, weekMetrics, monthMetrics),
    investmentOptions: NIGERIA_INVESTMENT_OPTIONS,
    bankAggregationResearch: NIGERIA_BANK_AGGREGATION_RESEARCH,
    encryption: getTreasuryEncryptionStatus(),
  };
}

export async function parseAndOptionallySaveAlert(userId, { text, save = false, date = null } = {}) {
  await ensureUserTreasurySeeded(userId);
  const parsed = parseBankAlertText(text) || parseFinanceEntryText(text);
  if (!parsed) {
    throw ApiError.badRequest(
      'Could not find a valid Naira amount in that text. Include an amount (e.g. "NGN 5,000" or "bought data 2000").'
    );
  }

  if (!save) {
    return { parsed, transaction: null };
  }

  const transaction = await createTreasuryTransaction(userId, {
    amount: parsed.amount,
    direction: parsed.direction,
    category: parsed.category,
    subcategory: parsed.subcategory,
    recipient: parsed.recipient,
    merchant: parsed.merchant,
    note: parsed.note,
    date: date || parsed.date || undefined,
    source: parsed.source || 'parsed',
    confidence: parsed.confidence,
    needsClarification: parsed.needsClarification,
  });

  return { parsed, transaction };
}

export async function upsertTreasuryBudget(userId, payload = {}) {
  await ensureUserTreasurySeeded(userId);
  const limit = Number(payload.limit);
  if (!Number.isFinite(limit) || limit < 0) {
    throw ApiError.badRequest('Budget limit must be zero or positive.');
  }
  const category = String(payload.category || '').trim();
  if (!category) throw ApiError.badRequest('Category is required.');
  const period = payload.period === 'weekly' ? 'weekly' : 'monthly';

  const doc = await TreasuryBudget.findOneAndUpdate(
    { userId, category, period },
    {
      $set: {
        limitEnc: encryptTreasuryNumber(limit),
        envelopeMode: Boolean(payload.envelopeMode),
        waitRule24h: Boolean(payload.waitRule24h),
        active: payload.active !== false,
      },
      $setOnInsert: { userId, category, period },
    },
    { upsert: true, new: true }
  );
  return decryptBudgetDoc(doc.toJSON());
}

export async function createTreasuryGoal(userId, payload = {}) {
  await ensureUserTreasurySeeded(userId);
  const target = Number(payload.target);
  const current = Math.max(0, Number(payload.current || 0));
  if (!Number.isFinite(target) || target <= 0) {
    throw ApiError.badRequest('Goal target must be positive.');
  }
  const doc = await TreasuryGoal.create({
    userId,
    name: String(payload.name || '').trim(),
    kind: payload.kind || 'savings',
    targetEnc: encryptTreasuryNumber(target),
    currentEnc: encryptTreasuryNumber(current),
    savingsPctOfIncome: Math.max(0, Math.min(90, Number(payload.savingsPctOfIncome || 0))),
    targetDate: payload.targetDate && DATE_KEY_REGEX.test(payload.targetDate) ? payload.targetDate : null,
    noteEnc: encryptTreasuryText(payload.note || ''),
    status: current >= target ? 'done' : 'active',
  });
  return decryptGoalDoc(doc.toJSON());
}

export async function updateTreasuryGoal(userId, goalId, updates = {}) {
  if (!mongoose.isValidObjectId(String(goalId))) {
    throw ApiError.badRequest('Invalid goal ID.');
  }
  const doc = await TreasuryGoal.findOne({ _id: goalId, userId });
  if (!doc) throw ApiError.notFound('Goal not found.');

  if (typeof updates.name === 'string' && updates.name.trim()) doc.name = updates.name.trim();
  if (updates.kind) doc.kind = updates.kind;
  if (updates.target !== undefined) doc.targetEnc = encryptTreasuryNumber(Math.max(1, Number(updates.target)));
  if (updates.current !== undefined) doc.currentEnc = encryptTreasuryNumber(Math.max(0, Number(updates.current)));
  if (updates.savingsPctOfIncome !== undefined) {
    doc.savingsPctOfIncome = Math.max(0, Math.min(90, Number(updates.savingsPctOfIncome)));
  }
  if (updates.targetDate !== undefined) {
    doc.targetDate =
      updates.targetDate && DATE_KEY_REGEX.test(updates.targetDate) ? updates.targetDate : null;
  }
  if (typeof updates.note === 'string') doc.noteEnc = encryptTreasuryText(updates.note.trim());
  if (updates.status && ['active', 'done'].includes(updates.status)) doc.status = updates.status;

  await doc.save();
  return decryptGoalDoc(doc.toJSON());
}

export async function updateTreasuryPolicy(userId, updates = {}) {
  await ensureUserTreasurySeeded(userId);
  const setObj = {};
  if (updates.savingsRatePct !== undefined) {
    setObj.savingsRatePct = Math.max(0, Math.min(90, Number(updates.savingsRatePct)));
  }
  if (updates.investmentShareOfSavingsPct !== undefined) {
    setObj.investmentShareOfSavingsPct = Math.max(
      0,
      Math.min(100, Number(updates.investmentShareOfSavingsPct))
    );
  }
  if (updates.goodDeedsShareOfSavingsPct !== undefined) {
    setObj.goodDeedsShareOfSavingsPct = Math.max(
      0,
      Math.min(100, Number(updates.goodDeedsShareOfSavingsPct))
    );
  }
  if (typeof updates.nightlySummaryTime === 'string') {
    setObj.nightlySummaryTime = updates.nightlySummaryTime;
  }
  if (typeof updates.missingEntriesPromptTime === 'string') {
    setObj.missingEntriesPromptTime = updates.missingEntriesPromptTime;
  }
  if (typeof updates.maskedTelegramAmounts === 'boolean') {
    setObj.maskedTelegramAmounts = updates.maskedTelegramAmounts;
  }
  if (typeof updates.neverSendToAi === 'boolean') {
    setObj.neverSendToAi = updates.neverSendToAi;
  }
  if (updates.defaultCurrency === 'NGN' || updates.defaultCurrency === 'XOF') {
    setObj.defaultCurrency = updates.defaultCurrency;
  }

  const saved = await TreasuryChatState.findOneAndUpdate(
    { userId },
    { $set: setObj },
    { upsert: true, new: true }
  ).lean();

  return {
    savingsRatePct: saved.savingsRatePct,
    investmentShareOfSavingsPct: saved.investmentShareOfSavingsPct,
    goodDeedsShareOfSavingsPct: saved.goodDeedsShareOfSavingsPct,
    nightlySummaryTime: saved.nightlySummaryTime,
    missingEntriesPromptTime: saved.missingEntriesPromptTime,
    maskedTelegramAmounts: Boolean(saved.maskedTelegramAmounts),
    neverSendToAi: Boolean(saved.neverSendToAi),
    defaultCurrency: saved.defaultCurrency || 'NGN',
  };
}

export async function generateAndStoreReview(userId, kind = 'nightly_summary', { now = new Date() } = {}) {
  const overview = await getTreasuryOverview(userId, { period: 'month', now });
  const body =
    kind === 'weekly_review' ? overview.weeklyPreview : overview.nightlyPreview;
  return recordAdviceLogEntry(userId, {
    date: overview.todayKey,
    kind: kind === 'weekly_review' ? 'weekly_review' : 'nightly_summary',
    topicKey: kind === 'weekly_review' ? `weekly:${overview.weekStart}` : `nightly:${overview.todayKey}`,
    strategyTier: 'gentle',
    body,
    alternative: '',
  });
}

export async function exportAllTreasuryData(userId) {
  await ensureUserTreasurySeeded(userId);
  const [accounts, categories, budgets, goals, transactions, adviceLogs, policy] = await Promise.all([
    TreasuryAccount.find({ userId }).lean(),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1 }).lean(),
    TreasuryBudget.find({ userId }).lean(),
    TreasuryGoal.find({ userId }).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
    TreasuryAdviceLog.find({ userId }).sort({ createdAt: -1 }).lean(),
    TreasuryChatState.findOne({ userId }).lean(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    accounts: accounts.map(decryptAccountDoc),
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      direction: c.direction,
      defaultRecipient: c.defaultRecipient,
      subcategories: c.subcategories,
    })),
    budgets: budgets.map(decryptBudgetDoc),
    goals: goals.map(decryptGoalDoc),
    transactions: transactions.map(decryptTransactionDoc),
    adviceLogs: adviceLogs.map(decryptAdviceLogDoc),
    savingsPolicy: policy
      ? {
          savingsRatePct: policy.savingsRatePct,
          investmentShareOfSavingsPct: policy.investmentShareOfSavingsPct,
          goodDeedsShareOfSavingsPct: policy.goodDeedsShareOfSavingsPct,
        }
      : null,
  };
}

export function serializeTransactionsToCsv(transactions = []) {
  const escape = (val) => {
    let s = val === null || val === undefined ? '' : String(val);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const headers = [
    'date',
    'direction',
    'amount_ngn',
    'category',
    'subcategory',
    'recipient',
    'merchant',
    'note',
    'source',
  ];
  const lines = [headers.join(',')];
  for (const t of transactions) {
    lines.push(
      [
        t.date,
        t.direction,
        t.amount,
        t.category,
        t.subcategory || '',
        t.recipient || 'me',
        t.merchant || '',
        t.note || '',
        t.source || 'manual',
      ]
        .map(escape)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

export async function deleteAllTreasuryDataForUser(userId) {
  const [txRes, acctRes, catRes, budRes, goalRes, advRes, chatRes] = await Promise.all([
    TreasuryTransaction.deleteMany({ userId }),
    TreasuryAccount.deleteMany({ userId }),
    TreasuryCategory.deleteMany({ userId }),
    TreasuryBudget.deleteMany({ userId }),
    TreasuryGoal.deleteMany({ userId }),
    TreasuryAdviceLog.deleteMany({ userId }),
    TreasuryChatState.deleteMany({ userId }),
  ]);

  return {
    deleted: {
      transactions: txRes.deletedCount || 0,
      accounts: acctRes.deletedCount || 0,
      categories: catRes.deletedCount || 0,
      budgets: budRes.deletedCount || 0,
      goals: goalRes.deletedCount || 0,
      adviceLogs: advRes.deletedCount || 0,
      chatState: chatRes.deletedCount || 0,
    },
  };
}

/**
 * Daily spending reports grouped by YYYY-MM-DD for Calendar day badges and Day Detail drawer.
 */
export async function getCalendarDailySpending(userId, { from = null, to = null } = {}) {
  const txs = await listTreasuryTransactions(userId, { from, to, limit: 1000 });
  const days = {};
  for (const tx of txs) {
    if (!tx.date) continue;
    if (!days[tx.date]) {
      days[tx.date] = {
        date: tx.date,
        totalSpent: 0,
        totalIncome: 0,
        items: [],
      };
    }
    if (tx.direction === 'expense') {
      days[tx.date].totalSpent = Math.round((days[tx.date].totalSpent + tx.amount) * 100) / 100;
    } else if (tx.direction === 'income') {
      days[tx.date].totalIncome = Math.round((days[tx.date].totalIncome + tx.amount) * 100) / 100;
    }
    days[tx.date].items.push({
      id: tx.id,
      amount: tx.amount,
      currency: tx.currency || 'NGN',
      direction: tx.direction,
      category: tx.category,
      subcategory: tx.subcategory || '',
      recipient: tx.recipient || 'me',
      reasonTag: tx.reasonTag || 'planned',
      note: tx.note || tx.merchant || '',
    });
  }
  return { days };
}

export async function importTreasuryTransactionsCsv(userId, csvText, { now = new Date() } = {}) {
  await ensureUserTreasurySeeded(userId);
  const records = parseCsvRecords(csvText);
  if (records.length === 0) {
    throw ApiError.badRequest('No valid rows found in CSV (include headers like date,amount,category,note).');
  }
  if (records.length > 500) {
    throw ApiError.badRequest('CSV import is capped at 500 rows per batch.');
  }
  let importedCount = 0;
  let skippedCount = 0;
  for (const rec of records) {
    const rawAmt = Number(String(rec.amount_ngn || rec.amount || '').replace(/,/g, ''));
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      skippedCount += 1;
      continue;
    }
    await createTreasuryTransaction(
      userId,
      {
        amount: rawAmt,
        date: DATE_KEY_REGEX.test(rec.date || '') ? rec.date : undefined,
        direction: ['expense', 'income', 'transfer'].includes((rec.direction || '').toLowerCase())
          ? rec.direction.toLowerCase()
          : 'expense',
        category: rec.category || 'Myself',
        subcategory: rec.subcategory || '',
        recipient: TRANSACTION_RECIPIENTS.includes((rec.recipient || '').toLowerCase())
          ? rec.recipient.toLowerCase()
          : undefined,
        merchant: rec.merchant || '',
        note: rec.note || '',
        source: 'import',
      },
      { now }
    );
    importedCount += 1;
  }
  return { importedCount, skippedCount };
}
