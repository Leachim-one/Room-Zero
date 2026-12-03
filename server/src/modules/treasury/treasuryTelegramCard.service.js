import mongoose from 'mongoose';
import { TreasuryPendingEntry } from './TreasuryPendingEntry.model.js';
import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryAccount } from './TreasuryAccount.model.js';
import { TreasuryTransaction } from './TreasuryTransaction.model.js';
import { User } from '../../models/User.js';
import {
  getTreasuryOverview,
  createTreasuryTransaction,
  updateTreasuryTransaction,
  deleteTreasuryTransaction,
  upsertParserRuleForUser,
  getUserParserContext,
  getUserTodayKey,
  getUserTreasuryTaxonomy,
  getTreasuryRuntimeFlags,
  decryptTransactionDoc,
  getReviewEntries,
} from './treasury.service.js';
import { parseEntry, parseBankAlertText, kindToDirection, shiftDateKey } from './treasuryParser.js';
import { mapForWhomToRecipient } from './treasuryTaxonomy.js';
import { formatTelegramMoney, MASKED_AMOUNT_PLACEHOLDER } from './treasuryMoneyFormatter.js';
import { encryptTreasuryText, decryptTreasuryText } from './treasuryCrypto.js';
import * as telegramService from '../../services/telegram.service.js';
import { formatSourceTitle } from '../../services/telegramComposer.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { env } from '../../config/env.js';

/**
 * Telegram button-driven classification card (Phase 2).
 *
 * - `/finance <free text>` creates ONE pending card (encrypted, 30 min expiry) that is edited in place.
 * - The rule-based parser only PRE-SELECTS buttons. Nothing is written to the ledger until the user taps Save.
 * - No AI is used anywhere here (so "Never send finance data to AI" is trivially honoured).
 * - Nothing in this file logs amounts or notes.
 *
 * callback_data (<= 64 bytes): `fin:c:<pendingId 24>:<code>[:<arg>]`, `fin:e:<txId 24>[:s]`.
 */

export const CARD_TTL_MS = 30 * 60 * 1000;
export const UNDO_WINDOW_MS = 60 * 1000;
export const CATEGORY_PAGE_SIZE = 9;

const TYPE_ORDER = ['expense', 'income', 'savings', 'investment', 'transfer'];
const TYPE_LABEL = {
  expense: 'Expense',
  income: 'Income',
  savings: 'Savings',
  investment: 'Investment',
  transfer: 'Transfer',
};
const BUCKET_LABEL = {
  expense: 'Spent',
  income: 'Earned',
  investment: 'Invested',
  savings: 'Saved',
  transfer: 'Transfers',
};
const BUCKET_FIELD = {
  expense: 'totalExpense',
  income: 'totalIncome',
  investment: 'totalInvested',
  savings: 'totalSaved',
};
const FW_ORDER = [
  { code: 'm', value: 'myself', label: 'Myself' },
  { code: 'g', value: 'girlfriend', label: 'Girlfriend' },
  { code: 'f', value: 'family', label: 'Family' },
  { code: 'o', value: 'others', label: 'Others' },
  { code: 'n', value: '', label: 'None' },
];
const DETECTED_LABEL = {
  prefix: 'prefix / keyword',
  selected: 'selected button',
  learned: 'learned mapping',
  history: 'your history',
  keyword: 'keyword',
  default: 'default',
};

function money(val, masked, currency = 'NGN', sign = '') {
  return formatTelegramMoney(val, { masked, currency, fromMinor: false, sign });
}

function maskNumbersInText(text) {
  return String(text || '').replace(/[₦]?\+?\d[\d,.]*\s?[kKmM]?(?![A-Za-z])/g, MASKED_AMOUNT_PLACEHOLDER);
}

/** Every distinct amount-like token in the text (ISO/slash dates removed first). */
export function extractAmountCandidates(text = '') {
  const cleaned = String(text || '')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ');
  const re = /(?<![\w.,])(?:₦|NGN\s?|N(?=\d))?\+?\d[\d,]*(?:\.\d+)?\s?[kKmM]?(?![\w])/g;
  const seen = new Set();
  const out = [];
  for (const m of cleaned.matchAll(re)) {
    const raw = m[0].trim();
    const body = raw.replace(/^(?:₦|NGN\s?|N)/i, '').replace(/^\+/, '').replace(/[,\s]/g, '');
    const parts = body.match(/^(\d+(?:\.\d+)?)([km])?$/i);
    if (!parts) continue;
    let value = Number(parts[1]);
    const suffix = (parts[2] || '').toLowerCase();
    if (suffix === 'k') value *= 1000;
    if (suffix === 'm') value *= 1000000;
    if (!Number.isFinite(value) || value <= 0) continue;
    value = Math.round(value * 100) / 100;
    if (seen.has(value)) continue;
    seen.add(value);
    out.push({ value, raw });
  }
  return out;
}

export function resolveMask(chatState) {
  if (typeof chatState?.maskedTelegramAmounts === 'boolean') return chatState.maskedTelegramAmounts;
  return getTreasuryRuntimeFlags().telegramMaskDefault;
}

function timeLabel(tz, now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
  } catch {
    return '';
  }
}

function categoriesFor(taxonomy, type) {
  return (taxonomy?.categoriesByType?.[type] || []).filter((c) => !c.archived);
}

function categoryIsValid(taxonomy, type, category) {
  if (!category) return false;
  return categoriesFor(taxonomy, type).some((c) => c.name === category);
}

/* ------------------------------------------------------------------ */
/* Pure formatting / keyboard builders (unit-tested)                   */
/* ------------------------------------------------------------------ */

export function formatCardText(state, { masked = false, currency = 'NGN' } = {}) {
  if (state.stage === 'pick_amount') {
    return (
      'Which number is the amount?\n\n' +
      `Note: ${masked ? maskNumbersInText(state.note) : state.note}\n\n` +
      'Tap the right amount below.'
    );
  }
  const lines = [];
  lines.push(`Type: ${TYPE_LABEL[state.type] || 'Expense'}`);
  lines.push(`Amount: ${money(state.amount, masked, currency)}`);
  lines.push(`Category: ${state.category || '— pick one ⚠️'}`);
  lines.push(`For whom: ${state.forWhom ? FW_ORDER.find((f) => f.value === state.forWhom)?.label || state.forWhom : 'None'}`);
  lines.push(`Account: ${state.accountName || 'Default account'}`);
  lines.push(`Date: ${state.date}${state.time ? ` ${state.time}` : ''} (${state.tz})`);
  lines.push(`Note: ${masked ? maskNumbersInText(state.note) : state.note}`);
  lines.push(
    `Detected by: ${DETECTED_LABEL[state.detectedBy] || 'default'}${state.uncertain ? ' ⚠️ please double-check' : ''}`
  );
  if (state.editTxId) lines.push('Editing a saved entry.');
  if (state.confirmRetype && state.origType && state.origType !== state.type) {
    lines.push(
      `\n⚠️ This moves ${money(state.amount, masked, currency)} out of ${BUCKET_LABEL[state.origType]} and into ${BUCKET_LABEL[state.type]}. Tap Confirm re-type to apply.`
    );
  }
  if (state.awaitingPrompt) lines.push(`\n✏️ ${state.awaitingPrompt}`);
  return lines.join('\n');
}

export function formatSavedText(state, { masked = false, currency = 'NGN' } = {}) {
  const lines = [
    `Saved ✓  ${TYPE_LABEL[state.type]} · ${state.category || 'no category'}${state.forWhom ? ` · for ${state.forWhom}` : ''}`,
    `${money(state.amount, masked, currency)} on ${state.date}`,
  ];
  if (state.effect) {
    lines.push(
      `${state.effect.label} this month: ${money(state.effect.before, masked, currency)} → ${money(state.effect.after, masked, currency)}`
    );
  }
  if (state.remembered) lines.push('Remembered for next time ✓');
  return lines.join('\n');
}

export function buildCardKeyboard(state, taxonomy, accounts = []) {
  const pid = state.pid;
  const cb = (code, arg = '') => `fin:c:${pid}:${code}${arg ? `:${arg}` : ''}`;

  if (state.stage === 'pick_amount') {
    const row = (state.candidates || []).slice(0, 6).map((c, i) => ({
      text: state.masked ? `Amount ${i + 1}` : String(c.raw).slice(0, 20),
      callback_data: cb('ap', String(i)),
    }));
    return {
      inline_keyboard: [row, [{ text: '❌ Cancel', callback_data: cb('no') }]],
    };
  }

  const mark = (on, label) => (on ? `✓ ${label}` : label);
  const rows = [];
  rows.push(
    TYPE_ORDER.slice(0, 3).map((t) => ({
      text: mark(state.type === t, TYPE_LABEL[t]),
      callback_data: cb('t', t[0] === 'i' && t === 'investment' ? 'v' : t[0]),
    }))
  );
  rows.push(
    TYPE_ORDER.slice(3).map((t) => ({
      text: mark(state.type === t, TYPE_LABEL[t]),
      callback_data: cb('t', t === 'investment' ? 'v' : t[0]),
    }))
  );

  const cats = categoriesFor(taxonomy, state.type);
  const pages = Math.max(1, Math.ceil(cats.length / CATEGORY_PAGE_SIZE));
  const page = Math.min(Math.max(0, state.catPage || 0), pages - 1);
  const slice = cats.slice(page * CATEGORY_PAGE_SIZE, (page + 1) * CATEGORY_PAGE_SIZE);
  for (let i = 0; i < slice.length; i += 3) {
    rows.push(
      slice.slice(i, i + 3).map((c) => ({
        text: mark(state.category === c.name, c.name).slice(0, 28),
        callback_data: cb('c', String(c.slug || '').slice(0, 24)),
      }))
    );
  }
  if (pages > 1) {
    rows.push([
      { text: `More… (${page + 1}/${pages})`, callback_data: cb('mc', String((page + 1) % pages)) },
    ]);
  }

  rows.push(
    FW_ORDER.map((f) => ({
      text: mark((state.forWhom || '') === f.value, f.label),
      callback_data: cb('w', f.code),
    }))
  );

  const defaultAccounts = (accounts || []).filter((a) => a.isDefault).slice(0, 1);
  const acctList = defaultAccounts.length ? defaultAccounts : (accounts || []).slice(0, 1);
  if (acctList.length) {
    rows.push(
      acctList.map((a) => ({
        text: mark(String(state.accountId || '') === String(a.id), `🏦 ${a.name}`).slice(0, 28),
        callback_data: cb('a', String(a.id)),
      }))
    );
  }

  rows.push([
    { text: '✏️ Amount', callback_data: cb('x', 'a') },
    { text: '✏️ Date', callback_data: cb('x', 'd') },
    { text: '✏️ Note', callback_data: cb('x', 'n') },
  ]);
  const needsRetypeConfirm = state.editTxId && state.origType !== state.type && state.confirmRetype;
  rows.push([
    {
      text: needsRetypeConfirm ? '✅ Confirm re-type' : state.editTxId ? '✅ Save changes' : '✅ Save',
      callback_data: cb('ok'),
    },
    { text: '❌ Cancel', callback_data: cb('no') },
  ]);
  return { inline_keyboard: rows };
}

function buildSavedKeyboard(state, { canUndo = true } = {}) {
  const row = [];
  if (canUndo) row.push({ text: '↩️ Undo (60s)', callback_data: `fin:c:${state.pid}:un` });
  if (!state.remembered && state.note) {
    row.push({ text: '🧠 Remember this', callback_data: `fin:c:${state.pid}:rm` });
  }
  return { inline_keyboard: row.length ? [row] : [] };
}

/* ------------------------------------------------------------------ */
/* Persistence helpers                                                 */
/* ------------------------------------------------------------------ */

function encodeState(state) {
  return encryptTreasuryText(JSON.stringify(state));
}

function decodeState(doc) {
  try {
    return JSON.parse(decryptTreasuryText(doc.stateEnc) || '{}');
  } catch {
    return {};
  }
}

async function loadContext(userId) {
  const [taxonomy, accountDocs, chatState] = await Promise.all([
    getUserTreasuryTaxonomy(userId),
    TreasuryAccount.find({ userId, archived: { $ne: true } }).sort({ isDefault: -1, name: 1 }).lean(),
    TreasuryChatState.findOne({ userId }).lean(),
  ]);
  const accounts = accountDocs.map((a) => ({
    id: String(a._id),
    name: a.name,
    isDefault: Boolean(a.isDefault),
  }));
  return { taxonomy, accounts, masked: resolveMask(chatState) };
}

async function persistState(doc, state, patch = {}) {
  doc.stateEnc = encodeState(state);
  Object.assign(doc, patch);
  await doc.save();
}

async function renderCard(doc, state, ctx, { fetchImpl = fetch, tokenOverride = null } = {}) {
  const view = { ...state, pid: String(doc._id), masked: ctx.masked };
  const text = formatCardText(view, { masked: ctx.masked });
  const replyMarkup = buildCardKeyboard(view, ctx.taxonomy, ctx.accounts);
  return telegramService.editMessageText(doc.chatId, doc.messageId, text, {
    title: formatSourceTitle('treasury', state.editTxId ? 'Edit Entry' : 'Classify Entry'),
    deepLinkPath: '/treasury',
    replyMarkup,
    fetchImpl,
    tokenOverride,
  });
}

async function renderSaved(doc, state, ctx, opts = {}, { canUndo = true, title = 'Entry Saved' } = {}) {
  const view = { ...state, pid: String(doc._id) };
  return telegramService.editMessageText(
    doc.chatId,
    doc.messageId,
    formatSavedText(view, { masked: ctx.masked }),
    {
      title: formatSourceTitle('treasury', title),
      deepLinkPath: '/treasury',
      replyMarkup: buildSavedKeyboard(view, { canUndo }),
      fetchImpl: opts.fetchImpl || fetch,
      tokenOverride: opts.tokenOverride || null,
    }
  );
}

async function renderTerminal(doc, text, title, opts = {}) {
  return telegramService.editMessageText(doc.chatId, doc.messageId, text, {
    title: formatSourceTitle('treasury', title),
    deepLinkPath: '/treasury',
    replyMarkup: { inline_keyboard: [] },
    fetchImpl: opts.fetchImpl || fetch,
    tokenOverride: opts.tokenOverride || null,
  });
}

/* ------------------------------------------------------------------ */
/* Card creation                                                       */
/* ------------------------------------------------------------------ */

async function buildBaseState(userId, { now }) {
  const [user, todayKey] = await Promise.all([
    User.findById(userId).select('timezone').lean(),
    getUserTodayKey(userId, now),
  ]);
  const tz = sanitizeTimezone(user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  return { tz, todayKey, time: timeLabel(tz, now) };
}

function pickDefaultAccount(accounts) {
  return accounts.find((a) => a.isDefault) || accounts[0] || null;
}

/**
 * Called for `/finance <free text>`. Returns a reply object for the bot layer, plus `cardMeta.pendingId`
 * so the bot can attach the Telegram message id after sending.
 */
export async function createClassificationCard(userId, query, { now = new Date(), chatId = null } = {}) {
  const [ctx, base, parserCtx] = await Promise.all([
    loadContext(userId),
    buildBaseState(userId, { now }),
    getUserParserContext(userId, { now }),
  ]);

  const alert = parseBankAlertText(query, parserCtx);
  const candidates = extractAmountCandidates(query);
  const guess = alert || parseEntry(query, { ...parserCtx, source: 'telegram' });

  if (!guess?.amount && candidates.length === 0) {
    return {
      title: 'Amount Needed',
      text: 'I could not find an amount. Send it with a number, for example "/finance money spent on girlfriend 20000", "/finance freelance 150k" or "/finance +150000 salary".',
      deepLinkPath: '/treasury',
    };
  }

  const ambiguous = !alert && candidates.length >= 2;
  const type = TYPE_ORDER.includes(guess?.kind) ? guess.kind : 'expense';
  const category = categoryIsValid(ctx.taxonomy, type, guess?.category) ? guess.category : '';
  const account = pickDefaultAccount(ctx.accounts);

  const state = {
    v: 1,
    stage: ambiguous ? 'pick_amount' : 'card',
    type,
    amount: ambiguous ? null : guess?.amount || candidates[0].value,
    candidates: ambiguous ? candidates.slice(0, 6) : [],
    category,
    forWhom: guess?.forWhom || '',
    accountId: account?.id || null,
    accountName: account?.name || '',
    date: guess?.date || base.todayKey,
    time: base.time,
    tz: base.tz,
    note: String(query).trim().slice(0, 300),
    detectedBy: guess?.detectedBy || 'default',
    uncertain: Boolean(guess?.needsClarification) || !category,
    catPage: 0,
    editTxId: null,
    origType: null,
    confirmRetype: false,
    remembered: false,
  };

  const doc = await TreasuryPendingEntry.create({
    userId,
    chatId: String(chatId ?? 'pending'),
    stateEnc: encodeState(state),
    expiresAt: new Date(now.getTime() + CARD_TTL_MS),
  });

  const view = { ...state, pid: String(doc._id), masked: ctx.masked };
  return {
    title: 'Classify Entry',
    text: formatCardText(view, { masked: ctx.masked }),
    deepLinkPath: '/treasury',
    replyMarkup: buildCardKeyboard(view, ctx.taxonomy, ctx.accounts),
    cardMeta: { pendingId: String(doc._id) },
  };
}

/** Opens the same card for an already-saved entry (from /finance last or /finance review). */
export async function createEditCardForTransaction(
  userId,
  txId,
  { now = new Date(), chatId = null, useSuggestion = false } = {}
) {
  if (!mongoose.isValidObjectId(String(txId))) return { ok: false, message: 'Invalid entry.' };
  const raw = await TreasuryTransaction.findOne({ _id: txId, userId }).lean();
  if (!raw) return { ok: false, message: 'Entry not found.' };
  const tx = decryptTransactionDoc(raw);
  const [ctx, base] = await Promise.all([loadContext(userId), buildBaseState(userId, { now })]);

  let suggestion = null;
  if (useSuggestion) {
    const review = await getReviewEntries(userId);
    suggestion = review.flaggedTransactions.find((f) => String(f.id) === String(txId))?.suggestion || null;
  }
  const type = suggestion?.type || tx.kind;
  const state = {
    v: 1,
    stage: 'card',
    type,
    amount: tx.amount,
    candidates: [],
    category: categoryIsValid(ctx.taxonomy, type, suggestion?.category ?? tx.category)
      ? suggestion?.category ?? tx.category
      : '',
    forWhom: suggestion ? suggestion.forWhom || '' : tx.forWhom || '',
    accountId: tx.accountId || null,
    accountName: ctx.accounts.find((a) => a.id === String(tx.accountId))?.name || pickDefaultAccount(ctx.accounts)?.name || '',
    date: tx.date,
    time: '',
    tz: base.tz,
    note: String(tx.note || tx.merchant || '').slice(0, 300),
    detectedBy: suggestion ? 'default' : 'default',
    uncertain: Boolean(suggestion),
    catPage: 0,
    editTxId: String(txId),
    origType: tx.kind,
    confirmRetype: false,
    remembered: false,
  };
  const doc = await TreasuryPendingEntry.create({
    userId,
    chatId: String(chatId ?? 'pending'),
    stateEnc: encodeState(state),
    expiresAt: new Date(now.getTime() + CARD_TTL_MS),
  });
  const view = { ...state, pid: String(doc._id), masked: ctx.masked };
  return {
    ok: true,
    title: 'Edit Entry',
    text: formatCardText(view, { masked: ctx.masked }),
    deepLinkPath: '/treasury',
    replyMarkup: buildCardKeyboard(view, ctx.taxonomy, ctx.accounts),
    cardMeta: { pendingId: String(doc._id) },
  };
}

export async function attachMessageIdToCard(pendingId, { chatId, messageId }) {
  if (!pendingId || !messageId) return null;
  return TreasuryPendingEntry.findByIdAndUpdate(
    pendingId,
    { $set: { messageId: String(messageId), ...(chatId ? { chatId: String(chatId) } : {}) } },
    { new: true }
  );
}

/* ------------------------------------------------------------------ */
/* Callback + text-reply handling                                      */
/* ------------------------------------------------------------------ */

const alertRes = (text) => ({ ok: false, text, showAlert: true });
const toastRes = (text) => ({ ok: true, text, showAlert: false });

async function computeEffect(userId, type, now) {
  const field = BUCKET_FIELD[type];
  if (!field) return null;
  const ov = await getTreasuryOverview(userId, { period: 'month', now });
  return { label: BUCKET_LABEL[type], value: Number(ov.metrics.month[field] || 0) };
}

export async function handleTreasuryCardCallback(
  userId,
  data,
  { chatId = null, messageId = null, now = new Date(), fetchImpl = fetch, tokenOverride = null } = {}
) {
  const parts = String(data || '').split(':');
  // fin:c:<pid>:<code>[:<arg>]
  const pid = parts[2];
  const code = parts[3];
  const arg = parts[4] || '';
  if (!pid || !mongoose.isValidObjectId(pid) || !code) return alertRes('That button is no longer valid.');

  const doc = await TreasuryPendingEntry.findOne({ _id: pid, userId });
  if (!doc) return alertRes('This card expired. Send /finance again.');
  if (chatId !== null && String(doc.chatId) !== 'pending' && String(doc.chatId) !== String(chatId)) {
    return alertRes('This card belongs to another chat.');
  }
  if (messageId && !doc.messageId) doc.messageId = String(messageId);
  const opts = { fetchImpl, tokenOverride };
  const ctx = await loadContext(userId);
  const state = decodeState(doc);

  // Actions allowed after saving
  if (doc.status === 'saved' || doc.status === 'undone' || doc.status === 'cancelled') {
    if (code === 'un' && doc.status === 'saved') {
      if (!doc.undoUntil || doc.undoUntil.getTime() < now.getTime()) {
        await renderSaved(doc, state, ctx, opts, { canUndo: false });
        return alertRes('The 60 second undo window has passed. Use /finance last to edit it.');
      }
      if (!state.editTxId) {
        await deleteTreasuryTransaction(userId, doc.savedTransactionId);
      } else {
        return alertRes('Edits cannot be undone with this button. Use /finance last to edit again.');
      }
      doc.status = 'undone';
      await doc.save();
      await renderTerminal(doc, 'Entry undone and removed ✓', 'Entry Undone', opts);
      return toastRes('Entry undone.');
    }
    if (code === 'rm' && doc.status === 'saved') {
      if (state.remembered) return toastRes('Already remembered.');
      await upsertParserRuleForUser(userId, {
        keyword: state.note,
        kind: state.type,
        category: state.category || '',
        forWhom: state.forWhom || '',
      });
      state.remembered = true;
      await persistState(doc, state);
      await renderSaved(doc, state, ctx, opts, {
        canUndo: Boolean(doc.undoUntil && doc.undoUntil.getTime() > now.getTime() && !state.editTxId),
      });
      return toastRes('Remembered for next time.');
    }
    return alertRes(
      doc.status === 'saved'
        ? 'Already saved ✓ (no duplicate was created).'
        : doc.status === 'undone'
        ? 'That entry was undone. Send /finance again.'
        : 'That card was cancelled.'
    );
  }

  if (doc.status === 'saving') return alertRes('Saving… one moment.');
  if (doc.expiresAt.getTime() < now.getTime()) return alertRes('This card expired. Send /finance again.');

  switch (code) {
    case 'ap': {
      const picked = (state.candidates || [])[Number(arg)];
      if (!picked) return alertRes('Pick one of the listed amounts.');
      state.amount = picked.value;
      state.stage = 'card';
      state.candidates = [];
      break;
    }
    case 't': {
      const map = { e: 'expense', i: 'income', s: 'savings', v: 'investment', t: 'transfer' };
      const next = map[arg];
      if (!next) return alertRes('Unknown type.');
      state.type = next;
      state.confirmRetype = false;
      state.catPage = 0;
      if (!categoryIsValid(ctx.taxonomy, next, state.category)) state.category = '';
      break;
    }
    case 'c': {
      const cat = categoriesFor(ctx.taxonomy, state.type).find((c) => String(c.slug).slice(0, 24) === arg);
      if (!cat) return alertRes('That category was archived or removed. Tap another.');
      state.category = cat.name;
      state.uncertain = false;
      break;
    }
    case 'mc':
      state.catPage = Math.max(0, Number(arg) || 0);
      break;
    case 'w': {
      const fw = FW_ORDER.find((f) => f.code === arg);
      if (!fw) return alertRes('Unknown option.');
      state.forWhom = fw.value;
      break;
    }
    case 'a': {
      const acct = ctx.accounts.find((a) => a.id === arg);
      if (!acct) return alertRes('Account not found.');
      state.accountId = acct.id;
      state.accountName = acct.name;
      break;
    }
    case 'x': {
      const field = { a: 'amount', d: 'date', n: 'note' }[arg];
      if (!field) return alertRes('Unknown edit.');
      const prompts = {
        amount: 'Reply with the new amount (for example 20000 or 20k).',
        date: 'Reply with the date as YYYY-MM-DD, or "today" / "yesterday".',
        note: 'Reply with the new note text.',
      };
      // Only one awaiting field at a time
      doc.awaiting = field;
      state.awaitingPrompt = prompts[field];
      await persistState(doc, state);
      await renderCard(doc, state, ctx, opts);
      return toastRes(prompts[field]);
    }
    case 'no': {
      doc.status = 'cancelled';
      doc.awaiting = null;
      await doc.save();
      await renderTerminal(doc, 'Cancelled. Nothing was saved.', 'Entry Cancelled', opts);
      return toastRes('Cancelled.');
    }
    case 'ok':
      return saveCard(doc, state, ctx, { userId, now, opts });
    default:
      return alertRes('Unknown button.');
  }

  delete state.awaitingPrompt;
  doc.awaiting = null;
  await persistState(doc, state);
  await renderCard(doc, state, ctx, opts);
  return toastRes('Updated.');
}

async function saveCard(doc, state, ctx, { userId, now, opts }) {
  if (state.stage === 'pick_amount' || !state.amount) return alertRes('Pick the amount first.');
  if (!state.type) return alertRes('Pick a type first.');
  if (categoriesFor(ctx.taxonomy, state.type).length > 0 && !state.category) {
    return alertRes('Pick a category before saving.');
  }

  // Re-typing an existing entry: show the effect and require a second tap (same guardrail as the web app)
  if (state.editTxId && state.origType !== state.type && !state.confirmRetype) {
    state.confirmRetype = true;
    await persistState(doc, state);
    await renderCard(doc, state, ctx, opts);
    return alertRes(
      `This moves ${money(state.amount, ctx.masked)} out of ${BUCKET_LABEL[state.origType]} and into ${BUCKET_LABEL[state.type]}. Tap Confirm re-type to apply.`
    );
  }

  // Idempotent claim: only one tap can ever move pending -> saving
  const claimed = await TreasuryPendingEntry.findOneAndUpdate(
    { _id: doc._id, userId, status: 'pending' },
    { $set: { status: 'saving' } }
  );
  if (!claimed) return alertRes('Already saved ✓ (no duplicate was created).');

  try {
    const before = await computeEffect(userId, state.type, now);
    let txId;
    if (state.editTxId) {
      const updated = await updateTreasuryTransaction(
        userId,
        state.editTxId,
        {
          type: state.type,
          category: state.category || '',
          forWhom: state.forWhom || '',
          amount: state.amount,
          date: state.date,
          note: state.note,
          learnMapping: false,
          editReason: 'Edited via Telegram',
        },
        { now }
      );
      txId = updated?.id || state.editTxId;
    } else {
      const created = await createTreasuryTransaction(
        userId,
        {
          amount: state.amount,
          kind: state.type,
          direction: kindToDirection(state.type),
          category: state.category || '',
          forWhom: state.forWhom || '',
          recipient: mapForWhomToRecipient(state.forWhom || '', state.category || ''),
          accountId: state.accountId || undefined,
          note: state.note,
          date: state.date,
          source: 'telegram',
          confidence: 1,
          needsClarification: false,
          idempotencyKey: `tgcard:${String(doc._id)}`,
        },
        { now }
      );
      txId = created.id;
    }
    const after = await computeEffect(userId, state.type, now);
    state.effect = after ? { label: after.label, before: before?.value ?? 0, after: after.value } : null;
    delete state.awaitingPrompt;
    doc.status = 'saved';
    doc.awaiting = null;
    doc.savedTransactionId = txId;
    doc.undoUntil = new Date(now.getTime() + UNDO_WINDOW_MS);
    await persistState(doc, state);
    await renderSaved(doc, state, ctx, opts, {
      canUndo: !state.editTxId,
      title: state.editTxId ? 'Entry Updated' : 'Entry Saved',
    });
    return toastRes(state.editTxId ? 'Updated ✓' : 'Saved ✓');
  } catch (err) {
    await TreasuryPendingEntry.updateOne({ _id: doc._id, status: 'saving' }, { $set: { status: 'pending' } });
    return alertRes(String(err?.message || 'Could not save. Try again.').slice(0, 180));
  }
}

export async function hasAwaitingTreasuryEdit(userId, nowMs = Date.now()) {
  const found = await TreasuryPendingEntry.exists({
    userId,
    status: 'pending',
    awaiting: { $ne: null },
    expiresAt: { $gt: new Date(nowMs) },
  });
  return Boolean(found);
}

/** Applies a plain-text reply to the card that is waiting for amount / date / note. */
export async function handleTreasuryEditReply(
  userId,
  text,
  { now = new Date(), fetchImpl = fetch, tokenOverride = null } = {}
) {
  const doc = await TreasuryPendingEntry.findOne({
    userId,
    status: 'pending',
    awaiting: { $ne: null },
    expiresAt: { $gt: now },
  }).sort({ updatedAt: -1 });
  if (!doc) return { ok: false, handled: false };

  const state = decodeState(doc);
  const reply = String(text || '').trim();
  const field = doc.awaiting;

  if (field === 'amount') {
    const cands = extractAmountCandidates(reply);
    if (cands.length !== 1) {
      return { ok: false, handled: true, text: 'Send a single amount, for example 20000 or 20k.' };
    }
    state.amount = cands[0].value;
  } else if (field === 'date') {
    const lower = reply.toLowerCase();
    const todayKey = await getUserTodayKey(userId, now);
    if (lower === 'today') state.date = todayKey;
    else if (lower === 'yesterday') state.date = shiftDateKey(todayKey, -1);
    else if (/^\d{4}-\d{2}-\d{2}$/.test(reply) && !Number.isNaN(Date.parse(reply))) state.date = reply;
    else return { ok: false, handled: true, text: 'Send a date like 2026-12-03, or "today" / "yesterday".' };
  } else if (field === 'note') {
    if (!reply) return { ok: false, handled: true, text: 'Send the note text.' };
    state.note = reply.slice(0, 300);
  }

  delete state.awaitingPrompt;
  doc.awaiting = null;
  await persistState(doc, state);
  const ctx = await loadContext(userId);
  if (doc.messageId) await renderCard(doc, state, ctx, { fetchImpl, tokenOverride });
  return { ok: true, handled: true, text: null };
}

/* ------------------------------------------------------------------ */
/* /finance last  and  /finance review                                  */
/* ------------------------------------------------------------------ */

export async function buildLastEntriesReply(userId, { masked = false } = {}) {
  const docs = await TreasuryTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(5).lean();
  if (docs.length === 0) {
    return { title: 'Last Entries', text: 'No entries yet. Send /finance with an amount to log one.', deepLinkPath: '/treasury' };
  }
  const txs = docs.map(decryptTransactionDoc);
  const lines = txs.map(
    (t, i) =>
      `${i + 1}. ${t.date} · ${TYPE_LABEL[t.kind] || 'Expense'} · ${t.category || 'no category'}${t.forWhom ? ` · for ${t.forWhom}` : ''} · ${money(t.amount, masked)}`
  );
  return {
    title: 'Last Entries',
    text: lines.join('\n'),
    deepLinkPath: '/treasury',
    replyMarkup: {
      inline_keyboard: txs.map((t, i) => [{ text: `✏️ Edit #${i + 1}`, callback_data: `fin:e:${t.id}` }]),
    },
  };
}

export async function buildReviewReply(userId, { masked = false } = {}) {
  const review = await getReviewEntries(userId);
  const flagged = review.flaggedTransactions.slice(0, 5);
  if (flagged.length === 0) {
    return { title: 'Review Entries', text: 'Nothing looks inconsistent. All entries are clean ✓', deepLinkPath: '/treasury' };
  }
  const lines = flagged.map(
    (t, i) =>
      `${i + 1}. ${t.date} · ${TYPE_LABEL[t.kind] || 'Expense'} · ${t.category || 'no category'} · ${money(t.amount, masked)}\n   ⚠️ ${(t.reasons || []).join(', ')}`
  );
  return {
    title: `Review Entries (${review.flaggedTransactions.length} flagged)`,
    text: `${lines.join('\n')}\n\nTap Fix to open the suggested correction. Nothing changes until you tap Save.`,
    deepLinkPath: '/treasury',
    replyMarkup: {
      inline_keyboard: flagged.map((t, i) => [{ text: `🛠 Fix #${i + 1}`, callback_data: `fin:e:${t.id}:s` }]),
    },
  };
}
