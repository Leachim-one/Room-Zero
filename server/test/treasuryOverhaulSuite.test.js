import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
import { migration010TreasuryOverhaul } from '../src/modules/migrations/010_treasury_overhaul.migration.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../src/modules/treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../src/modules/treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../src/modules/treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';
import { TreasuryParserRule } from '../src/modules/treasury/TreasuryParserRule.model.js';
import { TreasuryTelegramReveal } from '../src/modules/treasury/TreasuryTelegramReveal.model.js';
import { parseEntry } from '../src/modules/treasury/treasuryParser.js';
import {
  formatTelegramMoney,
  MASKED_AMOUNT_PLACEHOLDER,
} from '../src/modules/treasury/treasuryMoneyFormatter.js';
import { encryptTreasuryNumber, encryptTreasuryText } from '../src/modules/treasury/treasuryCrypto.js';
import {
  computeTreasuryMetrics,
  computeGoalNeededPerMonth,
} from '../src/modules/treasury/treasuryAdvice.service.js';
import {
  ensureUserTreasurySeeded,
  upsertParserRuleForUser,
  listTreasuryTransactionsFiltered,
  getUserTodayKey,
  getTreasuryOverview,
  addGoalContribution,
} from '../src/modules/treasury/treasury.service.js';
import {
  handleTreasuryTelegramCommand,
  sweepExpiredTreasuryReveals,
  clearTreasuryRevealTimersForTests,
} from '../src/modules/treasury/treasuryTelegram.service.js';
import { runTreasuryDailyCheckForUser } from '../src/modules/treasury/treasuryScheduler.service.js';
import * as telegramService from '../src/services/telegram.service.js';
import {
  processTelegramUpdate,
  resetTelegramBotStateForTests,
} from '../src/services/telegramBot.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

async function apiReq(method, reqPath, body = null) {
  const headers = { Authorization: `Bearer ${authToken}` };
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${reqPath}`, {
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
  process.env.TELEGRAM_DRY_RUN = 'true';
  await connectDB();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;

  testUser = await User.create({
    name: 'Treasury Overhaul QA User',
    email: `treasury.overhaul.${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Porto-Novo',
    signupDate: new Date(),
  });
  authToken = jwt.sign({ userId: String(testUser._id) }, env.JWT_SECRET, {
    expiresIn: '2h',
  });
  await updateUserModuleFlag(testUser._id, { flagKey: 'treasury', enabled: true });
});

after(async () => {
  clearTreasuryRevealTimersForTests();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (testUser?._id) {
    const uid = testUser._id;
    await Promise.all([
      TreasuryAccount.deleteMany({ userId: uid }),
      TreasuryTransaction.deleteMany({ userId: uid }),
      TreasuryCategory.deleteMany({ userId: uid }),
      TreasuryBudget.deleteMany({ userId: uid }),
      TreasuryGoal.deleteMany({ userId: uid }),
      TreasuryAdviceLog.deleteMany({ userId: uid }),
      TreasuryChatState.deleteMany({ userId: uid }),
      TreasuryParserRule.deleteMany({ userId: uid }),
      TreasuryTelegramReveal.deleteMany({ userId: uid }),
      CsNotificationSetting.deleteMany({ userId: uid }),
      ModulePreference.deleteMany({ userId: uid }),
      User.deleteOne({ _id: uid }),
    ]);
  }
  await mongoose.disconnect();
});

describe('Treasury Overhaul Suite (T1-T10)', () => {
  test('1. Parser suite: 80+ test vectors across all 10 categories, 4 kinds, amounts, accents, dates, ambiguous asks & learning', async () => {
    const todayKey = '2026-12-01';
    const ctx = { todayKey };

    const vectors = [
      // Income (+, salary, freelance, stipend, gift received, profit, refund)
      ['salary 250000', 250000, 'income', 'Salary'],
      ['+150000 freelance client', 150000, 'income', 'Freelance'],
      ['received 45k paycheck', 45000, 'income', 'Income'],
      ['stipend 60000', 60000, 'income', 'Salary'],
      ['bonus 120k', 120000, 'income', 'Gain'],
      ['client payment 2.5k', 2500, 'income', 'Income'],
      ['dividend 18000', 18000, 'income', 'Gain'],
      ['cashback 1500', 1500, 'income', 'Gain'],
      ['refund 7500', 7500, 'income', 'Gain'],
      ['allowance 50,000', 50000, 'income', 'Income'],

      // Investments (T-bill, ETF, stocks, Risevest, Bamboo, Cowrywise, PiggyVest Investify, bond, shares)
      ['tbill 50000', 50000, 'investment', 'Investments'],
      ['bought stocks 100k', 100000, 'investment', 'Investments'],
      ['etf 25000', 25000, 'investment', 'Investments'],
      ['risevest 40k', 40000, 'investment', 'Investments'],
      ['bamboo shares 30000', 30000, 'investment', 'Investments'],
      ['cowrywise mutual fund 20000', 20000, 'investment', 'Investments'],
      ['trove portfolio 15000', 15000, 'investment', 'Investments'],
      ['invested 1.2m bond', 1200000, 'investment', 'Investments'],
      ['crypto btc 35000', 35000, 'investment', 'Investments'],
      ['mmf treasury bill 75000', 75000, 'investment', 'Investments'],

      // Savings (emergency fund, reserve, target save, vault, piggyvest, locked savings)
      ['savings 30000', 30000, 'savings', 'Savings'],
      ['emergency fund 50k', 50000, 'savings', 'Savings'],
      ['piggyvest safelock 25000', 25000, 'savings', 'Savings'],
      ['saved 15000 reserve', 15000, 'savings', 'Savings'],
      ['put away 20k', 20000, 'savings', 'Savings'],
      ['vault save 12000', 12000, 'savings', 'Savings'],
      ['rainy day 10000', 10000, 'savings', 'Savings'],
      ['set aside 45000', 45000, 'savings', 'Savings'],

      // Food and drink
      ['lunch 3500', 3500, 'expense', 'Food and drink'],
      ['chowdeck burger 7500', 7500, 'expense', 'Food and drink'],
      ['chicken republic 4200', 4200, 'expense', 'Food and drink'],
      ['groceries 18000', 18000, 'expense', 'Food and drink'],
      ['suya 2500', 2500, 'expense', 'Food and drink'],
      ['café coffee 3000', 3000, 'expense', 'Food and drink'],
      ['sharwama 2800', 2800, 'expense', 'Food and drink'],
      ['water and snacks 1200', 1200, 'expense', 'Food and drink'],
      ['supermarket rice 22000', 22000, 'expense', 'Food and drink'],
      ['breakfast 1800', 1800, 'expense', 'Food and drink'],

      // Transport
      ['uber 4500', 4500, 'expense', 'Transport'],
      ['bolt trip 3200', 3200, 'expense', 'Transport'],
      ['indrive 2800', 2800, 'expense', 'Transport'],
      ['fuel petrol 15000', 15000, 'expense', 'Transport'],
      ['bus fare 1000', 1000, 'expense', 'Transport'],
      ['flight ticket 120k', 120000, 'expense', 'Transport'],
      ['keke ride 500', 500, 'expense', 'Transport'],
      ['brt pass 2000', 2000, 'expense', 'Transport'],

      // Data and airtime
      ['mtn data 5000', 5000, 'expense', 'Data and airtime'],
      ['airtel airtime 2000', 2000, 'expense', 'Data and airtime'],
      ['glo recharge 1500', 1500, 'expense', 'Data and airtime'],
      ['starlink wifi 38000', 38000, 'expense', 'Data and airtime'],
      ['9mobile bundle 3000', 3000, 'expense', 'Data and airtime'],
      ['fiber internet 20000', 20000, 'expense', 'Data and airtime'],

      // Purpose category separated from forWhom='girlfriend' (Girlfriend category is legacy)
      ['gf dinner 12000', 12000, 'expense', 'Food and drink', undefined, 'girlfriend'],
      ['girlfriend flowers 15000', 15000, 'expense', 'Others and gifts', undefined, 'girlfriend'],
      ['babe lunch 8500', 8500, 'expense', 'Food and drink', undefined, 'girlfriend'],
      ['date night 25000', 25000, 'expense', 'Others and gifts', undefined, 'girlfriend'],
      ['anniversary wig 45000', 45000, 'expense', 'Others and gifts'],
      ['partner hair 18000', 18000, 'expense', 'Others and gifts', undefined, 'girlfriend'],

      // Responsibilities & Bills
      ['mom drugs 12000', 12000, 'expense', 'Responsibilities'],
      ['dad support 25000', 25000, 'expense', 'Responsibilities'],
      ['nepa light bill 15000', 15000, 'expense', 'Bills'],
      ['rent contribution 150k', 150000, 'expense', 'Bills'],
      ['tuition school fees 80000', 80000, 'expense', 'Responsibilities'],
      ['family support 30000', 30000, 'expense', 'Responsibilities'],
      ['generator diesel 10000', 10000, 'expense', 'Transport'],

      // Good deeds
      ['church tithe 20000', 20000, 'expense', 'Good deeds'],
      ['charity offering 5000', 5000, 'expense', 'Good deeds'],
      ['donated orphan help 15000', 15000, 'expense', 'Good deeds'],
      ['helped neighbour 3000', 3000, 'expense', 'Good deeds'],
      ['alms sadaka 2500', 2500, 'expense', 'Good deeds'],
      ['donation charity box 10000', 10000, 'expense', 'Good deeds'],

      // Personal (replaced legacy Myself category)
      ['barber haircut 4000', 4000, 'expense', 'Personal', undefined, 'myself'],
      ['gym membership 25000', 25000, 'expense', 'Personal', undefined, 'myself'],
      ['skincare cream 12000', 12000, 'expense', 'Personal', undefined, 'myself'],
      ['netflix movies 5000', 5000, 'expense', 'Personal', undefined, 'myself'],
      ['sneakers 45000', 45000, 'expense', 'Personal', undefined, 'myself'],
      ['ps5 game 30000', 30000, 'expense', 'Personal', undefined, 'myself'],

      // Amount variations & dates
      ['UBER trip 2 500 yesterday', 2500, 'expense', 'Transport', '2026-11-30'],
      ['₦12,500.50 supermarket 2026-11-28', 12500.5, 'expense', 'Food and drink', '2026-11-28'],
      ['N3500 mtn airtime', 3500, 'expense', 'Data and airtime', todayKey],
      ['+₦125,000 dividend payout', 125000, 'income', 'Gain', todayKey],
      ['1.5k shawarma', 1500, 'expense', 'Food and drink', todayKey],
      ['CHOWDECK 4,250', 4250, 'expense', 'Food and drink', todayKey],
    ];

    assert.ok(vectors.length >= 80, `Expected >= 80 vectors, got ${vectors.length}`);

    for (const [text, expAmt, expKind, expCat, expDate, expForWhom] of vectors) {
      const p = parseEntry(text, ctx);
      assert.ok(p, `Parser returned null for "${text}"`);
      assert.equal(p.amount, expAmt, `Amount mismatch for "${text}"`);
      assert.equal(p.kind, expKind, `Kind mismatch for "${text}" -> got ${p.kind}`);
      assert.equal(p.category, expCat, `Category mismatch for "${text}" -> got ${p.category}`);
      if (expDate) assert.equal(p.date, expDate, `Date mismatch for "${text}"`);
      if (expForWhom) assert.equal(p.forWhom, expForWhom, `forWhom mismatch for "${text}"`);
    }

    // Ambiguous phrases trigger clarification with top 3 alternatives
    for (const ambig of ['sent 10000', 'paid 5000', 'transfer 3000']) {
      const p = parseEntry(ambig, ctx);
      assert.ok(p);
      assert.equal(p.needsClarification, true, `"${ambig}" should ask clarification`);
      assert.equal(p.alternatives.length, 3, `"${ambig}" should provide 3 options`);
    }

    // Learning: once taught, "sent to mama" parses confidently without clarification
    await ensureUserTreasurySeeded(testUser._id);
    await upsertParserRuleForUser(testUser._id, {
      keyword: 'sent to mama',
      kind: 'expense',
      category: 'Responsibilities',
    });
    const learnedRes = await apiReq('POST', '/api/v1/treasury/parse', {
      text: 'sent to mama 15000',
    });
    assert.equal(learnedRes.status, 200);
    assert.equal(learnedRes.body.data.parsed.category, 'Responsibilities');
    assert.equal(learnedRes.body.data.parsed.kind, 'expense');
    assert.equal(learnedRes.body.data.parsed.needsClarification, false);

    // Idempotent double-submit creates exactly 1 row
    const idemKey = `qa-idem-${Date.now()}`;
    const c1 = await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 4200,
      kind: 'expense',
      category: 'Food and drink',
      note: 'Quick idempotent test',
      date: '2026-12-01',
      idempotencyKey: idemKey,
    });
    const c2 = await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 4200,
      kind: 'expense',
      category: 'Food and drink',
      note: 'Quick idempotent test',
      date: '2026-12-01',
      idempotencyKey: idemKey,
    });
    assert.equal(c1.status, 201);
    assert.equal(c2.status, 201);
    assert.equal(c1.body.data.transaction.id, c2.body.data.transaction.id);
    const sameCount = await TreasuryTransaction.countDocuments({
      userId: testUser._id,
      idempotencyKey: idemKey,
    });
    assert.equal(sameCount, 1);
  });

  test('2. Reversible Migration 010 up()/down()/up() preserves data & checks baseline parity', async () => {
    const db = mongoose.connection.db;
    const prefix = `test_mig010_${Date.now()}_`;
    const txCol = db.collection(`${prefix}transactions`);
    const catCol = db.collection(`${prefix}categories`);
    const uid = new mongoose.Types.ObjectId();

    await catCol.insertOne({
      userId: uid,
      slug: 'food_and_transport',
      name: 'Food and transport',
      direction: 'expense',
      defaultRecipient: 'me',
      subcategories: [],
      isDefault: true,
      sortOrder: 3,
    });
    await txCol.insertMany([
      { userId: uid, direction: 'expense', category: 'Myself', amountEnc: encryptTreasuryNumber(6000), date: '2026-12-01' },
      { userId: uid, direction: 'income', category: 'Income', amountEnc: encryptTreasuryNumber(50000), date: '2026-12-01' },
      { userId: uid, direction: 'expense', category: 'Savings', amountEnc: encryptTreasuryNumber(10000), date: '2026-12-01' },
      { userId: uid, direction: 'expense', category: 'Investments', amountEnc: encryptTreasuryNumber(25000), date: '2026-12-01' },
    ]);

    try {
      await migration010TreasuryOverhaul.up(db, { prefix });
      const rows = await txCol.find({ userId: uid }).toArray();
      assert.equal(rows.length, 4);
      assert.equal(rows.find((r) => r.category === 'Myself').kind, 'expense');
      assert.equal(rows.find((r) => r.category === 'Income').kind, 'income');
      assert.equal(rows.find((r) => r.category === 'Savings').kind, 'savings');
      assert.equal(rows.find((r) => r.category === 'Investments').kind, 'investment');

      const cats = await catCol.find({ userId: uid }).toArray();
      assert.ok(cats.some((c) => c.name === 'Food and drink'));
      assert.ok(cats.some((c) => c.name === 'Transport'));
      assert.ok(cats.some((c) => c.name === 'Investments'));

      await migration010TreasuryOverhaul.down(db, { prefix });
      const afterDown = await txCol.find({ userId: uid }).toArray();
      assert.equal(afterDown.length, 4);
      assert.equal(afterDown[0].kind, undefined);

      await migration010TreasuryOverhaul.up(db, { prefix });
      const afterReUp = await txCol.find({ userId: uid }).toArray();
      assert.equal(afterReUp.length, 4);
      assert.equal(afterReUp.find((r) => r.category === 'Savings').kind, 'savings');
    } finally {
      await Promise.allSettled([
        db.collection(`${prefix}transactions`).drop(),
        db.collection(`${prefix}categories`).drop(),
        db.collection(`${prefix}treasury_parser_rules`).drop(),
        db.collection(`${prefix}treasury_telegram_reveals`).drop(),
      ]);
    }

    // Read-only parity check against Phase 0 live backup snapshot if present
    const backupPath = path.resolve(process.cwd(), 'server/backups/treasury-baseline-2026-12-01.json');
    if (fs.existsSync(backupPath)) {
      const snap = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      const expectedCount =
        snap?.collections?.transactions?.length ?? snap?.baselineSummary?.counts?.transactions ?? 0;
      const liveTxCount = await TreasuryTransaction.countDocuments({ userId: snap.userId });
      assert.equal(liveTxCount, expectedCount, 'Live DB row count drifted from Phase 0 baseline');
    }
  });

  test('3. Spending Log filters, T8 stable Totals-by-Category panel, savings toggle, timezone boundaries & 10k-entry scale', async () => {
    await TreasuryTransaction.deleteMany({ userId: testUser._id });

    // Seed mixed entries across kinds, categories, and months
    const seedEntries = [
      { amount: 150000, kind: 'income', category: 'Income', note: 'Salary Dec', date: '2026-12-01' },
      { amount: 40000, kind: 'investment', category: 'Investments', note: 'Risevest T-bill', date: '2026-12-01' },
      { amount: 25000, kind: 'savings', category: 'Savings', note: 'Emergency vault', date: '2026-12-01' },
      { amount: 8500, kind: 'expense', category: 'Girlfriend', recipient: 'girlfriend', note: 'Dinner date', date: '2026-12-02' },
      { amount: 3500, kind: 'expense', category: 'Food and drink', note: 'Chowdeck lunch', date: '2026-12-02' },
      { amount: 2200, kind: 'expense', category: 'Transport', note: 'Uber to VI', date: '2026-12-03' },
      { amount: 9000, kind: 'expense', category: 'Food and drink', note: 'Supermarket rice', date: '2026-11-28' },
    ];
    const createdIds = [];
    for (const item of seedEntries) {
      const r = await apiReq('POST', '/api/v1/treasury/transactions', item);
      assert.equal(r.status, 201);
      createdIds.push(r.body.data.transaction.id);
    }

    // Verify income, investment, savings excluded from Spent by default (8500 + 3500 + 2200 + 9000 = 23200, or Dec = 14200)
    const ovBefore = await getTreasuryOverview(testUser._id, {
      period: 'month',
      now: new Date('2026-12-05T12:00:00Z'),
    });
    assert.equal(ovBefore.metrics.month.totalIncome, 150000);
    assert.equal(ovBefore.metrics.month.totalInvested, 40000);
    assert.equal(ovBefore.metrics.month.totalSaved, 25000);
    assert.equal(ovBefore.metrics.month.totalExpense, 14200);

    // Savings counts as spending only when flag flips true
    const mSavedOff = computeTreasuryMetrics(seedEntries.slice(0, 6), [], {
      savingsCountsAsSpending: false,
      todayKey: '2026-12-05',
    });
    const mSavedOn = computeTreasuryMetrics(seedEntries.slice(0, 6), [], {
      savingsCountsAsSpending: true,
      todayKey: '2026-12-05',
    });
    assert.equal(mSavedOff.totalExpense, 14200);
    assert.equal(mSavedOn.totalExpense, 39200);

    // Filter Spending Log: search + date + kind + minAmount
    const filtered = await apiReq(
      'GET',
      '/api/v1/treasury/transactions?q=chowdeck&from=2026-12-01&to=2026-12-31&kinds=expense&minAmount=1000'
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.transactions.length, 1);
    assert.equal(filtered.body.data.filteredTotal, 3500);
    assert.equal(
      filtered.body.data.transactions.reduce((acc, tx) => acc + tx.amountMinor, 0),
      filtered.body.data.filteredTotalMinor
    );

    // Day-by-day totals sum matches filtered total
    const dayFiltered = await listTreasuryTransactionsFiltered(testUser._id, {
      from: '2026-12-01',
      to: '2026-12-31',
      kinds: 'expense',
    });
    const dailyMap = new Map();
    for (const tx of dayFiltered.transactions) {
      dailyMap.set(tx.date, (dailyMap.get(tx.date) || 0) + tx.amountMinor);
    }
    const dailySum = [...dailyMap.values()].reduce((a, b) => a + b, 0);
    assert.equal(dailySum, dayFiltered.filteredTotalMinor);

    // T8 invariant: Overview totals-by-category unchanged when Spending Log filters apply
    const ovAfterFilter = await getTreasuryOverview(testUser._id, {
      period: 'month',
      category: 'Transport',
      now: new Date('2026-12-05T12:00:00Z'),
    });
    assert.deepEqual(ovAfterFilter.metrics.month.byCategory, ovBefore.metrics.month.byCategory);

    // Editing an entry's kind & category recalculates totals immediately
    const patchRes = await apiReq('PATCH', `/api/v1/treasury/transactions/${createdIds[5]}`, {
      kind: 'investment',
      category: 'Investments',
    });
    assert.equal(patchRes.status, 200);
    const ovAfterEdit = await getTreasuryOverview(testUser._id, {
      period: 'month',
      now: new Date('2026-12-05T12:00:00Z'),
    });
    assert.equal(ovAfterEdit.metrics.month.totalExpense, 12000);
    assert.equal(ovAfterEdit.metrics.month.totalInvested, 42200);

    // Empty filter state
    const emptyRes = await apiReq('GET', '/api/v1/treasury/transactions?q=nonexistent_xyz_999');
    assert.equal(emptyRes.status, 200);
    assert.equal(emptyRes.body.data.transactions.length, 0);
    assert.equal(emptyRes.body.data.filteredTotalMinor, 0);

    // Timezone boundary: 2026-11-30T23:30:00Z is 2026-12-01 00:30 in Africa/Porto-Novo (UTC+1)
    const localKey = await getUserTodayKey(testUser._id, new Date('2026-11-30T23:30:00.000Z'));
    assert.equal(localKey, '2026-12-01');

    // Scale performance check: insert 10,000 synthetic rows directly and paginate/filter quickly
    const bulkUser = new mongoose.Types.ObjectId();
    const encAmt = encryptTreasuryNumber(1500);
    const encNote = encryptTreasuryText('Synthetic load item');
    const docs = [];
    for (let i = 0; i < 10000; i += 1) {
      docs.push({
        userId: bulkUser,
        date: i % 2 === 0 ? '2026-12-01' : '2026-12-02',
        kind: i % 10 === 0 ? 'income' : 'expense',
        direction: i % 10 === 0 ? 'income' : 'expense',
        category: i % 10 === 0 ? 'Income' : i % 3 === 0 ? 'Food and drink' : 'Myself',
        recipient: 'me',
        amountEnc: encAmt,
        noteEnc: encNote,
        merchant: i % 50 === 0 ? 'ChowdeckSpecial' : 'Vendor',
      });
    }
    try {
      await TreasuryTransaction.collection.insertMany(docs, { ordered: false });
      const t0 = Date.now();
      const pageRes = await listTreasuryTransactionsFiltered(bulkUser, {
        categories: 'Food and drink',
        from: '2026-12-01',
        to: '2026-12-01',
        page: 1,
        limit: 50,
      });
      const elapsedMs = Date.now() - t0;
      assert.equal(pageRes.transactions.length, 50);
      assert.ok(pageRes.filteredCount > 1000);
      assert.ok(elapsedMs < 45000, `10k filter took too long: ${elapsedMs}ms`);
    } finally {
      await TreasuryTransaction.deleteMany({ userId: bulkUser });
    }
  });

  test('4. Budgets (on_track / near_limit / over_limit / remainingPerDay) & Goals (progressPct / neededPerMonth / contributions)', async () => {
    await TreasuryBudget.deleteMany({ userId: testUser._id });
    await TreasuryGoal.deleteMany({ userId: testUser._id });

    const budgets = [
      { category: 'Transport', limit: 10000, active: true }, // 2200 -> 22% on_track
      { category: 'Girlfriend', limit: 10000, active: true }, // 8500 -> 85% near_limit
      { category: 'Food and drink', limit: 3000, active: true }, // 3500 -> 116.7% over_limit
    ];
    const txs = [
      { amount: 2200, kind: 'expense', category: 'Transport' },
      { amount: 8500, kind: 'expense', category: 'Girlfriend' },
      { amount: 3500, kind: 'expense', category: 'Food and drink' },
    ];
    const m = computeTreasuryMetrics(txs, budgets, { todayKey: '2026-12-22' }); // 10 days left (Dec 22..31)
    assert.equal(m.remainingDaysInMonth, 10);

    const bTr = m.budgetStatuses.find((b) => b.category === 'Transport');
    const bGf = m.budgetStatuses.find((b) => b.category === 'Girlfriend');
    const bFd = m.budgetStatuses.find((b) => b.category === 'Food and drink');
    assert.equal(bTr.status, 'on_track');
    assert.equal(bTr.remaining, 7800);
    assert.equal(bTr.remainingPerDay, 780);
    assert.equal(bGf.status, 'near_limit');
    assert.equal(bGf.nearLimit, true);
    assert.equal(bFd.status, 'over_limit');
    assert.equal(bFd.overLimit, true);
    assert.equal(bFd.overBy, 500);

    const needed = computeGoalNeededPerMonth(
      { target: 120000, current: 20000, targetDate: '2027-06-01' },
      '2026-12-01'
    );
    assert.ok(needed.monthsLeft >= 6);
    assert.ok(needed.neededPerMonth > 0);

    const goal = await TreasuryGoal.create({
      userId: testUser._id,
      name: 'Dad Laptop Upgrade',
      kind: 'family',
      targetEnc: encryptTreasuryNumber(100000),
      currentEnc: encryptTreasuryNumber(25000),
    });
    const contributed = await addGoalContribution(testUser._id, goal._id, {
      amount: 25000,
      date: '2026-12-05',
      note: 'December bonus split',
    });
    assert.equal(contributed.current, 50000);
    assert.equal(contributed.progressPct, 50);
    assert.equal(contributed.contributions.length, 1);
  });

  test('5. Telegram Privacy, Mask Mode, Reveal / Hide now / Crash Recovery, Shared Parser & Security', async () => {
    resetTelegramBotStateForTests();
    clearTreasuryRevealTimersForTests();

    const chatId = `991188${Math.floor(Math.random() * 1000)}`;
    await CsNotificationSetting.findOneAndUpdate(
      { userId: testUser._id },
      {
        $set: {
          'channels.telegram.enabled': true,
          'channels.telegram.chatId': chatId,
          timezone: 'Africa/Porto-Novo',
        },
      },
      { upsert: true }
    );
    await TreasuryChatState.findOneAndUpdate(
      { userId: testUser._id },
      { $set: { maskedTelegramAmounts: true } },
      { upsert: true }
    );

    const calls = [];
    const mockFetch = async (url, init) => {
      const method = String(url).split('/').pop();
      const body = init?.body ? JSON.parse(init.body) : {};
      calls.push({ method, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          result: { message_id: body.message_id || calls.length + 500 },
        }),
      };
    };

    // A. Mask mode ON regex scan: ZERO real money figures may appear in any masked output
    const forbiddenDigitsRx = /(?:₦|NGN|XOF)\s*\d|\b(?:150,000|40,000|25,000|8,500|3,500|12,000|42,200)\b/;
    const cmdQueries = [
      '',
      'summary',
      'week',
      'advice',
      'how much did I spend on girlfriend this month?',
      'bolt 3500',
    ];
    for (let i = 0; i < cmdQueries.length; i += 1) {
      await processTelegramUpdate(
        {
          update_id: 50000 + i,
          message: { chat: { id: chatId }, from: { id: chatId }, text: `/finance ${cmdQueries[i]}`.trim() },
        },
        { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
      );
      const sent = calls[calls.length - 1];
      assert.equal(sent.method, 'sendMessage');
      assert.ok(sent.body.text.includes(MASKED_AMOUNT_PLACEHOLDER), `Missing placeholder in reply for "${cmdQueries[i]}"`);
      assert.ok(!forbiddenDigitsRx.test(sent.body.text), `LEAK DETECTED in masked reply for "${cmdQueries[i]}": ${sent.body.text}`);
    }

    // Also test scheduler masked nightly summary
    const schedNotices = [];
    await runTreasuryDailyCheckForUser(testUser._id, {
      now: new Date('2026-12-06T21:15:00+01:00'),
      sendImpl: async (p) => {
        schedNotices.push(p);
        return { ok: true };
      },
    });
    for (const notice of schedNotices) {
      if (notice.type === 'TREASURY_NIGHTLY_SUMMARY') {
        assert.ok(notice.text.includes(MASKED_AMOUNT_PLACEHOLDER));
        assert.ok(!forbiddenDigitsRx.test(notice.text), `Nightly summary leaked amount: ${notice.text}`);
      }
    }

    // B. Reveal edits SAME message to unmasked + Hide now, then auto re-masks after TTL
    await processTelegramUpdate(
      {
        update_id: 50100,
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/finance' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const maskedSend = calls[calls.length - 1];
    const msgId = maskedSend.body.reply_markup ? maskedSend : null;
    const revealBtnData = maskedSend.body.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data;
    assert.ok(msgId && revealBtnData?.startsWith('fin:reveal:'));
    const sentMessageId = calls.length + 500;

    await processTelegramUpdate(
      {
        update_id: 50101,
        callback_query: {
          id: 'cb_reveal_1',
          data: revealBtnData,
          message: { chat: { id: chatId }, message_id: sentMessageId },
        },
      },
      {
        fetchImpl: mockFetch,
        skipRatePace: true,
        tokenOverride: '123456:MASK_TEST_TOKEN',
        revealSecondsOverride: 0.12,
      }
    );
    const revealEdit = calls.find((c) => c.method === 'editMessageText');
    assert.ok(revealEdit, 'Expected editMessageText call on Reveal tap');
    assert.equal(String(revealEdit.body.message_id), String(sentMessageId));
    assert.match(revealEdit.body.text, /150,000/);
    assert.equal(revealEdit.body.reply_markup?.inline_keyboard?.[0]?.[0]?.text, 'Hide now');

    // Wait (polling up to 3s for MongoDB round-trip) for auto re-mask timer to fire and edit the SAME message back to ••••
    for (let w = 0; w < 60; w += 1) {
      if (calls.filter((c) => c.method === 'editMessageText').length >= 2) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const remaskEdits = calls.filter((c) => c.method === 'editMessageText');
    assert.ok(remaskEdits.length >= 2, 'Expected auto re-mask editMessageText after TTL');
    const latestEdit = remaskEdits[remaskEdits.length - 1];
    assert.equal(String(latestEdit.body.message_id), String(sentMessageId));
    assert.ok(latestEdit.body.text.includes(MASKED_AMOUNT_PLACEHOLDER));
    assert.ok(!latestEdit.body.text.includes('150,000'));

    // C. Hide now immediately re-masks
    await processTelegramUpdate(
      {
        update_id: 50102,
        callback_query: {
          id: 'cb_reveal_2',
          data: revealBtnData,
          message: { chat: { id: chatId }, message_id: sentMessageId },
        },
      },
      {
        fetchImpl: mockFetch,
        skipRatePace: true,
        tokenOverride: '123456:MASK_TEST_TOKEN',
        revealSecondsOverride: 60,
      }
    );
    const hideBtnData = `fin:hide:${revealBtnData.split(':')[2]}`;
    await processTelegramUpdate(
      {
        update_id: 50103,
        callback_query: {
          id: 'cb_hide_1',
          data: hideBtnData,
          message: { chat: { id: chatId }, message_id: sentMessageId },
        },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const hideEdit = calls.filter((c) => c.method === 'editMessageText').pop();
    assert.ok(hideEdit.body.text.includes(MASKED_AMOUNT_PLACEHOLDER));
    clearTreasuryRevealTimersForTests();

    // D. Crash recovery: expired active doc in DB re-masked on startup sweep
    const crashedDoc = await TreasuryTelegramReveal.create({
      userId: testUser._id,
      chatId,
      messageId: '987654',
      expiresAt: new Date(Date.now() - 30000),
      maskedTitle: 'Treasury Overview',
      maskedTextEnc: encryptTreasuryText(`Today spent: ${formatTelegramMoney(0, { masked: true })}`),
      maskedReplyMarkup: { inline_keyboard: [[{ text: 'Reveal', callback_data: 'fin:reveal:crash' }]] },
      status: 'active',
    });
    const sweepCalls = [];
    const sweepRes = await sweepExpiredTreasuryReveals({
      fetchImpl: async (u, i) => {
        sweepCalls.push(JSON.parse(i.body));
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 987654 } }) };
      },
      tokenOverride: '123456:MASK_TEST_TOKEN',
    });
    assert.ok(sweepRes.sweptCount >= 1);
    assert.equal(sweepCalls[0].message_id, 987654);
    assert.ok(sweepCalls[0].text.includes(MASKED_AMOUNT_PLACEHOLDER));
    const reloadedCrashDoc = await TreasuryTelegramReveal.findById(crashedDoc._id).lean();
    assert.equal(reloadedCrashDoc.status, 'remasked');

    // E. Permanent /mask off & /mask status
    const maskStatus = await handleTreasuryTelegramCommand(testUser._id, 'mask status', {
      fromUserId: chatId,
    });
    assert.match(maskStatus.text, /Mask Mode is ON/i);
    await processTelegramUpdate(
      { update_id: 50104, message: { chat: { id: chatId }, from: { id: chatId }, text: '/mask off' } },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const unmaskedReply = await handleTreasuryTelegramCommand(testUser._id, '', {
      fromUserId: chatId,
      chatId,
    });
    assert.match(unmaskedReply.text, /150,000/);
    assert.equal(unmaskedReply.revealMeta, undefined);

    // F. Security: Unauthorized chat & callback silently ignored (ZERO outbound requests!)
    const callCountBeforeUnauth = calls.length;
    const unauthMsg = await processTelegramUpdate(
      { update_id: 50200, message: { chat: { id: '444333222' }, text: '/finance' } },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const unauthCb = await processTelegramUpdate(
      {
        update_id: 50201,
        callback_query: {
          id: 'cb_unauth',
          data: revealBtnData,
          message: { chat: { id: '444333222' }, message_id: 1 },
        },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    assert.equal(unauthMsg.authorized, false);
    assert.equal(unauthMsg.ignored, true);
    assert.equal(unauthCb.authorized, false);
    assert.equal(unauthCb.ignored, true);
    assert.equal(calls.length, callCountBeforeUnauth);

    // G. Shared parser in Telegram + fin:pick learning
    await processTelegramUpdate(
      {
        update_id: 50202,
        message: { chat: { id: chatId }, from: { id: chatId }, text: '/finance sent 10000' },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const clarifyMsg = calls[calls.length - 1];
    const pickBtn = clarifyMsg.body.reply_markup?.inline_keyboard?.[0]?.[0];
    assert.ok(pickBtn?.callback_data?.startsWith('fin:pick:'));
    await processTelegramUpdate(
      {
        update_id: 50203,
        callback_query: {
          id: 'cb_pick_1',
          data: pickBtn.callback_data,
          message: { chat: { id: chatId }, message_id: 999 },
        },
      },
      { fetchImpl: mockFetch, skipRatePace: true, tokenOverride: '123456:MASK_TEST_TOKEN' }
    );
    const learnedRule = await TreasuryParserRule.findOne({
      userId: testUser._id,
      normalizedKeyword: 'sent',
    }).lean();
    assert.ok(learnedRule, 'Expected Telegram pick callback to learn parser rule for "sent"');

    // H. Failure injection on editMessageText: 401/403/400 (no retry), 429 retry_after (retries), 500 backoff + token redaction
    for (const status of [401, 403, 400]) {
      let n = 0;
      const failRes = await telegramService.editMessageText(chatId, 123, 'hello', {
        tokenOverride: '999999:SUPER_SECRET_BOT_TOKEN',
        sleepFn: async () => {},
        fetchImpl: async () => {
          n += 1;
          return {
            ok: false,
            status,
            json: async () => ({
              ok: false,
              description: `${status} error calling bot999999:SUPER_SECRET_BOT_TOKEN`,
            }),
          };
        },
      });
      assert.equal(failRes.ok, false);
      assert.equal(n, 1, `HTTP ${status} must not retry`);
      assert.ok(!failRes.message.includes('SUPER_SECRET_BOT_TOKEN'), 'Bot token leaked in error');
    }

    let rateCalls = 0;
    const rateRes = await telegramService.editMessageText(chatId, 123, 'hello', {
      tokenOverride: '999999:SUPER_SECRET_BOT_TOKEN',
      sleepFn: async () => {},
      fetchImpl: async () => {
        rateCalls += 1;
        if (rateCalls === 1) {
          return {
            ok: false,
            status: 429,
            json: async () => ({ ok: false, parameters: { retry_after: 1 }, description: 'Too Many Requests' }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 123 } }) };
      },
    });
    assert.equal(rateRes.ok, true);
    assert.equal(rateCalls, 2);

    let err500Calls = 0;
    const res500 = await telegramService.editMessageText(chatId, 123, 'hello', {
      tokenOverride: '999999:SUPER_SECRET_BOT_TOKEN',
      maxRetries: 2,
      sleepFn: async () => {},
      fetchImpl: async () => {
        err500Calls += 1;
        if (err500Calls <= 2) {
          return { ok: false, status: 500, json: async () => ({ ok: false, description: 'Internal error' }) };
        }
        return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 123 } }) };
      },
    });
    assert.equal(res500.ok, true);
    assert.equal(err500Calls, 3);

    // I. Client bundle never contains TELEGRAM_BOT_TOKEN
    const distAssetsDir = path.resolve(process.cwd(), 'client/dist/assets');
    if (fs.existsSync(distAssetsDir)) {
      const tokenSecret = String(env.TELEGRAM_BOT_TOKEN || '').trim();
      for (const file of fs.readdirSync(distAssetsDir)) {
        if (!file.endsWith('.js')) continue;
        const jsContent = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
        assert.ok(!jsContent.includes('TELEGRAM_BOT_TOKEN'), `Literal TELEGRAM_BOT_TOKEN found in ${file}`);
        if (tokenSecret.length > 10) {
          assert.ok(!jsContent.includes(tokenSecret), `Live bot token secret found in ${file}`);
        }
      }
    }
  });
});
