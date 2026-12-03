import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryCategory } from './TreasuryCategory.model.js';
import { TreasuryTelegramReveal } from './TreasuryTelegramReveal.model.js';
import { TreasuryTransaction } from './TreasuryTransaction.model.js';
import {
  ensureUserTreasurySeeded,
  updateTreasuryTransaction,
  getTreasuryOverview,
  getUserTodayKey,
  upsertParserRuleForUser,
  getTreasuryRuntimeFlags,
  decryptTransactionDoc,
} from './treasury.service.js';
import { matchCategoryFromReply, kindToDirection, shiftDateKey } from './treasuryParser.js';
import {
  createClassificationCard,
  buildLastEntriesReply,
  buildReviewReply,
} from './treasuryTelegramCard.service.js';
import { formatTelegramMoney } from './treasuryMoneyFormatter.js';
import { encryptTreasuryText, decryptTreasuryText } from './treasuryCrypto.js';
import * as telegramService from '../../services/telegram.service.js';
import { formatSourceTitle } from '../../services/telegramComposer.service.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';
import { env } from '../../config/env.js';

const KIND_TO_CODE = Object.freeze({
  expense: 'e',
  income: 'i',
  investment: 'v',
  savings: 's',
});

const CODE_TO_KIND = Object.freeze({
  e: 'expense',
  i: 'income',
  v: 'investment',
  s: 'savings',
});

const KIND_LABELS = Object.freeze({
  expense: 'Expense',
  income: 'Income',
  investment: 'Investment',
  savings: 'Savings',
});

const activeRevealTimers = new Map();

export function clearTreasuryRevealTimersForTests() {
  for (const handle of activeRevealTimers.values()) {
    clearTimeout(handle);
  }
  activeRevealTimers.clear();
}

export function getRevealTtlSeconds(override = null) {
  if (Number.isFinite(Number(override)) && Number(override) > 0) {
    return Number(override);
  }
  const raw = Number(process.env.REVEAL_SECONDS ?? env.REVEAL_SECONDS ?? 60);
  if (!Number.isFinite(raw) || raw <= 0) return 60;
  return Math.max(1, Math.min(3600, raw));
}

function money(val, { masked = false, currency = 'NGN', sign = '' } = {}) {
  return formatTelegramMoney(val, { masked, currency, fromMinor: false, sign });
}

function buildRevealButtonMarkup(revealId) {
  return {
    inline_keyboard: [
      [{ text: 'Reveal', callback_data: `fin:reveal:${String(revealId)}` }],
    ],
  };
}

function buildHideButtonMarkup(revealId) {
  return {
    inline_keyboard: [
      [{ text: 'Hide now', callback_data: `fin:hide:${String(revealId)}` }],
    ],
  };
}

function encodeKindCode(kind = 'expense') {
  return KIND_TO_CODE[kind] || 'e';
}

export function decodeKindCode(code = 'e') {
  if (CODE_TO_KIND[code]) return CODE_TO_KIND[code];
  if (KIND_TO_CODE[code]) return code;
  return 'expense';
}

function findCategorySlug(categories = [], categoryName = '') {
  const target = String(categoryName || '').trim().toLowerCase();
  const match = categories.find(
    (c) => String(c.name || '').trim().toLowerCase() === target
  );
  const rawSlug =
    match?.slug ||
    target.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') ||
    'myself';
  return rawSlug.slice(0, 24);
}

function buildClarificationMarkup(txId, alternatives = [], categories = []) {
  const buttons = (alternatives || []).slice(0, 3).map((alt) => {
    const slug = findCategorySlug(categories, alt.category);
    const kindCode = encodeKindCode(alt.kind);
    const label = `${KIND_LABELS[alt.kind] || 'Expense'}: ${alt.category}`.slice(0, 32);
    return {
      text: label,
      callback_data: `fin:pick:${String(txId)}:${kindCode}:${slug}`,
    };
  });

  if (buttons.length === 0) {
    return {
      inline_keyboard: [
        [
          { text: 'Expense: Myself', callback_data: `fin:pick:${String(txId)}:e:myself` },
          { text: 'Expense: Food', callback_data: `fin:pick:${String(txId)}:e:food_and_drink` },
          { text: 'Income: Income', callback_data: `fin:pick:${String(txId)}:i:income` },
        ],
      ],
    };
  }

  return {
    inline_keyboard: buttons.length <= 2 ? [buttons] : [buttons.slice(0, 2), buttons.slice(2)],
  };
}

function buildSummaryPairFromOverview(overview, { period = 'month' } = {}) {
  const met = period === 'week' ? overview.metrics.week : overview.metrics.month;
  const today = overview.metrics.today;
  const catEntries = Object.entries(met.byCategory || {})
    .filter(([k, val]) => k !== 'Income' && Number(val || 0) > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const formatFor = (masked) => {
    const catLines = catEntries
      .map(([cat, amt]) => `• ${cat}: ${money(amt, { masked })}`)
      .join('\n');
    return (
      `Today spent: ${money(today.totalExpense, { masked })}\n` +
      `${period === 'week' ? 'This week' : 'This month'}: ` +
      `Spent ${money(met.totalExpense, { masked })} · ` +
      `Earned ${money(met.totalIncome, { masked })} · ` +
      `Invested ${money(met.totalInvested, { masked })} · ` +
      `Saved ${money(met.totalSaved, { masked })}` +
      (masked ? '' : `\nSavings rate: ${met.savingsRatePct}% · Unallocated: ${money(met.unallocated ?? met.leftToUse, { masked: false })}`) +
      '\nNet worth: not tracked yet (accounts and net worth arrive with the next Treasury update).' +
      (catLines ? `\n\nTop 3 expense categories:\n${catLines}` : '\n\nNo spending logged in this period yet.')
    );
  };

  return {
    maskedText: formatFor(true),
    unmaskedText: formatFor(false),
  };
}

/**
 * Resolves effective Telegram mask status (DB preference or env default).
 */
export function resolveMaskPreference(chatState) {
  if (typeof chatState?.maskedTelegramAmounts === 'boolean') {
    return chatState.maskedTelegramAmounts;
  }
  return getTreasuryRuntimeFlags().telegramMaskDefault;
}

/**
 * Checks optional TELEGRAM_ALLOWED_USER_IDS allowlist so ONLY authorized Telegram user IDs
 * can interact with Treasury /finance commands (in-app authenticated web tester passes source='in_app_web').
 */
export function isTelegramUserAllowedForTreasury(fromUserId, { source = 'telegram' } = {}) {
  if (source === 'in_app_web') return true;
  const rawList = String(
    process.env.TELEGRAM_ALLOWED_USER_IDS ?? env.TELEGRAM_ALLOWED_USER_IDS ?? ''
  ).trim();
  if (!rawList) return true;
  const allowed = new Set(
    rawList
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (allowed.size === 0) return true;
  return allowed.has(String(fromUserId ?? '').trim());
}

function scheduleRemaskTimer(revealId, ttlMs, { fetchImpl = fetch, tokenOverride = null } = {}) {
  const key = String(revealId);
  if (activeRevealTimers.has(key)) {
    clearTimeout(activeRevealTimers.get(key));
    activeRevealTimers.delete(key);
  }
  const safeDelay = Math.max(50, Math.min(ttlMs, 3600 * 1000));
  const timer = setTimeout(() => {
    activeRevealTimers.delete(key);
    remaskTreasuryRevealById(key, { fetchImpl, tokenOverride }).catch(() => {});
  }, safeDelay);
  if (typeof timer.unref === 'function') timer.unref();
  activeRevealTimers.set(key, timer);
}

/**
 * Persists a reveal record (starts remasked for Reveal button, or active for /finance show)
 * so every Reveal / Hide now / auto re-mask edit targets the exact Telegram message.
 */
async function createRevealRecord({
  userId,
  chatId,
  maskedTitle,
  maskedText,
  revealedTitle,
  revealedText,
  status = 'remasked',
  expiresAt = null,
}) {
  const doc = await TreasuryTelegramReveal.create({
    userId,
    chatId: String(chatId || 'pending'),
    messageId: 'pending',
    expiresAt: expiresAt || new Date(Date.now() + 60 * 1000),
    maskedTitle: maskedTitle || 'Treasury Overview',
    maskedTextEnc: encryptTreasuryText(maskedText),
    revealedTitle: revealedTitle || maskedTitle || 'Treasury Overview',
    revealedTextEnc: encryptTreasuryText(revealedText),
    status,
  });

  const maskedReplyMarkup = buildRevealButtonMarkup(doc._id);
  doc.maskedReplyMarkup = maskedReplyMarkup;
  await doc.save();

  return {
    revealId: String(doc._id),
    maskedReplyMarkup,
    hideReplyMarkup: buildHideButtonMarkup(doc._id),
  };
}

/**
 * Attaches Telegram's message_id after sendDirectBotReply sends a message,
 * and arms auto-remask timer when the message started in revealed state (/finance show).
 */
export async function attachMessageIdToReveal(
  revealId,
  { chatId, messageId, autoRemask = false, ttlSeconds = null, fetchImpl = fetch, tokenOverride = null } = {}
) {
  if (!revealId || !messageId) return null;
  const ttl = getRevealTtlSeconds(ttlSeconds);
  const expiresAt = new Date(Date.now() + ttl * 1000);
  const update = {
    $set: {
      ...(chatId ? { chatId: String(chatId) } : {}),
      messageId: String(messageId),
      ...(autoRemask ? { expiresAt, status: 'active' } : {}),
    },
  };
  const updated = await TreasuryTelegramReveal.findByIdAndUpdate(revealId, update, { new: true });
  if (autoRemask && updated) {
    scheduleRemaskTimer(revealId, ttl * 1000, { fetchImpl, tokenOverride });
  }
  return updated;
}

/**
 * Re-masks one reveal record in Telegram via editMessageText using stored masked ciphertext.
 */
export async function remaskTreasuryRevealById(
  revealId,
  {
    userId = null,
    chatIdOverride = null,
    messageIdOverride = null,
    now = new Date(),
    fetchImpl = fetch,
    tokenOverride = null,
  } = {}
) {
  const key = String(revealId || '');
  if (activeRevealTimers.has(key)) {
    clearTimeout(activeRevealTimers.get(key));
    activeRevealTimers.delete(key);
  }

  const query = userId ? { _id: revealId, userId } : { _id: revealId };
  const doc = await TreasuryTelegramReveal.findOne(query);
  if (!doc) return { ok: false, code: 'not_found' };

  const targetChatId = String(chatIdOverride || doc.chatId || '').trim();
  const targetMessageId = String(messageIdOverride || doc.messageId || '').trim();
  if (!targetChatId || targetChatId === 'pending' || !targetMessageId || targetMessageId === 'pending') {
    doc.status = 'remasked';
    doc.remaskedAt = now;
    await doc.save();
    return { ok: true, skippedEdit: true, revealId: key };
  }

  const maskedText = decryptTreasuryText(doc.maskedTextEnc) || 'Amounts hidden again.';
  const replyMarkup = doc.maskedReplyMarkup || buildRevealButtonMarkup(doc._id);
  const editRes = await telegramService.editMessageText(targetChatId, targetMessageId, maskedText, {
    title: formatSourceTitle('treasury', doc.maskedTitle || 'Treasury Overview'),
    deepLinkPath: '/treasury',
    replyMarkup,
    fetchImpl,
    tokenOverride,
  });

  doc.status = editRes.ok ? 'remasked' : 'failed';
  doc.remaskedAt = editRes.ok ? now : doc.remaskedAt;
  doc.lastError = editRes.ok ? '' : String(editRes.message || 'edit failed').slice(0, 240);
  await doc.save();

  return {
    ok: Boolean(editRes.ok),
    revealId: key,
    status: doc.status,
    editRes,
  };
}

/**
 * Re-masks all currently active reveals for a user (used by `/finance hide`).
 */
export async function hideAllActiveRevealsForUser(
  userId,
  { now = new Date(), fetchImpl = fetch, tokenOverride = null } = {}
) {
  const activeDocs = await TreasuryTelegramReveal.find({ userId, status: 'active' }).lean();
  let count = 0;
  for (const doc of activeDocs) {
    const res = await remaskTreasuryRevealById(doc._id, {
      userId,
      now,
      fetchImpl,
      tokenOverride,
    });
    if (res.ok) count += 1;
  }
  return { count };
}

/**
 * Crash-safe recovery: sweeps any expired active reveals back to masked state
 * and re-arms in-memory timers for any still-unexpired active reveals on boot.
 */
export async function sweepExpiredTreasuryReveals({
  now = new Date(),
  fetchImpl = fetch,
  tokenOverride = null,
} = {}) {
  const activeDocs = await TreasuryTelegramReveal.find({ status: 'active' }).lean();
  let sweptCount = 0;
  let rearmedCount = 0;
  let failedCount = 0;

  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  for (const doc of activeDocs) {
    const expMs = doc.expiresAt ? new Date(doc.expiresAt).getTime() : 0;
    if (!expMs || expMs <= nowMs) {
      const res = await remaskTreasuryRevealById(doc._id, { now, fetchImpl, tokenOverride });
      if (res.ok) sweptCount += 1;
      else failedCount += 1;
    } else {
      scheduleRemaskTimer(doc._id, expMs - nowMs, { fetchImpl, tokenOverride });
      rearmedCount += 1;
    }
  }

  return { sweptCount, rearmedCount, failedCount };
}

/**
 * Inline callback handler for `fin:reveal:<revealId>`.
 * Edits the SAME Telegram message to reveal exact numbers + `Hide now`,
 * persists expiry, and schedules auto re-mask after REVEAL_SECONDS.
 */
export async function handleTreasuryRevealCallback(
  userId,
  revealId,
  {
    chatId = null,
    messageId = null,
    fromUserId = null,
    source = 'telegram',
    now = new Date(),
    revealSecondsOverride = null,
    fetchImpl = fetch,
    tokenOverride = null,
  } = {}
) {
  if (fromUserId !== null && !isTelegramUserAllowedForTreasury(fromUserId, { source })) {
    return { ok: false, ignored: true, message: 'Unauthorized Telegram user.' };
  }
  const doc = await TreasuryTelegramReveal.findOne({ _id: revealId, userId });
  if (!doc) return { ok: false, message: 'Reveal session expired or not found.' };

  const targetChatId = String(chatId || doc.chatId || '').trim();
  const targetMessageId = String(messageId || doc.messageId || '').trim();
  if (!targetChatId || targetChatId === 'pending' || !targetMessageId || targetMessageId === 'pending') {
    return { ok: false, message: 'Message reference unavailable.' };
  }

  let unmaskedText = doc.revealedTextEnc ? decryptTreasuryText(doc.revealedTextEnc) : '';
  if (!unmaskedText) {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    unmaskedText = buildSummaryPairFromOverview(overview, { period: 'month' }).unmaskedText;
  }

  const ttlSeconds = getRevealTtlSeconds(revealSecondsOverride);
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  const footerNote = `${unmaskedText}\n\n(Auto hides in ${ttlSeconds}s)`;

  const editRes = await telegramService.editMessageText(targetChatId, targetMessageId, footerNote, {
    title: formatSourceTitle('treasury', doc.revealedTitle || doc.maskedTitle || 'Treasury Overview'),
    deepLinkPath: '/treasury',
    replyMarkup: buildHideButtonMarkup(doc._id),
    fetchImpl,
    tokenOverride,
  });

  if (!editRes.ok) {
    doc.lastError = String(editRes.message || 'reveal edit failed').slice(0, 240);
    await doc.save();
    return { ok: false, message: editRes.message || 'Could not reveal amounts.' };
  }

  doc.chatId = targetChatId;
  doc.messageId = targetMessageId;
  doc.status = 'active';
  doc.expiresAt = expiresAt;
  doc.lastError = '';
  await doc.save();

  scheduleRemaskTimer(doc._id, ttlSeconds * 1000, { fetchImpl, tokenOverride });

  return {
    ok: true,
    revealId: String(doc._id),
    ttlSeconds,
    expiresAt,
    messageId: targetMessageId,
  };
}

/**
 * Inline callback handler for `fin:hide:<revealId>`.
 */
export async function handleTreasuryHideCallback(
  userId,
  revealId,
  { chatId = null, messageId = null, fromUserId = null, source = 'telegram', now = new Date(), fetchImpl = fetch, tokenOverride = null } = {}
) {
  if (fromUserId !== null && !isTelegramUserAllowedForTreasury(fromUserId, { source })) {
    return { ok: false, ignored: true, revealId: String(revealId), message: 'Unauthorized Telegram user.' };
  }
  const res = await remaskTreasuryRevealById(revealId, {
    userId,
    chatIdOverride: chatId,
    messageIdOverride: messageId,
    now,
    fetchImpl,
    tokenOverride,
  });
  return {
    ok: Boolean(res.ok),
    revealId: String(revealId),
    message: res.ok ? 'Amounts hidden again.' : 'Could not hide message.',
  };
}

/**
 * Facts for natural questions ("how much did I spend on food this month"):
 * entry count, biggest entry, comparison with the previous period, and % of budget used (if a budget exists).
 */
async function buildSpendingFacts(userId, { period, categoryName, forWhom, now, budgetStatuses }) {
  const todayKey = await getUserTodayKey(userId, now);
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  const [y, m] = todayKey.slice(0, 7).split('-').map(Number);
  let from;
  let prevFrom;
  let prevTo;
  if (period === 'month') {
    from = monthStart;
    prevFrom = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    prevTo = shiftDateKey(monthStart, -1);
  } else {
    const len = period === 'week' ? 7 : 1;
    from = period === 'week' ? shiftDateKey(todayKey, -6) : todayKey;
    prevFrom = shiftDateKey(from, -len);
    prevTo = shiftDateKey(from, -1);
  }
  const docs = await TreasuryTransaction.find({ userId, date: { $gte: prevFrom, $lte: todayKey } }).lean();
  const txs = docs
    .map(decryptTransactionDoc)
    .filter(
      (t) =>
        t.kind === 'expense' &&
        (!categoryName || t.category === categoryName) &&
        (!forWhom || t.forWhom === forWhom || (forWhom === 'family' && t.recipient === 'responsibilities'))
    );
  const cur = txs.filter((t) => t.date >= from);
  const prev = txs.filter((t) => t.date <= prevTo);
  const total = cur.reduce((s, t) => s + t.amount, 0);
  const prevTotal = prev.reduce((s, t) => s + t.amount, 0);
  const biggest = cur.reduce((best, t) => (!best || t.amount > best.amount ? t : best), null);
  const budget = categoryName ? budgetStatuses.find((b) => b.category === categoryName) : null;
  return {
    count: cur.length,
    biggest: biggest ? { amount: biggest.amount, date: biggest.date, category: biggest.category } : null,
    total,
    prevTotal,
    budgetPct: budget ? budget.pct : null,
    prevLabel: period === 'month' ? 'last month' : period === 'week' ? 'the previous 7 days' : 'yesterday',
  };
}

function formatSpendingFacts(f, masked) {
  const lines = [`Entries: ${f.count}`];
  if (f.biggest) {
    lines.push(
      `Biggest: ${money(f.biggest.amount, { masked })} (${f.biggest.category || 'no category'}, ${f.biggest.date})`
    );
  }
  let cmp = `vs ${f.prevLabel}: ${money(f.prevTotal, { masked })}`;
  if (f.prevTotal > 0) {
    const pct = Math.round(((f.total - f.prevTotal) / f.prevTotal) * 100);
    cmp += ` (${pct >= 0 ? '+' : ''}${pct}%)`;
  } else {
    cmp += ' (no earlier spending to compare)';
  }
  lines.push(cmp);
  if (f.budgetPct !== null && f.budgetPct !== undefined) lines.push(`Budget used: ${f.budgetPct}%`);
  return lines.join('\n');
}

/**
 * Handles `/finance ...` and `/mask ...` messages on Telegram.
 * 100% DB-grounded: every number quoted comes strictly from decrypted MongoDB transactions,
 * and every currency string passes through formatTelegramMoney.
 */
export async function handleTreasuryTelegramCommand(
  userId,
  rawQuery = '',
  { fromUserId = null, source = 'telegram', now = new Date(), chatId = null, fetchImpl = fetch, tokenOverride = null } = {}
) {
  if (!isTelegramUserAllowedForTreasury(fromUserId, { source })) {
    return { ignored: true, reason: 'user_not_allowlisted' };
  }

  const enabled = await isModuleEnabledForUser(userId, 'treasury');
  if (!enabled) {
    return {
      title: 'Treasury Paused',
      text: 'Treasury is currently turned off in Settings -> Modules. Switch it on whenever you want to log entries.',
      deepLinkPath: '/settings',
    };
  }

  await ensureUserTreasurySeeded(userId);
  const [chatState, categories] = await Promise.all([
    TreasuryChatState.findOne({ userId }),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1 }).lean(),
  ]);

  const masked = resolveMaskPreference(chatState);
  const query = String(rawQuery || '').trim();
  const lower = query.toLowerCase();
  const ttlSeconds = getRevealTtlSeconds();

  // 1. Mask toggle / status: `/mask on|off|status` or `/finance mask on|off|status`
  const maskMatch = lower.match(/^(?:mask|privacy)(?:\s+(on|off|status))?$/i);
  if (maskMatch) {
    const sub = (maskMatch[1] || 'status').toLowerCase();
    if (sub === 'status') {
      return {
        title: 'Telegram Privacy Status',
        text: masked
          ? `Mask Mode is ON. Money amounts show as •••• in Telegram with a temporary Reveal button (${ttlSeconds}s auto-hide). Send /mask off to show full numbers.`
          : 'Mask Mode is OFF. Full Naira amounts show immediately in Telegram replies without auto-hiding. Send /mask on to hide figures.',
        deepLinkPath: '/treasury',
        masked,
      };
    }

    const nextMask = sub === 'on';
    await TreasuryChatState.findOneAndUpdate(
      { userId },
      { $set: { maskedTelegramAmounts: nextMask } },
      { upsert: true }
    );
    if (!nextMask) {
      await hideAllActiveRevealsForUser(userId, { now, fetchImpl, tokenOverride }).catch(() => {});
    }
    return {
      title: 'Telegram Privacy Updated',
      text: nextMask
        ? `Mask Mode is now ON. Amounts will show as •••• with a Reveal button (${ttlSeconds}s auto-hide). Standard Telegram bot chats are cloud chats, not end-to-end encrypted.`
        : 'Mask Mode is now OFF. Full Naira figures will show immediately in /finance replies without auto-hiding.',
      deepLinkPath: '/treasury',
      masked: nextMask,
    };
  }

  // 2. Temporary unmasked view with auto re-mask: `/finance show`
  if (/^show$/i.test(lower)) {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const pair = buildSummaryPairFromOverview(overview, { period: 'month' });
    const revealedText = `${pair.unmaskedText}\n\n(Auto hides in ${ttlSeconds}s)`;
    const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
    const revealRec = await createRevealRecord({
      userId,
      chatId,
      maskedTitle: 'Treasury Overview',
      maskedText: pair.maskedText,
      revealedTitle: 'Treasury Overview',
      revealedText: pair.unmaskedText,
      status: 'active',
      expiresAt,
    });

    return {
      title: 'Treasury Overview',
      text: revealedText,
      deepLinkPath: '/treasury',
      replyMarkup: revealRec.hideReplyMarkup,
      revealMeta: {
        revealId: revealRec.revealId,
        expiresAt,
        autoRemask: true,
        maskedTitle: 'Treasury Overview',
        maskedText: pair.maskedText,
        maskedReplyMarkup: revealRec.maskedReplyMarkup,
      },
    };
  }

  // 3. Re-mask all revealed messages immediately: `/finance hide`
  if (/^hide$/i.test(lower)) {
    const { count } = await hideAllActiveRevealsForUser(userId, { now, fetchImpl, tokenOverride });
    return {
      title: 'Treasury Hidden',
      text:
        count > 0
          ? `Hidden ${count} revealed Treasury message${count === 1 ? '' : 's'} back to ••••.`
          : 'All Treasury messages are already hidden.',
      deepLinkPath: '/treasury',
    };
  }

  // 4. "none" / "nothing" reply to daily check-in
  if (/^(none|nothing|no\s+spend|0)$/i.test(lower)) {
    return {
      title: 'All Clear Today',
      text: 'Got it, zero spending logged for today. Nice quiet day for your plan.',
      deepLinkPath: '/treasury',
    };
  }

  // 5. Overview / help: `/finance` or `/finance help`
  if (!query || lower === 'help') {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const pair = buildSummaryPairFromOverview(overview, { period: 'month' });
    const examples =
      `\n\nQuick examples:\n` +
      `• /finance bought data 2000\n` +
      `• /finance freelance client 150k\n` +
      `• /finance tbill 50000\n` +
      `• /finance show | /finance hide | /mask off`;

    if (masked) {
      const maskedFull = `${pair.maskedText}${examples}`;
      const revealRec = await createRevealRecord({
        userId,
        chatId,
        maskedTitle: 'Treasury Overview',
        maskedText: maskedFull,
        revealedTitle: 'Treasury Overview',
        revealedText: `${pair.unmaskedText}${examples}`,
        status: 'remasked',
      });
      return {
        title: 'Treasury Overview',
        text: maskedFull,
        deepLinkPath: '/treasury',
        replyMarkup: revealRec.maskedReplyMarkup,
        revealMeta: {
          revealId: revealRec.revealId,
          autoRemask: false,
          maskedText: maskedFull,
          maskedReplyMarkup: revealRec.maskedReplyMarkup,
        },
      };
    }

    return {
      title: 'Treasury Overview',
      text: `${pair.unmaskedText}${examples}`,
      deepLinkPath: '/treasury',
    };
  }

  // 5b. `/finance last`, `/finance review`, `/finance networth` (card-style replies; buttons reopen the edit card)
  if (/^last(\s+\d+)?$/i.test(lower)) {
    return buildLastEntriesReply(userId, { masked });
  }
  if (/^review$/i.test(lower)) {
    return buildReviewReply(userId, { masked });
  }
  if (/^(networth|net\s*worth)$/i.test(lower)) {
    return {
      title: 'Net Worth',
      text: 'Net worth is not tracked yet. Treasury accounts, wallets and the portfolio connection arrive in the next update; until then Treasury shows Earned, Spent, Invested, Saved and Unallocated (send /finance summary).',
      deepLinkPath: '/treasury',
    };
  }

  // 6. Pending category clarification reply (text reply within 30 minutes)
  if (
    chatState?.pendingClarification?.transactionId &&
    chatState.pendingClarification.askedAt &&
    now.getTime() - new Date(chatState.pendingClarification.askedAt).getTime() < 30 * 60 * 1000
  ) {
    const matchedCat = matchCategoryFromReply(query, categories);
    if (matchedCat && !/\d{2,}/.test(query)) {
      const updated = await updateTreasuryTransaction(
        userId,
        chatState.pendingClarification.transactionId,
        {
          kind: matchedCat.kind,
          category: matchedCat.category,
          recipient: matchedCat.recipient,
          direction: matchedCat.direction,
          needsClarification: false,
        }
      );
      if (updated?.note || updated?.merchant) {
        await upsertParserRuleForUser(userId, {
          keyword: updated.merchant || updated.note,
          kind: matchedCat.kind,
          category: matchedCat.category,
        });
      }
      chatState.pendingClarification = { transactionId: null, askedAt: null, question: '' };
      await chatState.save();
      return {
        title: 'Entry Updated',
        text: `Updated ${money(updated.amount, { masked })} to ${KIND_LABELS[updated.kind] || 'Expense'}: ${updated.category}. I will remember this pattern.`,
        deepLinkPath: '/treasury',
        transaction: updated,
      };
    }
  }

  // 7. Summary / Report request (`/finance summary`, `/finance week`, `/finance month`)
  if (/^(summary|report|status|total|balance|week|month)\b/i.test(lower)) {
    const period = lower.includes('week') ? 'week' : 'month';
    const title = period === 'week' ? 'Weekly Summary' : 'Monthly Summary';
    const overview = await getTreasuryOverview(userId, { period, now });
    const pair = buildSummaryPairFromOverview(overview, { period });

    if (masked) {
      const revealRec = await createRevealRecord({
        userId,
        chatId,
        maskedTitle: title,
        maskedText: pair.maskedText,
        revealedTitle: title,
        revealedText: pair.unmaskedText,
        status: 'remasked',
      });
      return {
        title,
        text: pair.maskedText,
        deepLinkPath: '/treasury',
        replyMarkup: revealRec.maskedReplyMarkup,
        revealMeta: {
          revealId: revealRec.revealId,
          autoRemask: false,
        },
      };
    }

    return {
      title,
      text: pair.unmaskedText,
      deepLinkPath: '/treasury',
    };
  }

  // 8. Advice request (100% grounded in DB numbers; zero amounts leaked in masked mode)
  if (/^(advice|insight|tips|strategy)\b/i.test(lower)) {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const firstCard = overview.liveAdvice?.[0];
    const unmaskedAdvice = firstCard
      ? `${firstCard.title}\n\n${firstCard.body}\n\nNext step: ${firstCard.alternative}`
      : 'Log a few entries first and I will give you grounded insight based strictly on your real numbers.';

    if (masked) {
      const maskedAdvice = firstCard
        ? `${firstCard.title}\n\nAmounts hidden (••••). Tap Reveal below or check Treasury in Room Zero to view exact figures.\n\nNext step: ${firstCard.alternative}`
        : 'Amounts hidden (••••). Log a few entries first to generate your Treasury insights.';
      const revealRec = await createRevealRecord({
        userId,
        chatId,
        maskedTitle: 'Treasury Insight',
        maskedText: maskedAdvice,
        revealedTitle: 'Treasury Insight',
        revealedText: unmaskedAdvice,
        status: 'remasked',
      });
      return {
        title: 'Treasury Insight',
        text: maskedAdvice,
        deepLinkPath: '/treasury',
        replyMarkup: revealRec.maskedReplyMarkup,
        revealMeta: {
          revealId: revealRec.revealId,
          autoRemask: false,
        },
      };
    }

    return {
      title: 'Treasury Insight',
      text: unmaskedAdvice,
      deepLinkPath: '/treasury',
    };
  }

  // 9. Question answering ("how much did I spend on data this month?")
  if (/^(how\s+much|what\s+did|where\s+did)/i.test(lower) || query.endsWith('?')) {
    const period = /\b(today)\b/i.test(lower)
      ? 'today'
      : /\b(week|7\s*days)\b/i.test(lower)
      ? 'week'
      : 'month';
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const met =
      period === 'today'
        ? overview.metrics.today
        : period === 'week'
        ? overview.metrics.week
        : overview.metrics.month;

    const matchedCat = matchCategoryFromReply(query, categories);
    let qTitle = `Spending (${period})`;
    let makeQText = (mFlag) =>
      `Total spent (${period}): ${money(met.totalExpense, { masked: mFlag })} across ${met.transactionCount} entries. Earned: ${money(met.totalIncome, { masked: mFlag })}.`;

    if (matchedCat && met.byCategory[matchedCat.category] !== undefined) {
      const val = met.byCategory[matchedCat.category];
      qTitle = `${matchedCat.category} (${period})`;
      makeQText = (mFlag) =>
        `${matchedCat.category} (${period}): ${money(val, { masked: mFlag })}. Total spent across all categories (${period}): ${money(met.totalExpense, { masked: mFlag })}.`;
    } else if (/\b(girlfriend|gf|partner)\b/i.test(lower)) {
      qTitle = `Girlfriend (${period})`;
      makeQText = (mFlag) =>
        `Girlfriend (${period}): ${money(met.byRecipient.girlfriend || 0, { masked: mFlag })}.`;
    } else if (/\b(family|dad|mom|responsibilit)/i.test(lower)) {
      qTitle = `Responsibilities (${period})`;
      makeQText = (mFlag) =>
        `Responsibilities (${period}): ${money(met.byRecipient.responsibilities || 0, { masked: mFlag })}.`;
    }

    const facts = await buildSpendingFacts(userId, {
      period,
      categoryName: matchedCat && met.byCategory[matchedCat.category] !== undefined ? matchedCat.category : '',
      forWhom: /\b(girlfriend|gf|partner)\b/i.test(lower)
        ? 'girlfriend'
        : /\b(family|dad|mom|responsibilit)/i.test(lower)
        ? 'family'
        : '',
      now,
      budgetStatuses: overview.metrics.month.budgetStatuses || [],
    });
    const baseMakeQText = makeQText;
    makeQText = (mFlag) => `${baseMakeQText(mFlag)}\n${formatSpendingFacts(facts, mFlag)}`;

    if (masked) {
      const mText = makeQText(true);
      const uText = makeQText(false);
      const revealRec = await createRevealRecord({
        userId,
        chatId,
        maskedTitle: qTitle,
        maskedText: mText,
        revealedTitle: qTitle,
        revealedText: uText,
        status: 'remasked',
      });
      return {
        title: qTitle,
        text: mText,
        deepLinkPath: '/treasury',
        replyMarkup: revealRec.maskedReplyMarkup,
        revealMeta: {
          revealId: revealRec.revealId,
          autoRemask: false,
        },
      };
    }

    return {
      title: qTitle,
      text: makeQText(false),
      deepLinkPath: '/treasury',
    };
  }

  // 10. Free text -> button-driven classification card (nothing is saved until the user taps Save)
  return createClassificationCard(userId, query, { now, chatId });
}

/**
 * Handles new `fin:pick:<txId>:<kindCode>:<catSlug>` inline clarification button AND learns rule.
 */
export async function handleTreasuryPickCallback(userId, txId, kindOrCode, catSlug) {
  const kind = decodeKindCode(kindOrCode);
  const categories = await TreasuryCategory.find({ userId }).lean();
  const cat =
    categories.find((c) => c.slug === catSlug) ||
    categories.find((c) => findCategorySlug([c], c.name) === catSlug);
  if (!cat) return { ok: false, message: 'Category not found.' };

  const updated = await updateTreasuryTransaction(userId, txId, {
    kind,
    category: cat.name,
    recipient: cat.defaultRecipient || 'me',
    direction: kindToDirection(kind),
    needsClarification: false,
  });

  if (updated?.merchant || updated?.note) {
    await upsertParserRuleForUser(userId, {
      keyword: updated.merchant || updated.note,
      kind,
      category: cat.name,
    });
  }

  await TreasuryChatState.updateOne(
    { userId },
    { $set: { pendingClarification: { transactionId: null, askedAt: null, question: '' } } }
  );

  return {
    ok: true,
    transaction: updated,
    kind,
    kindLabel: KIND_LABELS[kind] || 'Expense',
    categoryName: cat.name,
  };
}

/**
 * Legacy `fin:cat:<txId>:<catSlug>` callback handler kept backward-compatible and upgraded to learn rules.
 */
export async function handleTreasuryCategoryCallback(userId, txId, catSlug) {
  const cat = await TreasuryCategory.findOne({ userId, slug: catSlug }).lean();
  if (!cat) return { ok: false, message: 'Category not found.' };

  const kind = cat.defaultKind || (cat.direction === 'income' ? 'income' : 'expense');
  const updated = await updateTreasuryTransaction(userId, txId, {
    kind,
    category: cat.name,
    recipient: cat.defaultRecipient || 'me',
    direction: kindToDirection(kind),
    needsClarification: false,
  });

  if (updated?.merchant || updated?.note) {
    await upsertParserRuleForUser(userId, {
      keyword: updated.merchant || updated.note,
      kind,
      category: cat.name,
    });
  }

  await TreasuryChatState.updateOne(
    { userId },
    { $set: { pendingClarification: { transactionId: null, askedAt: null, question: '' } } }
  );

  return { ok: true, transaction: updated, kind, categoryName: cat.name };
}

export async function hasPendingTreasuryClarification(userId, nowMs = Date.now()) {
  const st = await TreasuryChatState.findOne({ userId }).select('pendingClarification').lean();
  if (!st?.pendingClarification?.transactionId || !st.pendingClarification.askedAt) return false;
  return nowMs - new Date(st.pendingClarification.askedAt).getTime() < 30 * 60 * 1000;
}
