import mongoose from 'mongoose';
import { TreasuryAccount } from './TreasuryAccount.model.js';
import {
  TreasuryTransaction,
  TRANSACTION_DIRECTIONS,
  TRANSACTION_KINDS,
  TRANSACTION_RECIPIENTS,
  TRANSACTION_SOURCES,
} from './TreasuryTransaction.model.js';
import { TreasuryCategory } from './TreasuryCategory.model.js';
import { TreasuryBudget } from './TreasuryBudget.model.js';
import { TreasuryGoal } from './TreasuryGoal.model.js';
import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryParserRule } from './TreasuryParserRule.model.js';
import { recordSyncTombstone } from '../../models/SyncTombstone.js';
import { TreasuryIncomeQueue } from '../conquest/TreasuryIncomeQueue.model.js';
import {
  DEFAULT_TREASURY_ACCOUNTS,
  DEFAULT_TREASURY_CATEGORIES,
  buildCleanTestSeedEntries,
  NIGERIA_INVESTMENT_OPTIONS,
  NIGERIA_BANK_AGGREGATION_RESEARCH,
} from './treasurySeed.data.js';
import {
  LEGACY_CATEGORY_SLUGS,
  LEGACY_CATEGORY_NAMES,
  buildUserTaxonomy,
  normalizeForWhom,
  mapForWhomToRecipient,
  mapRecipientToForWhom,
  isLegacyCategory,
} from './treasuryTaxonomy.js';
import { createPreMigrationBackup } from '../migrations/backupDb.js';
import {
  encryptTreasuryNumber,
  decryptTreasuryNumber,
  encryptTreasuryText,
  decryptTreasuryText,
  getTreasuryEncryptionStatus,
} from './treasuryCrypto.js';
import {
  computeTreasuryMetrics,
  computeGoalNeededPerMonth,
  buildTrendSeries,
  buildGroundedAdviceCards,
  decryptAdviceLogDoc,
  buildNightlySummaryText,
  buildWeeklyReviewText,
  recordAdviceLogEntry,
  resolveTxKind,
} from './treasuryAdvice.service.js';
import {
  parseEntry,
  parseBankAlertText,
  normalizeText,
  normalizeNoteKey,
  kindToDirection,
  shiftDateKey,
} from './treasuryParser.js';
import { majorToMinor, minorToMajor, formatCurrencyAmount } from './treasuryMoneyFormatter.js';
import { parseCsvRecords } from '../conquest/csv.util.js';
import { triggerMotivationEvent } from '../motivation/motivationEngine.service.js';
import { User } from '../../models/User.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { env } from '../../config/env.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function getTreasuryRuntimeFlags() {
  const parseBool = (raw, fallback) => {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'boolean') return raw;
    return ['true', '1', 'yes', 'on'].includes(String(raw).trim().toLowerCase());
  };

  return {
    savingsCountsAsSpending: parseBool(
      process.env.SAVINGS_COUNTS_AS_SPENDING ?? env.SAVINGS_COUNTS_AS_SPENDING,
      false
    ),
    totalsFollowFilter: parseBool(
      process.env.TOTALS_FOLLOW_FILTER ?? env.TOTALS_FOLLOW_FILTER,
      false
    ),
    telegramMaskDefault: parseBool(
      process.env.TELEGRAM_MASK_DEFAULT ?? env.TELEGRAM_MASK_DEFAULT,
      true
    ),
    revealSeconds: Math.max(
      5,
      Math.min(600, Number(process.env.REVEAL_SECONDS ?? env.REVEAL_SECONDS ?? 60))
    ),
  };
}

export async function getUserTodayKey(userId, now = new Date()) {
  const user = await User.findById(userId).select('timezone').lean();
  const tz = sanitizeTimezone(user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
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

function decryptEditHistory(enc) {
  if (!enc) return [];
  try {
    const raw = decryptTreasuryText(enc);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function decryptTransactionDoc(doc) {
  if (!doc) return null;
  const amount = decryptTreasuryNumber(doc.amountEnc);
  const amountMinor = majorToMinor(amount);
  const kind = resolveTxKind(doc);
  const forWhom =
    doc.forWhom !== undefined && doc.forWhom !== null
      ? doc.forWhom
      : mapRecipientToForWhom(doc.recipient);
  const isLegacyCat = LEGACY_CATEGORY_NAMES.some(
    (n) => n.toLowerCase() === String(doc.category || '').trim().toLowerCase()
  );
  return {
    id: String(doc._id),
    accountId: doc.accountId ? String(doc.accountId) : null,
    date: doc.date,
    amount,
    amountMinor,
    currency: doc.currency || 'NGN',
    direction: doc.direction,
    type: kind,
    kind,
    category: doc.category || '',
    subcategory: doc.subcategory || '',
    forWhom,
    recipient: doc.recipient || 'me',
    reasonTag: doc.reasonTag || 'planned',
    isLegacyCategory: isLegacyCat,
    retyped: Boolean(doc.retyped),
    editHistory: decryptEditHistory(doc.editHistoryEnc),
    goalId: doc.goalId ? String(doc.goalId) : null,
    note: decryptTreasuryText(doc.noteEnc),
    merchant: decryptTreasuryText(doc.merchantEnc),
    source: doc.source || 'manual',
    confidence: Number(doc.confidence ?? 1),
    needsClarification: Boolean(doc.needsClarification),
    idempotencyKey: doc.idempotencyKey || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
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

export function decryptGoalDoc(doc, todayKey = null) {
  if (!doc) return null;
  const target = decryptTreasuryNumber(doc.targetEnc);
  const current = decryptTreasuryNumber(doc.currentEnc);
  const targetMinor = majorToMinor(target);
  const currentMinor = majorToMinor(current);
  const contributions = Array.isArray(doc.contributions)
    ? doc.contributions
        .map((c) => {
          const amt = decryptTreasuryNumber(c.amountEnc);
          return {
            id: String(c._id || ''),
            amount: amt,
            amountMinor: majorToMinor(amt),
            date: c.date,
            note: c.noteEnc ? decryptTreasuryText(c.noteEnc) : '',
            transactionId: c.transactionId ? String(c.transactionId) : null,
            createdAt: c.createdAt,
          };
        })
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    : [];

  const pace = computeGoalNeededPerMonth({ target, current, targetDate: doc.targetDate }, todayKey);

  return {
    id: String(doc._id),
    name: doc.name,
    kind: doc.kind,
    target,
    targetMinor,
    current,
    currentMinor,
    progressPct: targetMinor > 0 ? Math.min(100, Math.round((currentMinor / targetMinor) * 100)) : 0,
    reached: targetMinor > 0 && currentMinor >= targetMinor,
    savingsPctOfIncome: Number(doc.savingsPctOfIncome || 0),
    targetDate: doc.targetDate || null,
    neededPerMonth: pace.neededPerMonth,
    monthsLeft: pace.monthsLeft,
    contributions,
    note: decryptTreasuryText(doc.noteEnc),
    status: doc.status || 'active',
  };
}

async function fireMotivationSafe(params) {
  try {
    return await triggerMotivationEvent({
      ...params,
      requestedChannels: ['telegram'],
    });
  } catch {
    return null;
  }
}

/**
 * Auto-archives any legacy category (Myself, Girlfriend, Food and transport) once 0 entries use it.
 */
export async function autoArchiveEmptyLegacyCategories(userId) {
  const legacyCats = await TreasuryCategory.find({
    userId,
    slug: { $in: LEGACY_CATEGORY_SLUGS },
    archived: { $ne: true },
  }).lean();
  if (legacyCats.length === 0) return [];

  const counts = await TreasuryTransaction.aggregate([
    { $match: { userId: new mongoose.Types.ObjectId(String(userId)) } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id || '').toLowerCase(), c.count]));
  const newlyArchived = [];

  for (const cat of legacyCats) {
    const cnt = countMap.get(String(cat.name || '').toLowerCase()) || 0;
    if (cnt === 0) {
      await TreasuryCategory.updateOne(
        { _id: cat._id },
        { $set: { archived: true, legacy: true, hiddenForNewEntries: true } }
      );
      newlyArchived.push(cat.name);
    }
  }
  return newlyArchived;
}

/**
 * Atomically & idempotently seeds accounts, shared taxonomy categories, chat state, and 3 default goals.
 * Concurrency-safe: uses findOneAndUpdate + upsert bulkWrite so parallel requests NEVER duplicate seed records.
 */
export async function ensureUserTreasurySeeded(userId) {
  const flags = getTreasuryRuntimeFlags();
  let chatState = await TreasuryChatState.findOne({ userId });
  if (!chatState) {
    chatState = await TreasuryChatState.findOneAndUpdate(
      { userId },
      {
        $setOnInsert: {
          userId,
          savingsRatePct: 25,
          investmentShareOfSavingsPct: 60,
          goodDeedsShareOfSavingsPct: 20,
          nightlySummaryTime: '21:00',
          missingEntriesPromptTime: '20:30',
          maskedTelegramAmounts: flags.telegramMaskDefault,
          neverSendToAi: false,
          defaultCurrency: 'NGN',
        },
      },
      { upsert: true, new: true }
    );
  }

  const [acctCount, existingCats, goalCount] = await Promise.all([
    TreasuryAccount.countDocuments({ userId }),
    TreasuryCategory.find({ userId }).lean(),
    TreasuryGoal.countDocuments({ userId }),
  ]);

  if (acctCount === 0 && !chatState?.accountsSeededAt) {
    const claimedAccts = await TreasuryChatState.findOneAndUpdate(
      { userId, accountsSeededAt: null },
      { $set: { accountsSeededAt: new Date() } },
      { new: true }
    );
    if (claimedAccts) {
      await TreasuryAccount.bulkWrite(
        DEFAULT_TREASURY_ACCOUNTS.map((a) => ({
          updateOne: {
            filter: { userId, name: a.name },
            update: {
              $setOnInsert: {
                userId,
                name: a.name,
                type: a.type,
                currency: a.currency,
                balanceEnc: encryptTreasuryNumber(a.initialBalance),
                isDefault: a.isDefault,
                archived: false,
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      ).catch(() => {});
    }
  }

  // Merge taxonomy categories without ever duplicating or overwriting user-edited ones
  const existingBySlug = new Map(existingCats.map((c) => [c.slug, c]));
  const existingByName = new Map(existingCats.map((c) => [normalizeText(c.name), c]));
  const bulkCatOps = [];

  for (const def of DEFAULT_TREASURY_CATEGORIES) {
    const match = existingBySlug.get(def.slug) || existingByName.get(normalizeText(def.name));
    if (!match) {
      bulkCatOps.push({
        updateOne: {
          filter: { userId, slug: def.slug },
          update: {
            $setOnInsert: {
              userId,
              slug: def.slug,
              name: def.name,
              direction: def.direction,
              defaultKind: def.defaultKind,
              icon: def.icon,
              color: def.color,
              archived: def.legacy ? true : Boolean(def.archived),
              legacy: Boolean(def.legacy),
              hiddenForNewEntries: Boolean(def.hiddenForNewEntries),
              defaultRecipient: def.defaultRecipient,
              subcategories: def.subcategories,
              isDefault: true,
              sortOrder: def.sortOrder,
            },
          },
          upsert: true,
        },
      });
    } else if (!match.defaultKind || !match.icon || !match.color || (def.legacy && !match.legacy)) {
      bulkCatOps.push({
        updateOne: {
          filter: { _id: match._id },
          update: {
            $set: {
              defaultKind: match.defaultKind || def.defaultKind,
              icon: match.icon || def.icon,
              color: match.color || def.color,
              legacy: Boolean(def.legacy || match.legacy),
              hiddenForNewEntries:
                typeof match.hiddenForNewEntries === 'boolean'
                  ? match.hiddenForNewEntries
                  : Boolean(def.hiddenForNewEntries),
              archived: typeof match.archived === 'boolean' ? match.archived : Boolean(def.archived),
            },
          },
        },
      });
    }
  }
  if (bulkCatOps.length > 0) {
    await TreasuryCategory.bulkWrite(bulkCatOps, { ordered: false }).catch(() => {});
  }

  if (goalCount === 0 && !chatState?.goalsSeededAt) {
    const claimedGoals = await TreasuryChatState.findOneAndUpdate(
      { userId, goalsSeededAt: null },
      { $set: { goalsSeededAt: new Date() } },
      { new: true }
    );
    if (claimedGoals) {
      const seedGoals = [
        {
          name: "Dad's comfort and retirement",
          kind: 'family',
          targetEnc: encryptTreasuryNumber(2000000),
          currentEnc: encryptTreasuryNumber(0),
          savingsPctOfIncome: 10,
          noteEnc: encryptTreasuryText('Step by step so Dad can finally rest.'),
        },
        {
          name: 'Home and kitchen upgrade',
          kind: 'family',
          targetEnc: encryptTreasuryNumber(500000),
          currentEnc: encryptTreasuryNumber(0),
          savingsPctOfIncome: 5,
          noteEnc: encryptTreasuryText('Fridge, stove, plates, and home comfort.'),
        },
        {
          name: 'Reliable car fund',
          kind: 'family',
          targetEnc: encryptTreasuryNumber(3500000),
          currentEnc: encryptTreasuryNumber(0),
          savingsPctOfIncome: 10,
          noteEnc: encryptTreasuryText('Retire the old car with a dependable ride.'),
        },
      ];
      await TreasuryGoal.bulkWrite(
        seedGoals.map((g) => ({
          updateOne: {
            filter: { userId, name: g.name },
            update: {
              $setOnInsert: {
                userId,
                name: g.name,
                kind: g.kind,
                targetEnc: g.targetEnc,
                currentEnc: g.currentEnc,
                savingsPctOfIncome: g.savingsPctOfIncome,
                noteEnc: g.noteEnc,
                status: 'active',
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      ).catch(() => {});
    }
  }

  await syncQueuedConquestIncome(userId);
}

export async function getUserTreasuryTaxonomy(userId) {
  await ensureUserTreasurySeeded(userId);
  const categories = await TreasuryCategory.find({ userId })
    .sort({ sortOrder: 1, name: 1 })
    .lean();
  return buildUserTaxonomy(categories);
}

/**
 * Absorbs queued Conquest 'Meta Ads' payments using user's local timezone date.
 */
export async function syncQueuedConquestIncome(userId) {
  const queued = await TreasuryIncomeQueue.find({ userId, status: 'queued' }).lean();
  if (queued.length === 0) return { syncedCount: 0 };

  const defaultAcct = await TreasuryAccount.findOne({ userId, isDefault: true }).lean();
  let syncedCount = 0;

  for (const item of queued) {
    const sourceRef = `conquest_queue:${item._id}`;
    const refDate = item.paidAt ? new Date(item.paidAt) : new Date();
    const dateKey = await getUserTodayKey(userId, refDate);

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
            kind: 'income',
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

/**
 * Builds user's learned rules and history map for shared quick-log & Telegram parsing.
 */
export async function getUserParserContext(userId, { now = new Date() } = {}) {
  const [todayKey, categories, learnedRules, recentTxs] = await Promise.all([
    getUserTodayKey(userId, now),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1, name: 1 }).lean(),
    TreasuryParserRule.find({ userId }).sort({ hitCount: -1, updatedAt: -1 }).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(300).lean(),
  ]);

  const freqMap = new Map();
  for (const doc of recentTxs) {
    const noteText = decryptTreasuryText(doc.noteEnc) || decryptTreasuryText(doc.merchantEnc);
    const key = normalizeNoteKey(noteText);
    if (!key) continue;
    const kind = resolveTxKind(doc);
    const fw = doc.forWhom || '';
    const sig = `${kind}|${doc.category || ''}|${fw}|${doc.recipient || 'me'}`;
    if (!freqMap.has(key)) freqMap.set(key, new Map());
    const bucket = freqMap.get(key);
    bucket.set(sig, (bucket.get(sig) || 0) + 1);
  }

  const historyMap = {};
  for (const [noteKey, counts] of freqMap.entries()) {
    let bestSig = null;
    let bestCount = 0;
    for (const [sig, count] of counts.entries()) {
      if (count > bestCount) {
        bestCount = count;
        bestSig = sig;
      }
    }
    if (bestSig) {
      const [kind, category, forWhom, recipient] = bestSig.split('|');
      historyMap[noteKey] = { kind, category, forWhom, recipient, count: bestCount };
    }
  }

  return { todayKey, categories, learnedRules, historyMap };
}

export async function parseUserTreasuryText(userId, text, { source = 'manual', now = new Date() } = {}) {
  await ensureUserTreasurySeeded(userId);
  const ctx = await getUserParserContext(userId, { now });
  return parseEntry(text, { ...ctx, source });
}

export async function upsertParserRuleForUser(
  userId,
  { ruleId = null, keyword, kind = 'expense', category = '', forWhom = '' }
) {
  const normalizedKeyword = normalizeNoteKey(keyword);
  if (!normalizedKeyword || normalizedKeyword.length < 2) return null;
  const cleanKind = TRANSACTION_KINDS.includes(kind) ? kind : 'expense';
  const cleanCategory = String(category || '').trim().slice(0, 80);
  const cleanForWhom = normalizeForWhom(forWhom || '');
  const nowDate = new Date();

  let doc = null;
  if (ruleId && mongoose.isValidObjectId(String(ruleId))) {
    const existingById = await TreasuryParserRule.findOne({ _id: ruleId, userId });
    if (!existingById) throw ApiError.notFound('Learned mapping rule not found.');
    const duplicateKey = await TreasuryParserRule.findOne({
      userId,
      normalizedKeyword,
      _id: { $ne: existingById._id },
    });
    if (duplicateKey) {
      await TreasuryParserRule.deleteOne({ _id: existingById._id });
      doc = await TreasuryParserRule.findOneAndUpdate(
        { _id: duplicateKey._id },
        {
          $set: {
            keyword: normalizedKeyword,
            normalizedKeyword,
            kind: cleanKind,
            category: cleanCategory,
            forWhom: cleanForWhom,
            lastUsedAt: nowDate,
          },
        },
        { new: true }
      );
    } else {
      existingById.keyword = normalizedKeyword;
      existingById.normalizedKeyword = normalizedKeyword;
      existingById.kind = cleanKind;
      existingById.category = cleanCategory;
      existingById.forWhom = cleanForWhom;
      existingById.lastUsedAt = nowDate;
      await existingById.save();
      doc = existingById;
    }
  } else {
    doc = await TreasuryParserRule.findOneAndUpdate(
      { userId, normalizedKeyword },
      {
        $set: {
          keyword: normalizedKeyword,
          normalizedKeyword,
          kind: cleanKind,
          category: cleanCategory,
          forWhom: cleanForWhom,
          lastUsedAt: nowDate,
        },
        $inc: { hitCount: 1 },
        $setOnInsert: { userId },
      },
      { upsert: true, new: true }
    );
  }

  return {
    id: String(doc._id),
    keyword: doc.keyword,
    normalizedKeyword: doc.normalizedKeyword,
    kind: doc.kind,
    category: doc.category,
    forWhom: doc.forWhom || '',
    hitCount: doc.hitCount,
    lastUsedAt: doc.lastUsedAt || doc.updatedAt,
    updatedAt: doc.updatedAt,
  };
}

export async function createTreasuryTransaction(userId, payload = {}, { now = new Date() } = {}) {
  await ensureUserTreasurySeeded(userId);
  const todayKey = await getUserTodayKey(userId, now);

  if (payload.idempotencyKey) {
    const cleanIdem = String(payload.idempotencyKey).trim().slice(0, 128);
    if (cleanIdem) {
      const existing = await TreasuryTransaction.findOne({ userId, idempotencyKey: cleanIdem }).lean();
      if (existing) {
        return decryptTransactionDoc(existing);
      }
    }
  }

  const amount = Number(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw ApiError.badRequest('A positive transaction amount is required.');
  }

  const dateKey = payload.date && DATE_KEY_REGEX.test(payload.date) ? payload.date : todayKey;
  const hasExplicitEmptyCat = payload.category === '';
  const preliminaryCategory = String(payload.category || '').trim();
  const rawType = payload.type || payload.kind;
  const kind = TRANSACTION_KINDS.includes(rawType)
    ? rawType
    : resolveTxKind({ direction: payload.direction, category: preliminaryCategory });

  const direction = TRANSACTION_DIRECTIONS.includes(payload.direction)
    ? kind === 'income'
      ? 'income'
      : kind === 'expense'
      ? payload.direction === 'income'
        ? 'expense'
        : payload.direction
      : 'transfer'
    : kindToDirection(kind);

  const defaultCatForKind =
    kind === 'income'
      ? 'Income'
      : kind === 'investment'
      ? 'Investments'
      : kind === 'savings'
      ? 'Savings'
      : kind === 'transfer'
      ? 'Transfer'
      : 'Food and drink';
  const category = hasExplicitEmptyCat ? '' : preliminaryCategory || defaultCatForKind;
  const subcategory = String(payload.subcategory || '').trim();
  const forWhom = normalizeForWhom(
    payload.forWhom !== undefined ? payload.forWhom : mapRecipientToForWhom(payload.recipient)
  );
  const recipient = TRANSACTION_RECIPIENTS.includes(payload.recipient)
    ? payload.recipient
    : mapForWhomToRecipient(forWhom, category);
  const source = TRANSACTION_SOURCES.includes(payload.source) ? payload.source : 'manual';

  let accountId = payload.accountId || null;
  if (!accountId || !mongoose.isValidObjectId(String(accountId))) {
    const def = await TreasuryAccount.findOne({ userId, isDefault: true }).select('_id').lean();
    accountId = def?._id || null;
  }

  let doc;
  try {
    doc = await TreasuryTransaction.create({
      userId,
      accountId,
      date: dateKey,
      amountEnc: encryptTreasuryNumber(amount),
      currency: payload.currency === 'XOF' ? 'XOF' : 'NGN',
      direction,
      kind,
      category,
      subcategory,
      forWhom,
      recipient,
      reasonTag: payload.reasonTag || 'planned',
      retyped: false,
      editHistoryEnc: '',
      goalId: payload.goalId && mongoose.isValidObjectId(String(payload.goalId)) ? payload.goalId : null,
      noteEnc: encryptTreasuryText(payload.note || ''),
      merchantEnc: encryptTreasuryText(payload.merchant || ''),
      source,
      confidence: Math.max(0, Math.min(1, Number(payload.confidence ?? 1))),
      needsClarification: Boolean(payload.needsClarification),
      idempotencyKey: payload.idempotencyKey
        ? String(payload.idempotencyKey).trim().slice(0, 128)
        : undefined,
    });
  } catch (err) {
    // Handle concurrent duplicate-key race idempotently
    if (err?.code === 11000 && payload.idempotencyKey) {
      const existing = await TreasuryTransaction.findOne({
        userId,
        idempotencyKey: String(payload.idempotencyKey).trim().slice(0, 128),
      }).lean();
      if (existing) return decryptTransactionDoc(existing);
    }
    throw err;
  }

  // Record rule hit timestamps cleanly if a rule was confirmed, or create/update rule ONLY when explicitly opted in
  if (payload.matchedRuleId && mongoose.isValidObjectId(String(payload.matchedRuleId))) {
    await TreasuryParserRule.updateOne(
      { _id: payload.matchedRuleId, userId },
      { $set: { lastUsedAt: new Date(now) }, $inc: { hitCount: 1 } }
    ).catch(() => {});
  } else if (payload.learnMapping && (payload.learnKeyword || payload.note)) {
    await upsertParserRuleForUser(userId, {
      keyword: payload.learnKeyword || payload.note,
      kind,
      category: category || defaultCatForKind,
      forWhom,
    }).catch(() => {});
  }

  if (kind === 'savings' || kind === 'investment') {
    await fireMotivationSafe({ userId, trigger: 'saving_win', module: 'treasury' });
  } else if (kind === 'expense') {
    await fireMotivationSafe({ userId, trigger: 'spend_log', module: 'treasury' });
  }

  return decryptTransactionDoc(doc.toJSON());
}

export async function updateTreasuryTransaction(userId, txId, updates = {}, { now = new Date() } = {}) {
  if (!mongoose.isValidObjectId(String(txId))) {
    throw ApiError.badRequest('Invalid transaction ID.');
  }
  const doc = await TreasuryTransaction.findOne({ _id: txId, userId });
  if (!doc) throw ApiError.notFound('Transaction not found.');

  const oldKind = resolveTxKind(doc);
  const oldCategory = doc.category || '';
  const oldForWhom = doc.forWhom || '';
  const oldAmount = decryptTreasuryNumber(doc.amountEnc);
  const changes = [];

  if (updates.amount !== undefined) {
    const amt = Number(updates.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw ApiError.badRequest('Amount must be positive.');
    }
    if (amt !== oldAmount) {
      changes.push({ field: 'amount', from: oldAmount, to: amt });
      doc.amountEnc = encryptTreasuryNumber(amt);
    }
  }
  if (updates.date && DATE_KEY_REGEX.test(updates.date) && updates.date !== doc.date) {
    changes.push({ field: 'date', from: doc.date, to: updates.date });
    doc.date = updates.date;
  }

  const nextTypeInput = updates.type || updates.kind;
  let retypedNow = false;
  if (nextTypeInput && TRANSACTION_KINDS.includes(nextTypeInput)) {
    if (nextTypeInput !== oldKind) {
      retypedNow = true;
      changes.push({ field: 'type', from: oldKind, to: nextTypeInput });
    }
    doc.kind = nextTypeInput;
    doc.direction = kindToDirection(nextTypeInput);
  } else if (updates.direction && TRANSACTION_DIRECTIONS.includes(updates.direction)) {
    doc.direction = updates.direction;
    if (updates.direction === 'income' && oldKind !== 'income') {
      retypedNow = true;
      changes.push({ field: 'type', from: oldKind, to: 'income' });
      doc.kind = 'income';
    }
  }

  if (typeof updates.category === 'string') {
    const trimmedCat = updates.category.trim();
    if (trimmedCat !== oldCategory) {
      changes.push({ field: 'category', from: oldCategory, to: trimmedCat });
    }
    doc.category = trimmedCat;
  }
  if (typeof updates.subcategory === 'string') {
    doc.subcategory = updates.subcategory.trim();
  }
  if (updates.forWhom !== undefined) {
    const nextFw = normalizeForWhom(updates.forWhom);
    if (nextFw !== oldForWhom) {
      changes.push({ field: 'forWhom', from: oldForWhom, to: nextFw });
    }
    doc.forWhom = nextFw;
    if (!updates.recipient) {
      doc.recipient = mapForWhomToRecipient(nextFw, doc.category);
    }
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

  if (retypedNow) {
    doc.retyped = updates.clearRetypedFlag === true ? false : true;
  } else if (updates.clearRetypedFlag === true) {
    doc.retyped = false;
  }

  if (changes.length > 0) {
    const history = decryptEditHistory(doc.editHistoryEnc);
    const finalAmt = decryptTreasuryNumber(doc.amountEnc);
    history.push({
      at: new Date(now).toISOString(),
      amount: finalAmt,
      previousType: oldKind,
      nextType: resolveTxKind(doc),
      changes,
      reason: String(updates.editReason || (retypedNow ? 'Manual re-type' : 'Manual edit')).slice(0, 120),
    });
    doc.editHistoryEnc = encryptTreasuryText(JSON.stringify(history));
  }

  await doc.save();

  // Guardrail: Re-typing MUST NEVER teach a learned mapping unless explicitly requested (updates.learnMapping === true)
  if (updates.learnMapping === true) {
    const currentNote = decryptTreasuryText(doc.noteEnc);
    const kw = updates.learnKeyword || currentNote;
    if (kw) {
      await upsertParserRuleForUser(userId, {
        keyword: kw,
        kind: resolveTxKind(doc),
        category: doc.category,
        forWhom: doc.forWhom || '',
      }).catch(() => {});
    }
  }

  await autoArchiveEmptyLegacyCategories(userId).catch(() => {});

  return decryptTransactionDoc(doc.toJSON());
}

export async function bulkUpdateTreasuryTransactions(userId, { ids = [], updates = {} } = {}) {
  const validIds = ids.filter((id) => mongoose.isValidObjectId(String(id)));
  if (validIds.length === 0) {
    throw ApiError.badRequest('Select at least one valid transaction to update.');
  }

  const docs = await TreasuryTransaction.find({ _id: { $in: validIds }, userId });
  let modifiedCount = 0;
  for (const doc of docs) {
    await updateTreasuryTransaction(userId, doc._id, {
      ...updates,
      learnMapping: false,
      editReason: 'Bulk update',
    });
    modifiedCount += 1;
  }
  return { modifiedCount };
}

export async function deleteTreasuryTransaction(userId, txId) {
  if (!mongoose.isValidObjectId(String(txId))) {
    throw ApiError.badRequest('Invalid transaction ID.');
  }
  const deleted = await TreasuryTransaction.findOneAndDelete({ _id: txId, userId });
  if (!deleted) throw ApiError.notFound('Transaction not found.');
  await recordSyncTombstone(userId, 'treasuryTransaction', deleted._id).catch(() => {});
  await autoArchiveEmptyLegacyCategories(userId).catch(() => {});
  return { deletedId: String(deleted._id), deleted: decryptTransactionDoc(deleted.toJSON()) };
}

function parseListParam(val) {
  if (!val || val === 'all') return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  return String(val)
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v && v !== 'all');
}

export async function listTreasuryTransactionsFiltered(userId, filters = {}) {
  await ensureUserTreasurySeeded(userId);
  const query = { userId };

  if (filters.from && filters.to && DATE_KEY_REGEX.test(filters.from) && DATE_KEY_REGEX.test(filters.to)) {
    query.date = { $gte: filters.from, $lte: filters.to };
  } else if (filters.from && DATE_KEY_REGEX.test(filters.from)) {
    query.date = { $gte: filters.from };
  } else if (filters.to && DATE_KEY_REGEX.test(filters.to)) {
    query.date = { $lte: filters.to };
  }

  const catList = parseListParam(filters.categories || filters.category);
  if (catList.length === 1) query.category = catList[0];
  else if (catList.length > 1) query.category = { $in: catList };

  if (filters.recipient && filters.recipient !== 'all') query.recipient = filters.recipient;
  if (filters.direction && filters.direction !== 'all') query.direction = filters.direction;

  const kindList = parseListParam(filters.kinds || filters.kind);
  const sortMode = ['newest', 'oldest', 'largest'].includes(filters.sort) ? filters.sort : 'newest';
  const dbSort = sortMode === 'oldest' ? { date: 1, createdAt: 1 } : { date: -1, createdAt: -1 };

  const [totalCount, docs] = await Promise.all([
    TreasuryTransaction.countDocuments({ userId }),
    TreasuryTransaction.find(query).sort(dbSort).lean(),
  ]);

  const searchNorm = normalizeText(filters.q || '');
  const minMinor =
    filters.minAmount !== undefined && filters.minAmount !== '' && Number.isFinite(Number(filters.minAmount))
      ? majorToMinor(Number(filters.minAmount))
      : null;
  const maxMinor =
    filters.maxAmount !== undefined && filters.maxAmount !== '' && Number.isFinite(Number(filters.maxAmount))
      ? majorToMinor(Number(filters.maxAmount))
      : null;

  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(10000, Math.max(1, Number(filters.limit || 250)));

  let matched;
  if (searchNorm) {
    let decrypted = docs.map(decryptTransactionDoc);
    if (kindList.length > 0) {
      const kindSet = new Set(kindList);
      decrypted = decrypted.filter((t) => kindSet.has(t.kind));
    }
    if (minMinor !== null) decrypted = decrypted.filter((t) => t.amountMinor >= minMinor);
    if (maxMinor !== null) decrypted = decrypted.filter((t) => t.amountMinor <= maxMinor);
    decrypted = decrypted.filter((t) => {
      const hay = normalizeText(
        `${t.note} ${t.merchant} ${t.category} ${t.subcategory} ${t.amount} ${formatCurrencyAmount(t.amountMinor, { fromMinor: true, currency: t.currency })}`
      );
      return hay.includes(searchNorm);
    });
    if (sortMode === 'largest') {
      decrypted.sort((a, b) => b.amountMinor - a.amountMinor || b.date.localeCompare(a.date));
    }
    matched = decrypted;
  } else {
    // Fast path: decrypt only amountEnc across matches for exact filtering/totals,
    // and decrypt noteEnc/merchantEnc only for the visible page slice.
    let lite = docs.map((d) => {
      const amount = decryptTreasuryNumber(d.amountEnc);
      return {
        raw: d,
        kind: resolveTxKind(d),
        amount,
        amountMinor: majorToMinor(amount),
      };
    });
    if (kindList.length > 0) {
      const kindSet = new Set(kindList);
      lite = lite.filter((x) => kindSet.has(x.kind));
    }
    if (minMinor !== null) lite = lite.filter((x) => x.amountMinor >= minMinor);
    if (maxMinor !== null) lite = lite.filter((x) => x.amountMinor <= maxMinor);
    if (sortMode === 'largest') {
      lite.sort((a, b) => b.amountMinor - a.amountMinor || String(b.raw.date).localeCompare(String(a.raw.date)));
    }

    const filteredCount = lite.length;
    const filteredTotalMinor = lite.reduce((acc, x) => acc + x.amountMinor, 0);
    const startIdx = (page - 1) * limit;
    const paged = lite.slice(startIdx, startIdx + limit).map((x) => decryptTransactionDoc(x.raw));
    return {
      transactions: paged,
      totalCount,
      filteredCount,
      filteredTotalMinor,
      filteredTotal: minorToMajor(filteredTotalMinor),
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filteredCount / limit)),
    };
  }

  const filteredCount = matched.length;
  const filteredTotalMinor = matched.reduce((acc, t) => acc + t.amountMinor, 0);
  const startIdx = (page - 1) * limit;
  const paged = matched.slice(startIdx, startIdx + limit);

  return {
    transactions: paged,
    totalCount,
    filteredCount,
    filteredTotalMinor,
    filteredTotal: minorToMajor(filteredTotalMinor),
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(filteredCount / limit)),
  };
}

export async function listTreasuryTransactions(userId, filters = {}) {
  const res = await listTreasuryTransactionsFiltered(userId, filters);
  return res.transactions;
}

function buildMonthLabel(dateKey = '2026-12-01') {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function computeDelta(curr, prev, hasPrevBaseline) {
  const diff = Number((Number(curr || 0) - Number(prev || 0)).toFixed(2));
  const pct =
    hasPrevBaseline && Math.abs(Number(prev || 0)) > 0
      ? Math.round((diff / Math.abs(Number(prev))) * 100)
      : null;
  return { diff, pct, hasBaseline: hasPrevBaseline };
}

/**
 * Pure detector for suspicious, inconsistent, re-typed, or legacy-category entries and polluted rules.
 * Never mutates data — outputs explicit suggestions for user review and approval.
 */
export function buildReviewQueue(transactions = [], parserRules = [], categories = []) {
  const flaggedTransactions = [];
  const incomeCats = new Set(['income', 'salary', 'freelance', 'gift', 'gain', 'other']);
  const savingCats = new Set(['savings']);
  const investCats = new Set(['investments']);

  for (const tx of transactions) {
    const kind = tx.kind || resolveTxKind(tx);
    const cat = String(tx.category || '').trim();
    const catLow = cat.toLowerCase();
    const note = String(tx.note || tx.merchant || '').trim();
    const reasons = [];

    const legacyCat = LEGACY_CATEGORY_NAMES.some((n) => n.toLowerCase() === catLow);
    if (tx.retyped) {
      reasons.push('Type was manually changed after logging');
    }
    if (legacyCat) {
      reasons.push(`Uses legacy category "${cat}"`);
    }

    const parsedProbe = parseEntry(`${tx.amount || 100} ${note}`, {
      categories,
      skipBankAlertCheck: true,
    });

    if (kind === 'income' && !incomeCats.has(catLow) && cat !== '') {
      reasons.push(`Income entry placed under "${cat}" category`);
    } else if ((kind === 'savings' || kind === 'investment') && catLow && !savingCats.has(catLow) && !investCats.has(catLow)) {
      reasons.push(`${kind === 'savings' ? 'Savings' : 'Investment'} entry placed under "${cat}"`);
    } else if (
      (kind === 'savings' || kind === 'investment') &&
      /\b(income|salary|retainer|freelance|earned|gain|dividend|dinner|lunch|food|girlfriend|gf|transport|uber|bolt|haircut|data|airtime)\b/i.test(note)
    ) {
      reasons.push(`Type "${kind}" conflicts with note "${note}"`);
    } else if (kind === 'expense' && (incomeCats.has(catLow) || savingCats.has(catLow) || investCats.has(catLow))) {
      reasons.push(`Expense entry placed under "${cat}"`);
    }

    if (reasons.length === 0) continue;

    // Suggest fix without mutating automatically
    let suggestedType = kind;
    let suggestedCategory = cat;
    let suggestedForWhom = tx.forWhom || '';

    if (/\b(income|salary|retainer|freelance|earned|wage|stipend)\b/i.test(note)) {
      suggestedType = 'income';
      suggestedCategory = parsedProbe?.category && incomeCats.has(parsedProbe.category.toLowerCase()) ? parsedProbe.category : 'Salary';
      suggestedForWhom = '';
    } else if (/\b(money\s+gain|gain|dividend|refund|bonus)\b/i.test(note) && kind === 'income') {
      suggestedType = 'income';
      suggestedCategory = 'Gain';
      suggestedForWhom = '';
    } else if (kind === 'income') {
      suggestedType = 'income';
      suggestedCategory = incomeCats.has(catLow) ? cat : 'Gain';
    } else if (catLow === 'girlfriend') {
      suggestedType = 'expense';
      suggestedForWhom = 'girlfriend';
      suggestedCategory = parsedProbe?.kind === 'expense' && parsedProbe?.category ? parsedProbe.category : 'Food and drink';
    } else if (catLow === 'myself') {
      suggestedType = 'expense';
      suggestedForWhom = 'myself';
      suggestedCategory = parsedProbe?.kind === 'expense' && parsedProbe?.category ? parsedProbe.category : 'Personal';
    } else if (catLow === 'food and transport') {
      suggestedType = kind === 'income' ? 'income' : 'expense';
      if (suggestedType === 'income') {
        suggestedCategory = 'Gain';
      } else {
        suggestedCategory = /\b(transport|uber|bolt|bus|fuel|fare|keke|danfo|taxi|bike)\b/i.test(note)
          ? 'Transport'
          : 'Food and drink';
      }
    } else if (parsedProbe && !parsedProbe.needsClarification) {
      suggestedType = parsedProbe.kind || kind;
      suggestedCategory = parsedProbe.category || cat;
      suggestedForWhom = parsedProbe.forWhom || suggestedForWhom;
    }

    flaggedTransactions.push({
      ...tx,
      reasons,
      suggestion: {
        type: suggestedType,
        category: suggestedCategory,
        forWhom: suggestedForWhom,
      },
    });
  }

  const flaggedRules = [];
  for (const r of parserRules) {
    const reasons = [];
    const rawKw = String(r.keyword || r.normalizedKeyword || '').trim();
    const cleanedKey = normalizeNoteKey(rawKw);
    const ruleCatLow = String(r.category || '').trim().toLowerCase();
    if (/\d/.test(rawKw) || /\d/.test(String(r.normalizedKeyword || ''))) {
      reasons.push('Mapping keyword includes an amount/number');
    }
    if (LEGACY_CATEGORY_NAMES.some((n) => n.toLowerCase() === ruleCatLow)) {
      reasons.push(`Mapping points to legacy category "${r.category}"`);
    }
    const probe = parseEntry(`100 ${cleanedKey || rawKw}`, {
      categories,
      skipBankAlertCheck: true,
    });
    if (probe && !probe.needsClarification && probe.kind !== r.kind) {
      reasons.push(`Mapping type "${r.kind}" looks inconsistent with "${cleanedKey || rawKw}"`);
    }
    if (reasons.length === 0) continue;

    let sugKind = probe && !probe.needsClarification ? probe.kind : r.kind;
    let sugCat = probe && !probe.needsClarification ? probe.category : r.category;
    let sugForWhom = r.forWhom || probe?.forWhom || '';
    if (ruleCatLow === 'girlfriend') {
      sugKind = 'expense';
      sugForWhom = 'girlfriend';
      sugCat = probe?.kind === 'expense' ? probe.category : 'Food and drink';
    } else if (ruleCatLow === 'myself') {
      sugKind = 'expense';
      sugForWhom = 'myself';
      sugCat = 'Personal';
    }

    flaggedRules.push({
      id: r.id || String(r._id || ''),
      keyword: r.keyword,
      normalizedKeyword: r.normalizedKeyword,
      kind: r.kind,
      category: r.category,
      forWhom: r.forWhom || '',
      hitCount: r.hitCount || 0,
      lastUsedAt: r.lastUsedAt || r.updatedAt || null,
      reasons,
      suggestion: {
        keyword: cleanedKey || rawKw,
        kind: sugKind,
        category: sugCat,
        forWhom: sugForWhom,
      },
    });
  }

  return {
    flaggedTransactions,
    flaggedRules,
    summary: {
      flaggedTxCount: flaggedTransactions.length,
      flaggedRuleCount: flaggedRules.length,
      totalFlagged: flaggedTransactions.length + flaggedRules.length,
    },
  };
}

export async function getReviewEntries(userId) {
  await ensureUserTreasurySeeded(userId);
  const [txDocs, ruleDocs, categories] = await Promise.all([
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(1000).lean(),
    TreasuryParserRule.find({ userId }).sort({ hitCount: -1, updatedAt: -1 }).lean(),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1, name: 1 }).lean(),
  ]);
  const allTx = txDocs.map(decryptTransactionDoc);
  const rules = ruleDocs.map((r) => ({
    id: String(r._id),
    keyword: r.keyword,
    normalizedKeyword: r.normalizedKeyword,
    kind: r.kind,
    category: r.category,
    forWhom: r.forWhom || '',
    hitCount: r.hitCount,
    lastUsedAt: r.lastUsedAt || r.updatedAt,
  }));
  return buildReviewQueue(allTx, rules, categories);
}

export async function applyReviewFixes(userId, { transactionFixes = [], ruleFixes = [] } = {}) {
  await ensureUserTreasurySeeded(userId);
  let updatedTransactions = 0;
  let updatedRules = 0;

  for (const fix of transactionFixes) {
    if (!fix?.id || !mongoose.isValidObjectId(String(fix.id))) continue;
    await updateTreasuryTransaction(userId, fix.id, {
      ...(fix.type || fix.kind ? { type: fix.type || fix.kind } : {}),
      ...(fix.category !== undefined ? { category: fix.category } : {}),
      ...(fix.forWhom !== undefined ? { forWhom: fix.forWhom } : {}),
      clearRetypedFlag: true,
      editReason: 'Approved in Review entries',
      learnMapping: Boolean(fix.learnMapping),
    });
    updatedTransactions += 1;
  }

  for (const rfix of ruleFixes) {
    if (!rfix?.id || !mongoose.isValidObjectId(String(rfix.id))) continue;
    if (rfix.delete) {
      await TreasuryParserRule.deleteOne({ _id: rfix.id, userId });
      updatedRules += 1;
    } else if (rfix.keyword) {
      await upsertParserRuleForUser(userId, {
        ruleId: rfix.id,
        keyword: rfix.keyword,
        kind: rfix.kind || rfix.type || 'expense',
        category: rfix.category || '',
        forWhom: rfix.forWhom || '',
      });
      updatedRules += 1;
    }
  }

  const newlyArchivedCategories = await autoArchiveEmptyLegacyCategories(userId);
  return { updatedTransactions, updatedRules, newlyArchivedCategories };
}

export async function resetTreasuryTestData(
  userId,
  { confirmation, seedFixture = 'empty' } = {},
  { now = new Date() } = {}
) {
  if (confirmation !== 'RESET') {
    throw ApiError.badRequest('Type RESET exactly to reset test data.');
  }
  const { backupDir } = await createPreMigrationBackup({
    targetCollections: ['transactions', 'goals', 'budgets', 'treasury_parser_rules', 'accounts', 'categories'],
    label: `reset_test_${String(userId).slice(-6)}`,
    includeInventory: false,
    filter: { userId },
  });

  await deleteAllTreasuryDataForUser(userId);
  await ensureUserTreasurySeeded(userId);

  let seededCount = 0;
  if (seedFixture === 'clean') {
    const todayKey = await getUserTodayKey(userId, now);
    const entries = buildCleanTestSeedEntries(todayKey);
    await Promise.all(
      entries.map((item) =>
        createTreasuryTransaction(userId, {
          amount: item.amount,
          kind: item.kind,
          category: item.category,
          forWhom: item.forWhom,
          note: item.note,
          date: item.date,
          source: 'import',
        })
      )
    );
    seededCount = entries.length;
  }

  return { reset: true, backupDir, seedFixture, seededCount };
}

export async function getTreasuryOverview(
  userId,
  {
    period = 'month',
    category = 'all',
    recipient = 'all',
    direction = 'all',
    kind = 'all',
    now = new Date(),
  } = {}
) {
  await ensureUserTreasurySeeded(userId);
  const flags = getTreasuryRuntimeFlags();
  const todayKey = await getUserTodayKey(userId, now);
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  const [curYear, curMon] = todayKey.slice(0, 7).split('-').map(Number);
  const prevMonthDate = new Date(Date.UTC(curYear, curMon - 2, 1));
  const prevMonthPrefix = prevMonthDate.toISOString().slice(0, 7);
  const weekStart = shiftDateKey(todayKey, -6);

  const [
    accountDocs,
    categories,
    budgetDocs,
    goalDocs,
    adviceDocs,
    chatState,
    parserRules,
    allDocs,
  ] = await Promise.all([
    TreasuryAccount.find({ userId, archived: { $ne: true } }).sort({ isDefault: -1, name: 1 }).lean(),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1, name: 1 }).lean(),
    TreasuryBudget.find({ userId }).sort({ category: 1 }).lean(),
    TreasuryGoal.find({ userId }).sort({ status: 1, createdAt: -1 }).lean(),
    TreasuryAdviceLog.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    TreasuryChatState.findOne({ userId }).lean(),
    TreasuryParserRule.find({ userId }).sort({ hitCount: -1, updatedAt: -1 }).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(2000).lean(),
  ]);

  const accounts = accountDocs.map(decryptAccountDoc);
  const budgets = budgetDocs.map(decryptBudgetDoc);
  const goals = goalDocs.map((g) => decryptGoalDoc(g, todayKey));
  const adviceLogs = adviceDocs.map(decryptAdviceLogDoc);
  const allTx = allDocs.map(decryptTransactionDoc);

  const todayTx = allTx.filter((t) => t.date === todayKey);
  const weekTx = allTx.filter((t) => t.date >= weekStart && t.date <= todayKey);
  const monthTx = allTx.filter((t) => t.date >= monthStart && t.date <= todayKey);
  const prevMonthTx = allTx.filter((t) => t.date.startsWith(prevMonthPrefix));

  const periodBaseTx =
    period === 'today'
      ? todayTx
      : period === 'week'
      ? weekTx
      : period === 'all'
      ? allTx
      : monthTx;

  const filteredTx = periodBaseTx.filter((t) => {
    if (category && category !== 'all' && t.category !== category) return false;
    if (recipient && recipient !== 'all' && t.recipient !== recipient) return false;
    if (direction && direction !== 'all' && t.direction !== direction) return false;
    if (kind && kind !== 'all' && t.kind !== kind) return false;
    return true;
  });

  const metricOpts = { savingsCountsAsSpending: flags.savingsCountsAsSpending, todayKey };
  const todayMetrics = computeTreasuryMetrics(todayTx, budgets, metricOpts);
  const weekMetrics = computeTreasuryMetrics(weekTx, budgets, metricOpts);
  const monthMetrics = computeTreasuryMetrics(monthTx, budgets, metricOpts);
  const prevMonthMetrics = computeTreasuryMetrics(prevMonthTx, budgets, metricOpts);
  const periodMetrics = computeTreasuryMetrics(periodBaseTx, budgets, metricOpts);
  const filteredMetrics = computeTreasuryMetrics(filteredTx, budgets, metricOpts);

  // T8 invariant: totalsByCategory stays fixed to period baseline unless TOTALS_FOLLOW_FILTER=true
  const totalsByCategory = flags.totalsFollowFilter
    ? filteredMetrics.byCategory
    : periodMetrics.byCategory;

  const savingsPolicy = {
    savingsRatePct: chatState?.savingsRatePct ?? 25,
    investmentShareOfSavingsPct: chatState?.investmentShareOfSavingsPct ?? 60,
    goodDeedsShareOfSavingsPct: chatState?.goodDeedsShareOfSavingsPct ?? 20,
    nightlySummaryTime: chatState?.nightlySummaryTime || '21:00',
    missingEntriesPromptTime: chatState?.missingEntriesPromptTime || '20:30',
    maskedTelegramAmounts:
      typeof chatState?.maskedTelegramAmounts === 'boolean'
        ? chatState.maskedTelegramAmounts
        : flags.telegramMaskDefault,
    neverSendToAi: Boolean(chatState?.neverSendToAi),
    defaultCurrency: chatState?.defaultCurrency || 'NGN',
    savingsCountsAsSpending: flags.savingsCountsAsSpending,
    totalsFollowFilter: flags.totalsFollowFilter,
    revealSeconds: flags.revealSeconds,
  };

  const liveAdvice = buildGroundedAdviceCards({
    monthMetrics,
    weekMetrics,
    prevMonthMetrics,
    savingsPolicy,
    priorAdviceLogs: adviceLogs,
    nowMs: now.getTime(),
  });

  // Real investment portfolio summary (strictly from real logged entries, zero fabricated market prices)
  const investmentEntries = allTx.filter((t) => t.kind === 'investment');
  const investmentSubcatMinor = {};
  let totalInvestedAllTimeMinor = 0;
  for (const inv of investmentEntries) {
    totalInvestedAllTimeMinor += inv.amountMinor;
    const label = inv.subcategory || inv.category || 'Investments';
    investmentSubcatMinor[label] = (investmentSubcatMinor[label] || 0) + inv.amountMinor;
  }
  const investments = {
    totalMinor: totalInvestedAllTimeMinor,
    total: minorToMajor(totalInvestedAllTimeMinor),
    monthTotal: monthMetrics.totalInvested,
    allocation: Object.entries(investmentSubcatMinor).map(([label, minor]) => ({
      label,
      amountMinor: minor,
      amount: minorToMajor(minor),
      pct:
        totalInvestedAllTimeMinor > 0
          ? Math.round((minor / totalInvestedAllTimeMinor) * 100)
          : 0,
    })),
    entries: investmentEntries.slice(0, 100),
  };

  const monthLabel = buildMonthLabel(todayKey);
  const prevMonthLabel = buildMonthLabel(`${prevMonthPrefix}-01`);
  const hasPrevBaseline = prevMonthMetrics.transactionCount > 0;
  const momDeltas = {
    earned: computeDelta(monthMetrics.totalIncome, prevMonthMetrics.totalIncome, hasPrevBaseline),
    spent: computeDelta(monthMetrics.totalExpense, prevMonthMetrics.totalExpense, hasPrevBaseline),
    invested: computeDelta(monthMetrics.totalInvested, prevMonthMetrics.totalInvested, hasPrevBaseline),
    saved: computeDelta(monthMetrics.totalSaved, prevMonthMetrics.totalSaved, hasPrevBaseline),
    unallocated: computeDelta(monthMetrics.unallocated, prevMonthMetrics.unallocated, hasPrevBaseline),
  };

  const taxonomy = buildUserTaxonomy(categories);
  const formattedRules = parserRules.map((r) => ({
    id: String(r._id),
    keyword: r.keyword,
    normalizedKeyword: r.normalizedKeyword,
    kind: r.kind,
    category: r.category,
    forWhom: r.forWhom || '',
    hitCount: r.hitCount,
    lastUsedAt: r.lastUsedAt || r.updatedAt,
  }));
  const reviewQueue = buildReviewQueue(allTx, formattedRules, categories);

  // History map for client-side live quick-log suggestions
  const freqMap = new Map();
  for (const t of allTx.slice(0, 300)) {
    const key = normalizeNoteKey(t.note || t.merchant);
    if (!key) continue;
    const sig = `${t.kind}|${t.category}|${t.forWhom || ''}|${t.recipient || 'me'}`;
    if (!freqMap.has(key)) freqMap.set(key, new Map());
    const b = freqMap.get(key);
    b.set(sig, (b.get(sig) || 0) + 1);
  }
  const historyMap = {};
  for (const [k, counts] of freqMap.entries()) {
    let bestSig = null;
    let bestCnt = 0;
    for (const [sig, cnt] of counts.entries()) {
      if (cnt > bestCnt) {
        bestCnt = cnt;
        bestSig = sig;
      }
    }
    if (bestSig) {
      const [hk, hcat, hfw, hrec] = bestSig.split('|');
      historyMap[k] = { kind: hk, category: hcat, forWhom: hfw, recipient: hrec, count: bestCnt };
    }
  }

  return {
    todayKey,
    period,
    weekStart,
    monthStart,
    monthLabel,
    prevMonthLabel,
    momDeltas,
    accounts,
    categories: taxonomy.categories,
    taxonomy,
    budgets,
    goals,
    transactions: filteredTx,
    totalCountAllTime: allTx.length,
    totalsByCategory,
    metrics: {
      today: todayMetrics,
      week: weekMetrics,
      month: monthMetrics,
      prevMonth: prevMonthMetrics,
      period: periodMetrics,
      filtered: filteredMetrics,
    },
    series: buildTrendSeries(allTx, {
      todayKey,
      savingsCountsAsSpending: flags.savingsCountsAsSpending,
    }),
    investments,
    savingsPolicy,
    parserRules: formattedRules,
    reviewSummary: reviewQueue.summary,
    historyMap,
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
  const ctx = await getUserParserContext(userId);
  const parsed = parseBankAlertText(text, ctx) || parseEntry(text, { ...ctx, source: 'parsed' });
  if (!parsed) {
    throw ApiError.badRequest(
      'Could not find a valid Naira amount in that text. Include an amount (e.g. "NGN 5,000" or "2500 lunch").'
    );
  }

  if (!save) {
    return { parsed, transaction: null };
  }

  const transaction = await createTreasuryTransaction(userId, {
    amount: parsed.amount,
    kind: parsed.kind,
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

export async function upsertTreasuryCategory(userId, payload = {}, catId = null) {
  await ensureUserTreasurySeeded(userId);
  const name = String(payload.name || '').trim();
  if (!name && !catId) throw ApiError.badRequest('Category name is required.');

  if (catId) {
    if (!mongoose.isValidObjectId(String(catId))) throw ApiError.badRequest('Invalid category ID.');
    const doc = await TreasuryCategory.findOne({ _id: catId, userId });
    if (!doc) throw ApiError.notFound('Category not found.');
    const oldName = doc.name;
    if (name) {
      doc.name = name;
      // Cascade category rename safely to existing owned transactions & budgets so history stays intact
      if (oldName !== name) {
        await Promise.all([
          TreasuryTransaction.updateMany({ userId, category: oldName }, { $set: { category: name } }),
          TreasuryBudget.updateMany({ userId, category: oldName }, { $set: { category: name } }),
        ]);
      }
    }
    if (TRANSACTION_KINDS.includes(payload.defaultKind)) {
      doc.defaultKind = payload.defaultKind;
      doc.direction = payload.defaultKind === 'income' ? 'income' : payload.defaultKind === 'expense' ? 'expense' : 'both';
    }
    if (typeof payload.icon === 'string') doc.icon = payload.icon.trim() || 'tag';
    if (typeof payload.color === 'string') doc.color = payload.color.trim() || '#C2410C';
    if (typeof payload.archived === 'boolean') doc.archived = payload.archived;
    await doc.save();
    return doc.toJSON();
  }

  const slug = normalizeText(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `cat_${Date.now()}`;
  const defaultKind = TRANSACTION_KINDS.includes(payload.defaultKind) ? payload.defaultKind : 'expense';
  const doc = await TreasuryCategory.findOneAndUpdate(
    { userId, slug },
    {
      $set: {
        name,
        defaultKind,
        direction: defaultKind === 'income' ? 'income' : defaultKind === 'expense' ? 'expense' : 'both',
        icon: payload.icon || 'tag',
        color: payload.color || '#C2410C',
        archived: Boolean(payload.archived),
        defaultRecipient: payload.defaultRecipient || 'me',
      },
      $setOnInsert: { userId, slug, isDefault: false, sortOrder: 99 },
    },
    { upsert: true, new: true }
  );
  return doc.toJSON();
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
  const todayKey = await getUserTodayKey(userId);
  const doc = await TreasuryGoal.create({
    userId,
    name: String(payload.name || '').trim(),
    kind: payload.kind || 'savings',
    targetEnc: encryptTreasuryNumber(target),
    currentEnc: encryptTreasuryNumber(current),
    savingsPctOfIncome: Math.max(0, Math.min(90, Number(payload.savingsPctOfIncome || 0))),
    targetDate: payload.targetDate && DATE_KEY_REGEX.test(payload.targetDate) ? payload.targetDate : null,
    contributions:
      current > 0
        ? [{ amountEnc: encryptTreasuryNumber(current), date: todayKey, noteEnc: encryptTreasuryText('Initial balance') }]
        : [],
    noteEnc: encryptTreasuryText(payload.note || ''),
    status: current >= target ? 'done' : 'active',
  });
  return decryptGoalDoc(doc.toJSON(), todayKey);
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
  const todayKey = await getUserTodayKey(userId);
  return decryptGoalDoc(doc.toJSON(), todayKey);
}

export async function addGoalContribution(userId, goalId, { amount, date = null, note = '' } = {}, { now = new Date() } = {}) {
  if (!mongoose.isValidObjectId(String(goalId))) {
    throw ApiError.badRequest('Invalid goal ID.');
  }
  const contribNum = Number(amount);
  if (!Number.isFinite(contribNum) || contribNum <= 0) {
    throw ApiError.badRequest('Contribution amount must be positive.');
  }
  const doc = await TreasuryGoal.findOne({ _id: goalId, userId });
  if (!doc) throw ApiError.notFound('Goal not found.');

  const todayKey = await getUserTodayKey(userId, now);
  const dateKey = date && DATE_KEY_REGEX.test(date) ? date : todayKey;

  const existingMinor = majorToMinor(decryptTreasuryNumber(doc.currentEnc));
  const addMinor = majorToMinor(contribNum);
  const newMinor = existingMinor + addMinor;
  const targetMinor = majorToMinor(decryptTreasuryNumber(doc.targetEnc));

  // Link every goal contribution to ONE Savings transfer transaction so money is never double-counted
  const cleanNote = String(note || '').trim();
  const txNote = cleanNote ? `Goal (${doc.name}): ${cleanNote}` : `Goal contribution: ${doc.name}`;
  const linkedTx = await createTreasuryTransaction(
    userId,
    {
      amount: contribNum,
      kind: doc.kind === 'investment' ? 'investment' : 'savings',
      direction: 'transfer',
      category: doc.kind === 'investment' ? 'Investments' : 'Savings',
      forWhom: doc.kind === 'family' ? 'family' : '',
      goalId: doc._id,
      date: dateKey,
      note: txNote,
      merchant: doc.name,
      source: 'manual',
    },
    { now }
  );

  doc.currentEnc = encryptTreasuryNumber(minorToMajor(newMinor));
  doc.contributions.push({
    amountEnc: encryptTreasuryNumber(contribNum),
    date: dateKey,
    noteEnc: encryptTreasuryText(cleanNote),
    transactionId: linkedTx.id,
    createdAt: now,
  });
  if (targetMinor > 0 && newMinor >= targetMinor) {
    doc.status = 'done';
  }

  await doc.save();
  return decryptGoalDoc(doc.toJSON(), todayKey);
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

  const flags = getTreasuryRuntimeFlags();
  return {
    savingsRatePct: saved.savingsRatePct,
    investmentShareOfSavingsPct: saved.investmentShareOfSavingsPct,
    goodDeedsShareOfSavingsPct: saved.goodDeedsShareOfSavingsPct,
    nightlySummaryTime: saved.nightlySummaryTime,
    missingEntriesPromptTime: saved.missingEntriesPromptTime,
    maskedTelegramAmounts: Boolean(saved.maskedTelegramAmounts),
    neverSendToAi: Boolean(saved.neverSendToAi),
    defaultCurrency: saved.defaultCurrency || 'NGN',
    savingsCountsAsSpending: flags.savingsCountsAsSpending,
    totalsFollowFilter: flags.totalsFollowFilter,
    revealSeconds: flags.revealSeconds,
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
  const [accounts, categories, budgets, goals, transactions, adviceLogs, policy, parserRules] = await Promise.all([
    TreasuryAccount.find({ userId }).lean(),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1 }).lean(),
    TreasuryBudget.find({ userId }).lean(),
    TreasuryGoal.find({ userId }).lean(),
    TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).lean(),
    TreasuryAdviceLog.find({ userId }).sort({ createdAt: -1 }).lean(),
    TreasuryChatState.findOne({ userId }).lean(),
    TreasuryParserRule.find({ userId }).lean(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    accounts: accounts.map(decryptAccountDoc),
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      direction: c.direction,
      defaultKind: c.defaultKind || 'expense',
      icon: c.icon || 'tag',
      color: c.color || '#C2410C',
      archived: Boolean(c.archived),
      defaultRecipient: c.defaultRecipient,
      subcategories: c.subcategories,
    })),
    budgets: budgets.map(decryptBudgetDoc),
    goals: goals.map((g) => decryptGoalDoc(g)),
    transactions: transactions.map(decryptTransactionDoc),
    adviceLogs: adviceLogs.map(decryptAdviceLogDoc),
    parserRules: parserRules.map((r) => ({ keyword: r.keyword, kind: r.kind, category: r.category })),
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
    'kind',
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
        t.kind || resolveTxKind(t),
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
  const [txRes, acctRes, catRes, budRes, goalRes, advRes, chatRes, ruleRes] = await Promise.all([
    TreasuryTransaction.deleteMany({ userId }),
    TreasuryAccount.deleteMany({ userId }),
    TreasuryCategory.deleteMany({ userId }),
    TreasuryBudget.deleteMany({ userId }),
    TreasuryGoal.deleteMany({ userId }),
    TreasuryAdviceLog.deleteMany({ userId }),
    TreasuryChatState.deleteMany({ userId }),
    TreasuryParserRule.deleteMany({ userId }),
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
      parserRules: ruleRes.deletedCount || 0,
    },
  };
}

/**
 * Daily spending reports grouped by YYYY-MM-DD using exact integer minor units.
 */
export async function getCalendarDailySpending(userId, { from = null, to = null } = {}) {
  const flags = getTreasuryRuntimeFlags();
  const txs = await listTreasuryTransactions(userId, { from, to, limit: 1000 });
  const days = {};
  for (const tx of txs) {
    if (!tx.date) continue;
    if (!days[tx.date]) {
      days[tx.date] = {
        date: tx.date,
        totalSpentMinor: 0,
        totalIncomeMinor: 0,
        totalSpent: 0,
        totalIncome: 0,
        items: [],
      };
    }
    const kind = resolveTxKind(tx);
    if (kind === 'expense' || (kind === 'savings' && flags.savingsCountsAsSpending)) {
      days[tx.date].totalSpentMinor += tx.amountMinor;
    } else if (kind === 'income') {
      days[tx.date].totalIncomeMinor += tx.amountMinor;
    }
    days[tx.date].totalSpent = minorToMajor(days[tx.date].totalSpentMinor);
    days[tx.date].totalIncome = minorToMajor(days[tx.date].totalIncomeMinor);
    days[tx.date].items.push({
      id: tx.id,
      amount: tx.amount,
      amountMinor: tx.amountMinor,
      currency: tx.currency || 'NGN',
      kind,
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
    const rawKind = (rec.kind || '').toLowerCase();
    const rawDir = (rec.direction || '').toLowerCase();
    await createTreasuryTransaction(
      userId,
      {
        amount: rawAmt,
        date: DATE_KEY_REGEX.test(rec.date || '') ? rec.date : undefined,
        kind: TRANSACTION_KINDS.includes(rawKind) ? rawKind : undefined,
        direction: ['expense', 'income', 'transfer'].includes(rawDir) ? rawDir : 'expense',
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
