import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsWealthLadder } from '../src/models/CsWealthLadder.js';
import { CsMoneyLogEntry } from '../src/models/CsMoneyLogEntry.js';
import { CsExchangeRateCache } from '../src/models/CsExchangeRateCache.js';
import { CsOpportunity } from '../src/models/CsOpportunity.js';
import { CsDecisionJournal } from '../src/models/CsDecisionJournal.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { CsLedgerSummary } from '../src/models/CsLedgerSummary.js';
import {
  USER_AMBITION_VERBATIM,
  buildCsMentorSystemPrompt,
} from '../src/config/csMentorPrompt.js';
import {
  stripMarkdownForPlainText,
  composePersonalizedLockInMessage,
} from '../src/services/csNotifications.service.js';
import {
  formatNaira,
  formatMoneyDual,
  resolveRateForCurrency,
  parseMoneyInputToNaira,
  logMoneyEntry,
  getMoneyOverviewAndLedger,
  migrateExistingUsdToNaira,
} from '../src/services/csCurrency.service.js';
import {
  buildDefaultLadderRungs,
  celebrateRungAchievement,
} from '../src/services/csWealthLibraryMunger.service.js';
import { evaluateOpportunity } from '../src/services/csOpportunity.service.js';
import { saveOnboarding } from '../src/services/csMentorProfile.service.js';

describe('CS-HumanNaira: Human Style Prompt, Plain-Text Notifications & Section 2C Naira First', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS Naira Tester',
      email: `tg16_hngn_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });

    // Ensure deterministic cached FX rate exists in DB for offline-safe tests
    await CsExchangeRateCache.findOneAndUpdate(
      { pair: 'USD_NGN' },
      {
        $set: {
          officialRate: 1480,
          parallelRate: 1525,
          eurNgnRate: 1620,
          gbpNgnRate: 1900,
          rateDate: '2026-11-18',
          fetchedAt: new Date(),
          provider: 'test_seed_fx',
          sourceUrl: 'https://open.er-api.com/v6/latest/USD',
        },
      },
      { upsert: true }
    );
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsMoneyLogEntry.deleteMany({ userId: testUser._id }),
        CsWealthLadder.deleteMany({ userId: testUser._id }),
        CsOpportunity.deleteMany({ userId: testUser._id }),
        CsDecisionJournal.deleteMany({ userId: testUser._id }),
        CsDayLedger.deleteMany({ userId: testUser._id }),
        CsLedgerSummary.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-STYLE-01: System prompt preserves 2B, documents Human Style + all 6 Rich Blocks + Section 2C Naira rules', () => {
    const prompt = buildCsMentorSystemPrompt({
      profile: {
        preferredName: 'Chidi',
        ambitionStatement: USER_AMBITION_VERBATIM,
        onboarding: {
          monthlyLivingCostNgn: 180000,
          minComfortableIncomeNgn: 600000,
          annualIncomeTargetNgn: 7200000,
        },
      },
    });

    assert.ok(prompt.includes(USER_AMBITION_VERBATIM));
    assert.match(prompt, /STYLE — HOW YOU WRITE EVERY REPLY/);
    assert.match(prompt, /Highest-leverage action right now/);
    assert.match(prompt, /SECTION 2C — NAIRA FIRST/);
    assert.match(prompt, /NOT legal or tax advice/i);
    for (const blockTag of ['```callout', '```steps', '```progress', '```stats', '```timeline', '```chart']) {
      assert.ok(prompt.includes(blockTag), `Prompt missing rich block spec ${blockTag}`);
    }
  });

  test('CS-STYLE-02: stripMarkdownForPlainText removes all markdown from notifications cleanly', () => {
    const dirty = '## Daily Update\n- **Target:** `₦100,000` via [Paystack](https://paystack.com)\n---';
    const clean = stripMarkdownForPlainText(dirty);
    assert.ok(!clean.includes('**'));
    assert.ok(!clean.includes('##'));
    assert.ok(!clean.includes('`'));
    assert.ok(!clean.includes('---'));
    assert.ok(clean.includes('Paystack (https://paystack.com)'));

    const notif = composePersonalizedLockInMessage({
      profile: { preferredName: 'Ada', ambitionStatement: USER_AMBITION_VERBATIM },
      monthlyNetNaira: 250000,
      triggerType: 'test',
    });
    assert.ok(!notif.title.includes('*'));
    assert.ok(!notif.body.includes('**'));
    assert.ok(notif.body.includes('₦250,000'));
  });

  test('CS-2C-01: Naira formatting, dual FX formatting, Money Log, Runway & Onboarding Naira baselines', async () => {
    assert.equal(formatNaira(1500000), '₦1,500,000');
    assert.equal(formatMoneyDual(270000, 200, 'USD', 1350), '₦270,000 ($200 at ₦1,350)');

    await saveOnboarding(testUser._id, {
      goals: 'Earn ₦1,000,000/mo from Nigeria',
      monthlyLivingCostNgn: 150000,
      minComfortableIncomeNgn: 600000,
      annualIncomeTargetNgn: 7200000,
    });

    // Manual override USD income (received)
    const usdEntry = await logMoneyEntry(testUser._id, {
      type: 'income',
      originalAmount: 200,
      originalCurrency: 'USD',
      customOverrideRate: 1350,
      settlementStatus: 'received',
      source: 'Remote Bug Fix',
      client: 'US Startup',
    });
    assert.equal(usdEntry.entry.nairaValue, 270000);
    assert.equal(usdEntry.entry.exchangeRateUsed, 1350);

    // Invoiced-only income MUST NOT count toward received monthly income
    await logMoneyEntry(testUser._id, {
      type: 'income',
      originalAmount: 500000,
      originalCurrency: 'NGN',
      settlementStatus: 'invoiced',
      source: 'Pending SME Invoice',
    });

    // Operating cost in USD using cached rate or manual
    const costEntry = await logMoneyEntry(testUser._id, {
      type: 'cost',
      originalAmount: 20,
      originalCurrency: 'USD',
      customOverrideRate: 1500,
      category: 'ai_api',
      source: 'API Credits',
    });
    assert.equal(costEntry.entry.nairaValue, 30000);

    const overview = await getMoneyOverviewAndLedger(testUser._id, 'Africa/Lagos');
    assert.equal(overview.summary.monthlyIncomeNaira, 270000);
    assert.equal(overview.summary.monthlyPendingNaira, 500000);
    assert.equal(overview.summary.monthlyCostsNaira, 30000);
    assert.equal(overview.summary.monthlyNetNaira, 240000);
    assert.ok(overview.summary.runwayMonths > 0);
  });

  test('CS-2C-02: Wealth Ladder in Naira rejects invoiced/promised rungs, migrates legacy $ rungs, Gatekeeper judges in ₦', async () => {
    const rungs = buildDefaultLadderRungs('Fintech + SaaS', {
      onboarding: { monthlyLivingCostNgn: 200000, minComfortableIncomeNgn: 1200000 },
    });
    assert.equal(rungs.length, 11);
    assert.ok(!rungs.some((r) => /\$\d/.test(r.title)), 'Zero dollar amounts should remain in rung titles');
    assert.match(rungs[3].title, /₦100,000/);

    // Must reject when money is NOT actually received (promised / invoiced / unconfirmed)
    await assert.rejects(
      () =>
        celebrateRungAchievement(testUser._id, 1, {
          celebrationProof: 'Client promised to pay Friday',
          confirmedActuallyReceived: false,
        }),
      /actually received/i
    );

    // Legacy USD ladder migrates cleanly while preserving achieved state & proof
    await CsWealthLadder.create({
      userId: testUser._id,
      currentRungIndex: 1,
      rungs: [
        {
          index: 1,
          key: 'rung_1_first_naira',
          title: 'Rung 1: First Online Naira Earned',
          achieved: true,
          celebrationProof: 'Existing milestone proof',
        },
        {
          index: 3,
          key: 'rung_3_first_100',
          title: 'Rung 3: First $100+ Cumulative Software Income',
          customTargetForPath: 'Cross $100 net earned.',
          exactRequirementsToClear: ['Reach $100+ net earned'],
        },
      ],
    });
    await migrateExistingUsdToNaira({ userId: testUser._id });
    const migrated = await CsWealthLadder.findOne({ userId: testUser._id }).lean();
    assert.equal(migrated.rungs[0].celebrationProof, 'Existing milestone proof');
    assert.match(migrated.rungs[1].title, /₦100,000/);

    // Opportunity Gatekeeper parses "$200" into Naira cleanly
    const parsed = parseMoneyInputToNaira('$200/wk', { rates: { available: true, parallelRate: 1500, rateDate: '2026-11-18' } });
    assert.equal(parsed.nairaValue, 300000);
    assert.match(parsed.displayNaira, /₦300,000/);

    const evalRes = await evaluateOpportunity({
      userId: testUser._id,
      user: testUser,
      title: 'Learn Rust systems programming right now',
      description: 'Side detour before first Paystack client',
      claimedIncome: '$400/mo',
      estimatedCost: '$20',
    });
    assert.equal(evalRes.opportunity.claimedIncomeCurrency, 'USD');
    assert.ok(evalRes.opportunity.claimedIncomeNaira > 0);
    assert.match(evalRes.opportunity.claimedIncome, /₦/);

    // Resolve offline safety check
    assert.throws(
      () => resolveRateForCurrency({ currency: 'USD', rates: { available: false } }),
      /manual exchange rate/i
    );
  });
});
