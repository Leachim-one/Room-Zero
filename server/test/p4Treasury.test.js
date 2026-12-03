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
import { migration004TreasuryFinance } from '../src/modules/migrations/004_treasury_finance.migration.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../src/modules/treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../src/modules/treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../src/modules/treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';
import { isEncryptedField } from '../src/modules/treasury/treasuryCrypto.js';
import {
  parseBankAlertText,
  parseFinanceEntryText,
} from '../src/modules/treasury/treasuryParser.js';
import { shouldEscalateToFirmerStrategy } from '../src/modules/treasury/treasuryAdvice.service.js';
import { runTreasuryDailyCheckForUser } from '../src/modules/treasury/treasuryScheduler.service.js';
import { processTelegramUpdate, resetTelegramBotStateForTests } from '../src/services/telegramBot.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

async function apiReq(method, path, body = null) {
  const headers = { Authorization: `Bearer ${authToken}` };
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, body: json, text };
}

before(async () => {
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  testUser = await User.create({
    name: 'Michael P4',
    email: `p4_treasury_${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Lagos',
    signupDate: new Date(),
  });
  authToken = jwt.sign({ userId: String(testUser._id) }, env.JWT_SECRET, { expiresIn: '2h' });
  await updateUserModuleFlag(testUser._id, { flagKey: 'treasury', enabled: true });
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (testUser?._id) {
    await Promise.all([
      TreasuryAccount.deleteMany({ userId: testUser._id }),
      TreasuryTransaction.deleteMany({ userId: testUser._id }),
      TreasuryCategory.deleteMany({ userId: testUser._id }),
      TreasuryBudget.deleteMany({ userId: testUser._id }),
      TreasuryGoal.deleteMany({ userId: testUser._id }),
      TreasuryAdviceLog.deleteMany({ userId: testUser._id }),
      TreasuryChatState.deleteMany({ userId: testUser._id }),
      CsNotificationSetting.deleteMany({ userId: testUser._id }),
      ModulePreference.deleteMany({ userId: testUser._id }),
      User.deleteOne({ _id: testUser._id }),
    ]);
  }
  await mongoose.disconnect();
});

describe('P4 Treasury: Encryption, Parser, Filters, Grounded Advice, Telegram /finance & Calendar Spending', () => {
  test('P4-01: Reversible migration 004 up() and down() on isolated prefix', async () => {
    const prefix = `test_mig004_${Date.now()}_`;
    const db = mongoose.connection.db;
    const upRes = await migration004TreasuryFinance.up(db, { prefix });
    assert.equal(upRes.collections.length, 7);
    const downRes = await migration004TreasuryFinance.down(db, { prefix });
    assert.equal(downRes.dropped.length, 7);
  });

  test('P4-02: Pure parser handles shorthand ("bought data 2000", "gf dinner 8500") & Nigerian bank alerts', () => {
    const p1 = parseFinanceEntryText('bought data 2000');
    assert.equal(p1.amount, 2000);
    assert.equal(p1.category, 'Data and airtime');
    assert.equal(p1.needsClarification, false);

    const p2 = parseFinanceEntryText('gf dinner 8500');
    assert.equal(p2.amount, 8500);
    assert.equal(p2.category, 'Food and drink');
    assert.equal(p2.forWhom, 'girlfriend');
    assert.equal(p2.recipient, 'girlfriend');

    const unclear = parseFinanceEntryText('spent 4500');
    assert.equal(unclear.amount, 4500);
    assert.equal(unclear.needsClarification, true);

    const alert = parseBankAlertText(
      'GTBank Debit Alert: Acct 0123***456 Amt: NGN 12,500.00 Desc: POS PURCHASE AT CHOWDECK LAGOS Bal: NGN 84,200.00 Date: 01/12/2026'
    );
    assert.equal(alert.amount, 12500);
    assert.equal(alert.direction, 'expense');
    assert.equal(alert.category, 'Food and drink');
    assert.equal(alert.date, '2026-12-01');
  });

  test('P4-03: Field-level AES-256-GCM encryption at rest, exact arithmetic, filters & Calendar spending report', async () => {
    const r1 = await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 2000.5,
      direction: 'expense',
      category: 'Data and airtime',
      recipient: 'me',
      reasonTag: 'planned',
      note: 'MTN monthly data',
      date: '2026-12-01',
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.data.transaction.amount, 2000.5);
    assert.equal(r1.body.data.transaction.amountMinor, 200050);

    // Verify raw MongoDB document has encrypted amount & note (never plaintext!)
    const rawDoc = await TreasuryTransaction.findById(r1.body.data.transaction.id).lean();
    assert.ok(isEncryptedField(rawDoc.amountEnc));
    assert.ok(isEncryptedField(rawDoc.noteEnc));
    assert.ok(!rawDoc.amountEnc.includes('2000'));
    assert.ok(!rawDoc.noteEnc.includes('MTN'));

    // Add girlfriend + income entries
    await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 8500,
      direction: 'expense',
      category: 'Girlfriend',
      recipient: 'girlfriend',
      reasonTag: 'generosity',
      note: 'Dinner date',
      date: '2026-12-01',
    });
    await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 50000,
      direction: 'income',
      category: 'Income',
      subcategory: 'Allowance',
      date: '2026-12-01',
    });

    // Filters add up accurately
    const gfOnly = await apiReq('GET', '/api/v1/treasury/overview?period=all&recipient=girlfriend');
    assert.equal(gfOnly.status, 200);
    assert.equal(gfOnly.body.data.metrics.filtered.totalExpense, 8500);
    assert.equal(gfOnly.body.data.metrics.month.totalExpense, 10500.5);
    assert.equal(gfOnly.body.data.metrics.month.totalIncome, 50000);
    assert.ok(gfOnly.body.data.goals.some((g) => /Dad/i.test(g.name)));

    // Calendar daily spending report returns exact day items & grand total
    const calRes = await apiReq(
      'GET',
      '/api/v1/treasury/calendar-spending?from=2026-12-01&to=2026-12-31'
    );
    assert.equal(calRes.status, 200);
    assert.equal(calRes.body.data.days['2026-12-01'].totalSpent, 10500.5);
    assert.equal(calRes.body.data.days['2026-12-01'].items.length, 3);
  });

  test('P4-04: Telegram /finance logs entry into DB within seconds, answers grounded DB queries & supports masked mode', async () => {
    resetTelegramBotStateForTests();
    const chatId = `887766${Math.floor(Math.random() * 1000)}`;
    await CsNotificationSetting.findOneAndUpdate(
      { userId: testUser._id },
      {
        $set: {
          'channels.telegram.enabled': true,
          'channels.telegram.chatId': chatId,
          timezone: 'Africa/Lagos',
        },
      },
      { upsert: true }
    );

    const sent = [];
    const mockFetch = async (_url, init) => {
      sent.push(JSON.parse(init.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: sent.length } }),
      };
    };

    // 1. Mask mode is ON by default: /finance bought data 3000 shows a classification card with •••• amounts.
    //    Nothing is saved until the user taps Save.
    await processTelegramUpdate(
      {
        update_id: Date.now(),
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/finance bought data 3000' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    assert.equal(sent.length, 1);
    assert.match(sent[0].text, /\[Treasury\]/);
    assert.match(sent[0].text, /••••/);
    assert.ok(!sent[0].text.includes('3,000'));
    assert.ok(!sent[0].text.includes('3000'));
    const saveBtn = sent[0].reply_markup.inline_keyboard.flat().find((b) => /Save/.test(b.text));
    assert.ok(saveBtn, 'card has a Save button');
    await processTelegramUpdate(
      {
        update_id: Date.now() + 10,
        callback_query: {
          id: 'cb_p4_save',
          data: saveBtn.callback_data,
          from: { id: chatId },
          message: { chat: { id: chatId }, message_id: 1 },
        },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    sent.length = 0;

    // 2. Turn /mask off -> exact DB figures show cleanly without masking
    await processTelegramUpdate(
      {
        update_id: Date.now() + 1,
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/mask off' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    assert.equal(sent.length, 1);

    // 3. Ask grounded question: "how much did I spend on data this month?" -> exact DB sum 2000.50 + 3000 = 5,000.50
    await processTelegramUpdate(
      {
        update_id: Date.now() + 2,
        message: {
          chat: { id: chatId },
          from: { id: chatId },
          text: '/finance how much did I spend on data this month?',
        },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    assert.equal(sent.length, 2);
    assert.match(sent[1].text, /5,000\.50/);

    // 4. Mask mode back ON hides exact amounts again with Reveal button
    await processTelegramUpdate(
      {
        update_id: Date.now() + 3,
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/finance mask on' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    await processTelegramUpdate(
      {
        update_id: Date.now() + 4,
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/finance summary' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:TEST_TOKEN' }
    );
    assert.match(sent[3].text, /••••/);
    assert.equal(sent[3].reply_markup?.inline_keyboard?.[0]?.[0]?.text, 'Reveal');
  });

  test('P4-05: Two-week ignored advice escalates to firmer strategy & missed-expense prompt fires on empty day', async () => {
    const fifteenDaysAgo = new Date(Date.now() - 15 * 86400000);
    assert.equal(
      shouldEscalateToFirmerStrategy('category:Myself', [
        { topicKey: 'category:Myself', createdAt: fifteenDaysAgo, followedAt: null },
      ]),
      true
    );
    assert.equal(
      shouldEscalateToFirmerStrategy('category:Myself', [
        { topicKey: 'category:Myself', createdAt: fifteenDaysAgo, followedAt: new Date() },
      ]),
      false
    );

    const mockNotices = [];
    const checkRes = await runTreasuryDailyCheckForUser(testUser._id, {
      now: new Date('2026-12-02T20:45:00+01:00'), // 0 transactions on 2026-12-02
      sendImpl: async (payload) => {
        mockNotices.push(payload);
        return { ok: true };
      },
    });
    assert.equal(checkRes.skipped, false);
    assert.ok(checkRes.actions.includes('missing_prompt'));
    assert.match(mockNotices[0].text, /Anything I missed today/i);
  });
});
