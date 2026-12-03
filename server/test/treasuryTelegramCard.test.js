import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../src/modules/treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../src/modules/treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../src/modules/treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';
import { TreasuryParserRule } from '../src/modules/treasury/TreasuryParserRule.model.js';
import { TreasuryPendingEntry } from '../src/modules/treasury/TreasuryPendingEntry.model.js';
import { decryptTransactionDoc } from '../src/modules/treasury/treasury.service.js';
import { buildUserTaxonomy } from '../src/modules/treasury/treasuryTaxonomy.js';
import {
  extractAmountCandidates,
  buildCardKeyboard,
  formatCardText,
} from '../src/modules/treasury/treasuryTelegramCard.service.js';
import { processTelegramUpdate, resetTelegramBotStateForTests } from '../src/services/telegramBot.service.js';

const PID = 'a'.repeat(24);

/* ---------------- pure tests ---------------- */
describe('Phase 2 pure helpers', () => {
  test('amount extraction: 20000, 20,000, 20k, ₦20,000, +150000, dates ignored, 9mobile ignored', () => {
    for (const t of ['spent 20000', 'spent 20,000', 'spent 20k', 'spent ₦20,000', 'N20000 lunch']) {
      assert.deepEqual(extractAmountCandidates(t).map((c) => c.value), [20000], t);
    }
    assert.deepEqual(extractAmountCandidates('+150000 salary').map((c) => c.value), [150000]);
    assert.deepEqual(extractAmountCandidates('lunch 3500 2026-12-01').map((c) => c.value), [3500]);
    assert.deepEqual(extractAmountCandidates('9mobile data 2000').map((c) => c.value), [2000]);
  });

  test('ambiguous (two numbers) and missing amount', () => {
    assert.deepEqual(extractAmountCandidates('paid 5000 or 7000').map((c) => c.value), [5000, 7000]);
    assert.deepEqual(extractAmountCandidates('bought bread'), []);
  });

  const catDocs = (extra = []) => [
    { slug: 'food_and_drink', name: 'Food and drink', defaultKind: 'expense', sortOrder: 1 },
    { slug: 'transport', name: 'Transport', defaultKind: 'expense', sortOrder: 2 },
    { slug: 'salary', name: 'Salary', defaultKind: 'income', sortOrder: 3 },
    ...extra,
  ];
  const baseState = (over = {}) => ({
    pid: PID,
    stage: 'card',
    type: 'expense',
    amount: 20000,
    category: '',
    forWhom: 'girlfriend',
    accountId: 'b'.repeat(24),
    accountName: 'Main Bank',
    date: '2026-12-03',
    time: '12:00',
    tz: 'Africa/Porto-Novo',
    note: 'money spent on girlfriend 20000',
    detectedBy: 'default',
    uncertain: false,
    catPage: 0,
    ...over,
  });
  const allButtons = (kb) => kb.inline_keyboard.flat();

  test('keyboard: categories follow selected type and the shared taxonomy (add / archive)', () => {
    const accounts = [{ id: 'b'.repeat(24), name: 'Main Bank', isDefault: true }];
    const tax = buildUserTaxonomy(catDocs());
    const expenseKb = buildCardKeyboard(baseState(), tax, accounts);
    const labels = allButtons(expenseKb).map((b) => b.text);
    assert.ok(labels.includes('Food and drink'));
    assert.ok(labels.includes('Transport'));
    assert.ok(!labels.includes('Salary'), 'income category must not show for expense');

    const incomeKb = buildCardKeyboard(baseState({ type: 'income' }), tax, accounts);
    const incomeLabels = allButtons(incomeKb).map((b) => b.text);
    assert.ok(incomeLabels.includes('Salary'));
    assert.ok(!incomeLabels.includes('Food and drink'));

    const archivedTax = buildUserTaxonomy(
      catDocs().map((c) => (c.slug === 'transport' ? { ...c, archived: true } : c))
    );
    const archivedLabels = allButtons(buildCardKeyboard(baseState(), archivedTax, accounts)).map((b) => b.text);
    assert.ok(!archivedLabels.includes('Transport'), 'archived category disappears from bot');

    const addedTax = buildUserTaxonomy(
      catDocs([{ slug: 'gifts', name: 'Gifts', defaultKind: 'expense', sortOrder: 9 }])
    );
    const addedLabels = allButtons(buildCardKeyboard(baseState(), addedTax, accounts)).map((b) => b.text);
    assert.ok(addedLabels.includes('Gifts'), 'new category appears in bot without code change');
  });

  test('keyboard: ✓ marks selection, rows exist, every callback_data <= 64 bytes, More… paginates', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      slug: `very_long_category_slug_number_${i}`,
      name: `Category ${i}`,
      defaultKind: 'expense',
      sortOrder: i,
    }));
    const tax = buildUserTaxonomy(many);
    const kb = buildCardKeyboard(
      baseState({ category: 'Category 0' }),
      tax,
      [{ id: 'b'.repeat(24), name: 'Main Bank', isDefault: true }]
    );
    const buttons = allButtons(kb);
    for (const b of buttons) assert.ok(Buffer.byteLength(b.callback_data) <= 64, b.callback_data);
    assert.ok(buttons.some((b) => b.text === '✓ Expense'));
    assert.ok(buttons.some((b) => b.text === '✓ Category 0'));
    assert.ok(buttons.some((b) => b.text === '✓ Girlfriend'));
    assert.ok(buttons.some((b) => /^More…/.test(b.text)), 'More… button when many categories');
    assert.ok(buttons.some((b) => b.text === '✏️ Amount'));
    assert.ok(buttons.some((b) => b.text === '✅ Save'));
    assert.ok(buttons.some((b) => b.text === '❌ Cancel'));
  });

  test('card formatter: Mask Mode hides amounts (also inside the note), unmasked shows them', () => {
    const state = baseState({ category: 'Food and drink' });
    const open = formatCardText(state, { masked: false });
    assert.match(open, /₦20,000/);
    assert.match(open, /Category: Food and drink/);
    assert.match(open, /For whom: Girlfriend/);
    assert.match(open, /Account: Main Bank/);
    assert.match(open, /Africa\/Porto-Novo/);
    const hidden = formatCardText(state, { masked: true });
    assert.match(hidden, /••••/);
    assert.ok(!hidden.includes('20,000'));
    assert.ok(!hidden.includes('20000'));
    assert.match(hidden, /Category: Food and drink/);
  });
});

/* ---------------- database flow tests ---------------- */
let server;
let baseUrl;
let testUser;
let authToken;
let chatId;
let counter = 0;
let msgSeq = 100;
let calls = [];
const TOKEN = '123456:CARD_TEST_TOKEN';

const mockFetch = async (url, init) => {
  const method = String(url).split('/').pop();
  const body = JSON.parse(init.body);
  const messageId = method === 'sendMessage' ? ++msgSeq : Number(body.message_id) || 0;
  calls.push({ method, body, messageId });
  return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: messageId } }) };
};
const opts = () => ({ fetchImpl: mockFetch, skipRatePace: true, tokenOverride: TOKEN });
const nextId = () => Date.now() * 10 + ++counter;

async function say(text, fromChat = chatId) {
  return processTelegramUpdate(
    { update_id: nextId(), message: { chat: { id: fromChat }, from: { id: fromChat }, text } },
    opts()
  );
}
async function tap(data, messageId, fromChat = chatId) {
  return processTelegramUpdate(
    {
      update_id: nextId(),
      callback_query: {
        id: `cb_${nextId()}`,
        data,
        from: { id: fromChat },
        message: { chat: { id: fromChat }, message_id: messageId },
      },
    },
    opts()
  );
}
const lastOf = (method) => [...calls].reverse().find((c) => c.method === method);
const buttonsOf = (call) => (call?.body?.reply_markup?.inline_keyboard || []).flat();
const findBtn = (call, re) => buttonsOf(call).find((b) => re.test(b.text));
const txCount = () => TreasuryTransaction.countDocuments({ userId: testUser._id });
async function newCard(text) {
  await say(text);
  const sent = lastOf('sendMessage');
  const pid = buttonsOf(sent)[0].callback_data.split(':')[2];
  return { sent, pid, messageId: sent.messageId };
}

describe('Phase 2 Telegram classification card (database flow)', () => {
  before(async () => {
    process.env.TELEGRAM_DRY_RUN = 'false';
    await connectDB();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    testUser = await User.create({
      name: 'Phase2 Card QA',
      email: `treasury.p2.${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Porto-Novo',
      signupDate: new Date(),
    });
    authToken = jwt.sign({ userId: String(testUser._id) }, env.JWT_SECRET, { expiresIn: '2h' });
    await updateUserModuleFlag(testUser._id, { flagKey: 'treasury', enabled: true });
    chatId = `5${Math.floor(100000000 + Math.random() * 800000000)}`;
    await CsNotificationSetting.findOneAndUpdate(
      { userId: testUser._id },
      { $set: { 'channels.telegram.enabled': true, 'channels.telegram.chatId': chatId, timezone: 'Africa/Porto-Novo' } },
      { upsert: true }
    );
    await TreasuryChatState.findOneAndUpdate(
      { userId: testUser._id },
      { $set: { maskedTelegramAmounts: false } },
      { upsert: true }
    );
    resetTelegramBotStateForTests();
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (testUser?._id) {
      const uid = testUser._id;
      await Promise.all([
        TreasuryPendingEntry.deleteMany({ userId: uid }),
        TreasuryParserRule.deleteMany({ userId: uid }),
        TreasuryAccount.deleteMany({ userId: uid }),
        TreasuryTransaction.deleteMany({ userId: uid }),
        TreasuryCategory.deleteMany({ userId: uid }),
        TreasuryBudget.deleteMany({ userId: uid }),
        TreasuryGoal.deleteMany({ userId: uid }),
        TreasuryAdviceLog.deleteMany({ userId: uid }),
        TreasuryChatState.deleteMany({ userId: uid }),
        CsNotificationSetting.deleteMany({ userId: uid }),
        ModulePreference.deleteMany({ userId: uid }),
        User.deleteOne({ _id: uid }),
      ]);
    }
    await mongoose.disconnect();
  });

  test('missing amount asks for one; nothing is saved', async () => {
    calls = [];
    await say('/finance bought bread');
    const sent = lastOf('sendMessage');
    assert.match(sent.body.text, /Amount Needed/);
    assert.equal(await txCount(), 0);
  });

  test('END TO END: "money spent on girlfriend 20000" -> card pre-selects Expense + Girlfriend + 20,000 -> Food and drink -> Save -> exactly one ledger entry, visible in web API', async () => {
    calls = [];
    const { sent, pid, messageId } = await newCard('/finance money spent on girlfriend 20000');
    assert.match(sent.body.text, /Type: Expense/);
    assert.match(sent.body.text, /For whom: Girlfriend/);
    assert.match(sent.body.text, /20,000/);
    assert.match(sent.body.text, /Africa\/Porto-Novo/);
    assert.equal(await txCount(), 0, 'guess must never save by itself');
    assert.ok(findBtn(sent, /Expense/).text.startsWith('✓'));
    assert.ok(findBtn(sent, /Girlfriend/).text.startsWith('✓'));

    // Choose the category from the shared taxonomy
    const foodBtn = findBtn(sent, /Food and drink/);
    assert.ok(foodBtn, 'Food and drink button exists (from shared taxonomy)');
    await tap(foodBtn.callback_data, messageId);
    const afterCat = lastOf('editMessageText');
    assert.ok(findBtn(afterCat, /Food and drink/).text.startsWith('✓'));
    assert.equal(afterCat.messageId, messageId, 'card is edited in place (same message)');
    assert.equal(await txCount(), 0);

    // Duplicate-tap idempotency: two Save taps at once -> one entry
    const saveBtn = findBtn(afterCat, /Save/);
    await Promise.all([tap(saveBtn.callback_data, messageId), tap(saveBtn.callback_data, messageId)]);
    assert.equal(await txCount(), 1, 'exactly one ledger entry');
    await tap(saveBtn.callback_data, messageId);
    assert.equal(await txCount(), 1, 'late third tap never duplicates');

    const doc = await TreasuryTransaction.findOne({ userId: testUser._id }).lean();
    const tx = decryptTransactionDoc(doc);
    assert.equal(tx.kind, 'expense');
    assert.equal(tx.category, 'Food and drink');
    assert.equal(tx.forWhom, 'girlfriend');
    assert.equal(tx.amount, 20000);

    // Web app shows it
    const res = await fetch(`${baseUrl}/api/v1/treasury/overview?period=month`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const body = await res.json();
    assert.equal(body.data.metrics.month.totalExpense, 20000);

    // Saved card has Undo + Remember
    const saved = lastOf('editMessageText');
    assert.ok(findBtn(saved, /Undo/));
    assert.ok(findBtn(saved, /Remember/));
    assert.match(saved.body.text, /Spent this month/);
    assert.match(saved.body.text, /0/);
  });

  test('Save without a category answers with a warning alert (no entry)', async () => {
    const before = await txCount();
    calls = [];
    const { sent, messageId } = await newCard('/finance sent 4000');
    const saveBtn = findBtn(sent, /Save/);
    // make sure no category is selected
    const selected = buttonsOf(sent).find((b) => b.callback_data.includes(':c:') && b.text.startsWith('✓'));
    if (selected) {
      // un-selecting is not possible via buttons; switch type to one with no preselected category
      await tap(buttonsOf(sent).find((b) => /Income/.test(b.text)).callback_data, messageId);
    }
    const fresh = lastOf('editMessageText') || sent;
    const save2 = findBtn(fresh, /Save/) || saveBtn;
    await tap(save2.callback_data, messageId);
    const alertCall = lastOf('answerCallbackQuery');
    assert.equal(alertCall.body.show_alert, true);
    assert.match(alertCall.body.text, /category/i);
    assert.equal(await txCount(), before);
  });

  test('Cancel and expired cards never save; callbacks answer politely', async () => {
    const before = await txCount();
    calls = [];
    const a = await newCard('/finance gift 5000');
    await tap(findBtn(a.sent, /Cancel/).callback_data, a.messageId);
    await tap(findBtn(a.sent, /Save/).callback_data, a.messageId);
    assert.match(lastOf('answerCallbackQuery').body.text, /cancel/i);
    assert.equal(await txCount(), before);

    const b = await newCard('/finance uber 3000');
    await TreasuryPendingEntry.updateOne({ _id: b.pid }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await tap(findBtn(b.sent, /Save/).callback_data, b.messageId);
    assert.match(lastOf('answerCallbackQuery').body.text, /expired/i);
    assert.equal(await txCount(), before);
  });

  test('Undo within 60s removes the entry; after 60s it is refused', async () => {
    const before = await txCount();
    calls = [];
    const a = await newCard('/finance uber 3000');
    const trans = findBtn(a.sent, /Transport/);
    await tap(trans.callback_data, a.messageId);
    await tap(findBtn(lastOf('editMessageText'), /Save/).callback_data, a.messageId);
    assert.equal(await txCount(), before + 1);
    await tap(findBtn(lastOf('editMessageText'), /Undo/).callback_data, a.messageId);
    assert.equal(await txCount(), before, 'undo removed the entry');

    const b = await newCard('/finance bolt 2000');
    await tap(findBtn(b.sent, /Transport/).callback_data, b.messageId);
    await tap(findBtn(lastOf('editMessageText'), /Save/).callback_data, b.messageId);
    assert.equal(await txCount(), before + 1);
    const undoData = findBtn(lastOf('editMessageText'), /Undo/).callback_data;
    await TreasuryPendingEntry.updateOne({ _id: b.pid }, { $set: { undoUntil: new Date(Date.now() - 1000) } });
    await tap(undoData, b.messageId);
    assert.match(lastOf('answerCallbackQuery').body.text, /undo window/i);
    assert.equal(await txCount(), before + 1, 'late undo is refused');
  });

  test('Unauthorized chat / callback is ignored with zero outbound calls', async () => {
    const a = await newCard('/finance lunch 2500');
    const pendingBefore = await TreasuryPendingEntry.findById(a.pid).lean();
    calls = [];
    const res = await tap(findBtn(a.sent, /Save/).callback_data, a.messageId, '999000111');
    assert.equal(res.authorized, false);
    assert.equal(res.ignored, true);
    assert.equal(calls.length, 0);
    const pendingAfter = await TreasuryPendingEntry.findById(a.pid).lean();
    assert.equal(pendingAfter.status, pendingBefore.status);
  });

  test('Edit amount via ✏️ then text reply re-renders the same card', async () => {
    calls = [];
    const a = await newCard('/finance lunch 2500');
    await tap(findBtn(a.sent, /✏️ Amount/).callback_data, a.messageId);
    await say('25k');
    const edited = lastOf('editMessageText');
    assert.equal(edited.messageId, a.messageId);
    assert.match(edited.body.text, /25,000/);
  });

  test('Two numbers -> asks which is the amount', async () => {
    calls = [];
    const a = await newCard('/finance paid 5000 or 7000');
    assert.match(a.sent.body.text, /Which number is the amount/);
    const picks = buttonsOf(a.sent).filter((b) => b.callback_data.includes(':ap:'));
    assert.equal(picks.length, 2);
    await tap(picks[1].callback_data, a.messageId);
    assert.match(lastOf('editMessageText').body.text, /7,000/);
  });

  test('Remember this creates a learned mapping (note text only, never amount); re-typing from /finance last asks for confirmation and learns nothing', async () => {
    // Remember from a freshly saved card
    calls = [];
    const a = await newCard('/finance gym membership 12000');
    await tap(findBtn(a.sent, /Personal/).callback_data, a.messageId);
    await tap(findBtn(lastOf('editMessageText'), /Save/).callback_data, a.messageId);
    await tap(findBtn(lastOf('editMessageText'), /Remember/).callback_data, a.messageId);
    const rule = await TreasuryParserRule.findOne({ userId: testUser._id, normalizedKeyword: 'gym membership' }).lean();
    assert.ok(rule, 'rule keyed on note text without the amount');
    assert.equal(rule.category, 'Personal');

    // /finance last -> Edit -> change type -> two-step confirmation -> no new rule
    const rulesBefore = await TreasuryParserRule.countDocuments({ userId: testUser._id });
    calls = [];
    await say('/finance last');
    const lastReply = lastOf('sendMessage');
    const editBtn = buttonsOf(lastReply).find((b) => b.callback_data.startsWith('fin:e:'));
    assert.ok(editBtn);
    await tap(editBtn.callback_data, lastReply.messageId);
    const editCard = lastOf('sendMessage');
    const editMsgId = editCard.messageId;
    assert.match(editCard.body.text, /Editing a saved entry/);
    await tap(findBtn(editCard, /Savings/).callback_data, editMsgId);
    const savingsCard = lastOf('editMessageText');
    const savingsCats = buttonsOf(savingsCard).filter((b) => b.callback_data.includes(':c:'));
    if (savingsCats.length) await tap(savingsCats[0].callback_data, editMsgId);
    const preConfirm = lastOf('editMessageText');
    await tap(findBtn(preConfirm, /Save changes|Confirm re-type/).callback_data, editMsgId);
    const confirmCard = lastOf('editMessageText');
    assert.match(confirmCard.body.text, /moves .* out of .* and into/);
    await tap(findBtn(confirmCard, /Confirm re-type/).callback_data, editMsgId);

    const updated = decryptTransactionDoc(
      await TreasuryTransaction.findOne({ userId: testUser._id, retyped: true }).lean()
    );
    assert.equal(updated.kind, 'savings');
    assert.ok(Array.isArray(updated.editHistory) && updated.editHistory.length > 0, 'edit history kept');
    assert.equal(await TreasuryParserRule.countDocuments({ userId: testUser._id }), rulesBefore, 'no mapping learned');
  });

  test('Mask Mode: card hides amounts but buttons still work', async () => {
    await TreasuryChatState.updateOne({ userId: testUser._id }, { $set: { maskedTelegramAmounts: true } });
    const before = await txCount();
    calls = [];
    const a = await newCard('/finance lunch 3500');
    assert.match(a.sent.body.text, /••••/);
    assert.ok(!a.sent.body.text.includes('3,500'));
    assert.ok(!a.sent.body.text.includes('3500'));
    await tap(findBtn(a.sent, /Food and drink/).callback_data, a.messageId);
    await tap(findBtn(lastOf('editMessageText'), /Save/).callback_data, a.messageId);
    assert.equal(await txCount(), before + 1);
    assert.ok(!lastOf('editMessageText').body.text.includes('3,500'));
    await TreasuryChatState.updateOne({ userId: testUser._id }, { $set: { maskedTelegramAmounts: false } });
  });
});
