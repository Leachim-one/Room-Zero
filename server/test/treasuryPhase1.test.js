import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { ModulePreference } from '../src/modules/navigation/ModulePreference.model.js';
import { updateUserModuleFlag } from '../src/modules/navigation/moduleFlags.service.js';
import { migration011TreasuryDataCorrectness } from '../src/modules/migrations/011_treasury_data_correctness.migration.js';
import { TreasuryAccount } from '../src/modules/treasury/TreasuryAccount.model.js';
import { TreasuryTransaction } from '../src/modules/treasury/TreasuryTransaction.model.js';
import { TreasuryCategory } from '../src/modules/treasury/TreasuryCategory.model.js';
import { TreasuryBudget } from '../src/modules/treasury/TreasuryBudget.model.js';
import { TreasuryGoal } from '../src/modules/treasury/TreasuryGoal.model.js';
import { TreasuryAdviceLog } from '../src/modules/treasury/TreasuryAdviceLog.model.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';
import { TreasuryParserRule } from '../src/modules/treasury/TreasuryParserRule.model.js';
import { parseEntry, normalizeNoteKey } from '../src/modules/treasury/treasuryParser.js';
import {
  computeTreasuryMetrics,
  buildGroundedAdviceCards,
} from '../src/modules/treasury/treasuryAdvice.service.js';
import { isEncryptedField, encryptTreasuryNumber, encryptTreasuryText } from '../src/modules/treasury/treasuryCrypto.js';
import {
  ensureUserTreasurySeeded,
  addGoalContribution,
  getUserTodayKey,
} from '../src/modules/treasury/treasury.service.js';
import {
  buildCleanPhase1Fixture,
  buildEditRegressionFixture,
} from './fixtures/treasuryFixtures.js';

let server;
let baseUrl;
let testUser;
let authToken;
let todayKey;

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
    name: 'Treasury Phase 1 QA User',
    email: `treasury.p1.${Date.now()}_${Math.floor(Math.random() * 10000)}@roomzero.test`,
    password: 'TestPassword123!',
    timezone: 'Africa/Porto-Novo',
    signupDate: new Date(),
  });
  authToken = jwt.sign({ userId: String(testUser._id) }, env.JWT_SECRET, { expiresIn: '2h' });
  await updateUserModuleFlag(testUser._id, { flagKey: 'treasury', enabled: true });
  todayKey = await getUserTodayKey(testUser._id);
});

after(async () => {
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
      ModulePreference.deleteMany({ userId: uid }),
      User.deleteOne({ _id: uid }),
    ]);
  }
  await mongoose.disconnect();
});

describe('Treasury Phase 1: Data Correctness, Shared Taxonomy & Guardrails', () => {
  test('1. Type resolution order (prefix > selected > learned > default) & conflict override', () => {
    const learnedRules = [
      {
        id: 'rule1',
        keyword: 'lunch',
        normalizedKeyword: 'lunch',
        kind: 'savings',
        category: 'Savings',
        forWhom: 'myself',
      },
    ];

    // 1) Explicit '+' prefix beats selected 'expense' button and records conflict
    const pPrefixConflict = parseEntry('+150000 salary', {
      selectedType: 'expense',
      userSelectedType: true,
      learnedRules,
    });
    assert.equal(pPrefixConflict.kind, 'income');
    assert.equal(pPrefixConflict.detectedBy, 'prefix');
    assert.equal(pPrefixConflict.amount, 150000);
    assert.ok(pPrefixConflict.conflict);
    assert.equal(pPrefixConflict.conflict.selectedType, 'expense');
    assert.equal(pPrefixConflict.conflict.prefixType, 'income');
    assert.equal(pPrefixConflict.conflict.overridden, false);

    // One-tap override lets user force 'expense'
    const pOverridden = parseEntry('+150000 salary', {
      selectedType: 'expense',
      userSelectedType: true,
      overrideConflict: true,
      learnedRules,
    });
    assert.equal(pOverridden.kind, 'expense');
    assert.equal(pOverridden.detectedBy, 'selected');
    assert.equal(pOverridden.conflict.overridden, true);

    // 2) Selected button beats learned mapping when no explicit prefix/keyword exists
    const pSelected = parseEntry('lunch 2500', {
      selectedType: 'expense',
      userSelectedType: true,
      learnedRules,
    });
    assert.equal(pSelected.kind, 'expense');
    assert.equal(pSelected.detectedBy, 'selected');

    // 3) Learned mapping beats default dictionary (keyed only on note text, never amount)
    const pLearned = parseEntry('lunch 9500', { learnedRules });
    assert.equal(pLearned.kind, 'savings');
    assert.equal(pLearned.detectedBy, 'learned');
    assert.equal(pLearned.forWhom, 'myself');

    // 4) "gf dinner 10000" separates purpose Food and drink + forWhom=girlfriend & strips amount in normalizeNoteKey
    assert.equal(normalizeNoteKey('gf dinner 10000'), 'gf dinner');
    const pGfDinner = parseEntry('gf dinner 10000', {});
    assert.equal(pGfDinner.kind, 'expense');
    assert.equal(pGfDinner.category, 'Food and drink');
    assert.equal(pGfDinner.forWhom, 'girlfriend');
  });

  test('2. Clean standalone fixture produces exact expected totals & expense-only categories', () => {
    const clean = buildCleanPhase1Fixture('2026-12');
    const metrics = computeTreasuryMetrics(clean.entries, [], { todayKey: '2026-12-10' });

    assert.equal(metrics.totalIncome, clean.expected.earned);
    assert.equal(metrics.totalExpense, clean.expected.spent);
    assert.equal(metrics.totalInvested, clean.expected.invested);
    assert.equal(metrics.totalSaved, clean.expected.saved);
    assert.equal(metrics.unallocated, clean.expected.unallocated);

    // Strict separation: Salary, Freelance, Gain, and Investments must NOT appear in byCategory
    assert.equal(metrics.byCategory.Salary, undefined);
    assert.equal(metrics.byCategory.Freelance, undefined);
    assert.equal(metrics.byCategory.Gain, undefined);
    assert.equal(metrics.byCategory.Investments, undefined);
    assert.equal(metrics.byCategory['Food and drink'], 10000);
    assert.equal(metrics.byCategory.Transport, 10000);
  });

  test('3. Edit-regression fixture triggers >100% unusual ratio flag &Review entries catches all bugs before user approval', async () => {
    await Promise.all([
      TreasuryTransaction.deleteMany({ userId: testUser._id }),
      TreasuryParserRule.deleteMany({ userId: testUser._id }),
    ]);

    const reg = buildEditRegressionFixture(todayKey);

    // Unit-level advice card test on regression fixture -> must NOT claim "On Track" at 147.9%
    const regMetrics = computeTreasuryMetrics(reg.entries, [], { todayKey });
    assert.equal(regMetrics.totalIncome, reg.expectedBeforeReview.earned);
    assert.equal(regMetrics.totalExpense, reg.expectedBeforeReview.spent);
    assert.equal(regMetrics.totalInvested, reg.expectedBeforeReview.invested);
    assert.equal(regMetrics.totalSaved, reg.expectedBeforeReview.saved);
    assert.equal(regMetrics.unallocated, reg.expectedBeforeReview.unallocated);
    assert.equal(regMetrics.ratioFlags.setAsidePctOfIncome, 147.9);
    assert.equal(regMetrics.ratioFlags.setAsideExceedsIncome, true);

    const regCards = buildGroundedAdviceCards({
      monthMetrics: regMetrics,
      weekMetrics: regMetrics,
    });
    assert.ok(
      regCards.some((c) => /Unusual Set-Aside Ratio/i.test(c.title)),
      'Must emit unusual ratio warning when set-aside exceeds 100%'
    );
    assert.ok(
      !regCards.some((c) => /On Track/i.test(c.title)),
      'Must NOT report Savings Policy On Track at 147.9%'
    );

    // Persist regression fixture via direct DB docs (simulating legacy pre-Phase-1 entries)
    await ensureUserTreasurySeeded(testUser._id);
    const insertedTxs = {};
    for (const e of reg.entries) {
      const created = await TreasuryTransaction.create({
        userId: testUser._id,
        date: e.date,
        amountEnc: encryptTreasuryNumber(e.amount),
        direction: e.direction,
        kind: e.kind,
        category: e.category,
        forWhom: e.forWhom || '',
        recipient: e.forWhom === 'girlfriend' ? 'girlfriend' : 'me',
        retyped: Boolean(e.retyped),
        editHistoryEnc: e.editHistory ? encryptTreasuryText(JSON.stringify(e.editHistory)) : '',
        noteEnc: encryptTreasuryText(e.note),
        merchantEnc: encryptTreasuryText(e.merchant || ''),
        source: 'manual',
      });
      insertedTxs[e.key] = created;
    }

    const pollutedRule = await TreasuryParserRule.create({
      userId: testUser._id,
      keyword: reg.rules[0].keyword,
      normalizedKeyword: reg.rules[0].normalizedKeyword,
      kind: reg.rules[0].kind,
      category: reg.rules[0].category,
      forWhom: '',
      hitCount: reg.rules[0].hitCount,
    });

    // Review endpoint detects the 3 problematic transactions AND the polluted rule
    const revRes = await apiReq('GET', '/api/v1/treasury/review-entries');
    assert.equal(revRes.status, 200);
    const { flaggedTransactions, flaggedRules } = revRes.body.data;

    assert.equal(flaggedTransactions.length, 3);
    const flaggedRuleItem = flaggedRules.find((r) => r.id === String(pollutedRule._id));
    assert.ok(flaggedRuleItem, 'Polluted "gf dinner 10000" rule must be flagged');
    assert.equal(flaggedRuleItem.suggestion.keyword, 'gf dinner');
    assert.equal(flaggedRuleItem.suggestion.kind, 'expense');
    assert.equal(flaggedRuleItem.suggestion.category, 'Food and drink');
    assert.equal(flaggedRuleItem.suggestion.forWhom, 'girlfriend');

    // Approve fixes through API (nothing changes before this approval)
    const applyRes = await apiReq('POST', '/api/v1/treasury/review-entries/apply', {
      transactionFixes: [
        {
          id: String(insertedTxs.income_retyped_to_savings._id),
          type: 'income',
          category: 'Salary',
          forWhom: '',
        },
        {
          id: String(insertedTxs.gf_dinner_retyped_to_savings._id),
          type: 'expense',
          category: 'Food and drink',
          forWhom: 'girlfriend',
        },
        {
          id: String(insertedTxs.misclassified_food_transport_income._id),
          type: 'income',
          category: 'Gain',
          forWhom: '',
        },
      ],
      ruleFixes: [
        {
          id: String(pollutedRule._id),
          keyword: 'gf dinner',
          kind: 'expense',
          category: 'Food and drink',
          forWhom: 'girlfriend',
        },
      ],
    });
    assert.equal(applyRes.status, 200);
    assert.equal(applyRes.body.data.updatedTransactions, 3);
    assert.equal(applyRes.body.data.updatedRules, 1);

    // Legacy categories that now have 0 entries are auto-archived
    const gfCat = await TreasuryCategory.findOne({ userId: testUser._id, slug: 'girlfriend' }).lean();
    assert.equal(gfCat.archived, true);

    // Overview now matches CLEAN_PHASE1_EXPECTED exactly
    const ovRes = await apiReq('GET', '/api/v1/treasury/overview?period=month');
    assert.equal(ovRes.status, 200);
    const m = ovRes.body.data.metrics.month;
    assert.equal(m.totalIncome, reg.expectedAfterReview.earned);
    assert.equal(m.totalExpense, reg.expectedAfterReview.spent);
    assert.equal(m.totalInvested, reg.expectedAfterReview.invested);
    assert.equal(m.totalSaved, reg.expectedAfterReview.saved);
    assert.equal(m.unallocated, reg.expectedAfterReview.unallocated);
    assert.equal(ovRes.body.data.totalsByCategory.Gain, undefined);
    assert.equal(ovRes.body.data.totalsByCategory['Food and drink'], 10000);
    assert.equal(ovRes.body.data.totalsByCategory.Transport, 10000);
  });

  test('4. Re-typing guardrail records encrypted editHistory & does NOT poison learned mappings', async () => {
    const beforeRules = await TreasuryParserRule.countDocuments({ userId: testUser._id });

    const createRes = await apiReq('POST', '/api/v1/treasury/transactions', {
      amount: 12000,
      type: 'expense',
      category: 'Food and drink',
      forWhom: 'girlfriend',
      note: 'suya date',
      date: todayKey,
    });
    assert.equal(createRes.status, 201);
    const txId = createRes.body.data.transaction.id;

    // Re-type Expense -> Savings WITHOUT learnMapping
    const patchRes = await apiReq('PATCH', `/api/v1/treasury/transactions/${txId}`, {
      type: 'savings',
      category: 'Savings',
    });
    assert.equal(patchRes.status, 200);
    const updated = patchRes.body.data.transaction;
    assert.equal(updated.type, 'savings');
    assert.equal(updated.retyped, true);
    assert.ok(Array.isArray(updated.editHistory) && updated.editHistory.length === 1);
    assert.equal(updated.editHistory[0].changes[0].from, 'expense');
    assert.equal(updated.editHistory[0].changes[0].to, 'savings');

    // Confirm editHistoryEnc is encrypted with AES-256-GCM in raw Mongo doc
    const rawDoc = await TreasuryTransaction.findById(txId).lean();
    assert.equal(isEncryptedField(rawDoc.editHistoryEnc), true);

    // Re-typing MUST NOT create a learned mapping when learnMapping is false/omitted
    const afterRules = await TreasuryParserRule.countDocuments({ userId: testUser._id });
    assert.equal(afterRules, beforeRules);

    await apiReq('DELETE', `/api/v1/treasury/transactions/${txId}`);
  });

  test('5. Shared taxonomy reflects added/archived categories & editable learned mappings work', async () => {
    const taxRes1 = await apiReq('GET', '/api/v1/treasury/taxonomy');
    assert.equal(taxRes1.status, 200);
    const { taxonomy } = taxRes1.body.data;
    assert.ok(taxonomy.types.some((t) => t.id === 'transfer'));
    assert.ok(taxonomy.forWhomOptions.some((f) => f.value === 'girlfriend'));

    // Legacy categories Myself / Girlfriend / Food and transport must not appear in new-entry pickers
    const expenseNames = taxonomy.categoriesByType.expense.map((c) => c.name);
    assert.ok(!expenseNames.includes('Myself'));
    assert.ok(!expenseNames.includes('Girlfriend'));
    assert.ok(!expenseNames.includes('Food and transport'));
    assert.ok(expenseNames.includes('Food and drink'));
    assert.ok(expenseNames.includes('Transport'));

    // Add a custom category -> appears dynamically in taxonomy; archive it -> disappears
    const addCat = await apiReq('POST', '/api/v1/treasury/categories', {
      name: 'Gym & Fitness',
      defaultKind: 'expense',
    });
    assert.equal(addCat.status, 201);
    const catId = addCat.body.data.category._id || addCat.body.data.category.id;

    const taxRes2 = await apiReq('GET', '/api/v1/treasury/taxonomy');
    assert.ok(
      taxRes2.body.data.taxonomy.categoriesByType.expense.some((c) => c.name === 'Gym & Fitness')
    );

    await apiReq('PATCH', `/api/v1/treasury/categories/${catId}`, { archived: true });
    const taxRes3 = await apiReq('GET', '/api/v1/treasury/taxonomy');
    assert.ok(
      !taxRes3.body.data.taxonomy.categoriesByType.expense.some((c) => c.name === 'Gym & Fitness')
    );

    // Editable learned mapping (strips amount and preserves forWhom + lastUsedAt)
    const rulePost = await apiReq('POST', '/api/v1/treasury/parser-rules', {
      keyword: 'uber to work 4500',
      kind: 'expense',
      category: 'Transport',
      forWhom: 'myself',
    });
    assert.equal(rulePost.status, 201);
    const rule = rulePost.body.data.rule;
    assert.equal(rule.keyword, 'uber to work');
    assert.equal(rule.forWhom, 'myself');
    assert.ok(rule.lastUsedAt);

    const rulePatch = await apiReq('PATCH', `/api/v1/treasury/parser-rules/${rule.id}`, {
      keyword: 'bolt commute',
      kind: 'expense',
      category: 'Transport',
      forWhom: '',
    });
    assert.equal(rulePatch.status, 200);
    assert.equal(rulePatch.body.data.rule.keyword, 'bolt commute');
    assert.equal(rulePatch.body.data.rule.forWhom, '');

    await apiReq('DELETE', `/api/v1/treasury/parser-rules/${rule.id}`);
  });

  test('6. Concurrent seeding produces 3 goals (zero duplicates), goal contributions link to Saved once, & Migration 011 is idempotent/reversible', async () => {
    await Promise.all([
      TreasuryGoal.deleteMany({ userId: testUser._id }),
      TreasuryChatState.updateOne(
        { userId: testUser._id },
        { $set: { goalsSeededAt: null } }
      ),
    ]);

    // Simulate concurrent initial load calls
    await Promise.all([
      ensureUserTreasurySeeded(testUser._id),
      ensureUserTreasurySeeded(testUser._id),
      ensureUserTreasurySeeded(testUser._id),
    ]);
    const seededGoals = await TreasuryGoal.find({ userId: testUser._id }).lean();
    assert.equal(seededGoals.length, 3, 'Must never seed duplicate family goals');

    // Add contribution -> links to exactly 1 Savings transaction
    const goalId = seededGoals[0]._id;
    const preSavedRes = await apiReq('GET', '/api/v1/treasury/overview?period=month');
    const preSaved = preSavedRes.body.data.metrics.month.totalSaved;

    const updatedGoal = await addGoalContribution(testUser._id, goalId, {
      amount: 15000,
      date: todayKey,
      note: 'Monthly goal transfer',
    });
    assert.equal(updatedGoal.contributions.length, 1);
    assert.ok(updatedGoal.contributions[0].transactionId);

    const postSavedRes = await apiReq('GET', '/api/v1/treasury/overview?period=month');
    assert.equal(postSavedRes.body.data.metrics.month.totalSaved, preSaved + 15000);

    // Migration 011 idempotent up + reversible down on isolated prefix
    const db = mongoose.connection.db;
    const prefix = `m011_${Date.now()}_`;
    await db.collection(`${prefix}goals`).insertMany([
      {
        userId: testUser._id,
        name: 'Reliable car fund',
        targetEnc: encryptTreasuryNumber(3500000),
        currentEnc: encryptTreasuryNumber(0),
        contributions: [],
      },
      {
        userId: testUser._id,
        name: 'Reliable car fund',
        targetEnc: encryptTreasuryNumber(3500000),
        currentEnc: encryptTreasuryNumber(0),
        contributions: [],
      },
    ]);
    await db.collection(`${prefix}transactions`).insertOne({
      userId: testUser._id,
      date: todayKey,
      amountEnc: encryptTreasuryNumber(5000),
      direction: 'expense',
      kind: 'expense',
      category: 'Food and drink',
      recipient: 'me',
    });

    try {
      await migration011TreasuryDataCorrectness.up(db, { prefix });
      await migration011TreasuryDataCorrectness.up(db, { prefix }); // second run idempotent
      const deduped = await db.collection(`${prefix}goals`).find({ userId: testUser._id }).toArray();
      assert.equal(deduped.length, 1);

      const txAfterUp = await db.collection(`${prefix}transactions`).findOne({ userId: testUser._id });
      assert.equal(txAfterUp.forWhom, '');
      assert.equal(txAfterUp.retyped, false);

      await migration011TreasuryDataCorrectness.down(db, { prefix });
      const txAfterDown = await db.collection(`${prefix}transactions`).findOne({ userId: testUser._id });
      assert.ok(txAfterDown, 'Migration down must never delete transaction data');
      assert.equal(txAfterDown.forWhom, undefined);
    } finally {
      await db.collection(`${prefix}goals`).drop().catch(() => {});
      await db.collection(`${prefix}transactions`).drop().catch(() => {});
    }
  });
});
