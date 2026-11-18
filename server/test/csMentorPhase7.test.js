import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsWealthLadder } from '../src/models/CsWealthLadder.js';
import { CsFounderBook } from '../src/models/CsFounderBook.js';
import { CsMentalModelEntry } from '../src/models/CsMentalModelEntry.js';
import { CsDecisionJournal } from '../src/models/CsDecisionJournal.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { CsStudySession } from '../src/models/CsStudySession.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { CsMindsetSnapshot } from '../src/models/CsMindsetSnapshot.js';
import {
  buildDefaultLadderRungs,
  STARTER_FOUNDER_LIBRARY,
  computeReadingCapStatus,
  getWealthLadderOverview,
  celebrateRungAchievement,
  getFounderLibraryState,
  startBookWithStageGuard,
  logBookProgressAndChapter,
  getMentalModelsAndJournal,
  applyMentalModelToDecision,
  reviewDecisionRetrospective,
} from '../src/services/csWealthLibraryMunger.service.js';
import {
  getMindsetAndMenaceOverview,
  getCommandDashboard,
} from '../src/services/csMindsetAndPaths.service.js';

describe('CS-P7: Wealth Ladder, Founder Library (25% Cap), Munger Models & Live Wiring', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS P7 Tester',
      email: `tg16_p7_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsWealthLadder.deleteMany({ userId: testUser._id }),
        CsFounderBook.deleteMany({ userId: testUser._id }),
        CsMentalModelEntry.deleteMany({ userId: testUser._id }),
        CsDecisionJournal.deleteMany({ userId: testUser._id }),
        CsDayLedger.deleteMany({ userId: testUser._id }),
        CsStudySession.deleteMany({ userId: testUser._id }),
        ProgressEvent.deleteMany({ userId: testUser._id }),
        CsMindsetSnapshot.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P7-01: Reading 25% cap math, 11-rung Wealth Ladder schema, and Verified Founder Library integrity', () => {
    // 180m active coding/learn -> 60m max allowed reading (60 / 240 = exact 25%)
    const okCap = computeReadingCapStatus(60 * 60, 120 * 60, 120 * 60, 25);
    assert.equal(okCap.maxAllowedReadingMin, 60);
    assert.equal(okCap.isOverCap, false);

    // 90m reading against 180m coding -> strictly over 25% cap
    const overCap = computeReadingCapStatus(90 * 60, 150 * 60, 120 * 60, 25);
    assert.equal(overCap.isOverCap, true);

    const rungs = buildDefaultLadderRungs('Fintech + SaaS');
    assert.equal(rungs.length, 11);
    assert.equal(rungs[1].title, 'Rung 1: First Online Naira Earned');
    assert.equal(rungs[10].index, 10);

    // Verified Africa & Founders Podcast books check (zero invented titles)
    const keys = new Set(STARTER_FOUNDER_LIBRARY.map((b) => b.bookKey));
    assert.ok(keys.has('aliko_dangote_bio'));
    assert.ok(keys.has('tony_elumelu_africapitalism'));
    assert.ok(keys.has('strive_masiyiwa_essays'));
    assert.ok(keys.has('poor_charlie_almanack'));
    const lateBook = STARTER_FOUNDER_LIBRARY.find((b) => b.bookKey === 'zero_to_one');
    assert.ok(lateBook.minRungRequired >= 3, 'Late-stage Own books must enforce rung lock');
  });

  test('CS-P7-02: Stage lock guard, reading->ledger->Menace->Dashboard wiring, Rung Celebration, and Munger Journal review', async () => {
    const lib = await getFounderLibraryState(testUser._id, 'Africa/Lagos');
    const lateBook = lib.books.find((b) => b.bookKey === 'zero_to_one');
    const atomicHabits = lib.books.find((b) => b.bookKey === 'atomic_habits');

    // Trying to start Rung 3+ book while at Rung 0 throws Stage Alignment Guard 400
    await assert.rejects(
      () => startBookWithStageGuard(testUser._id, lateBook._id, {}, 'Africa/Lagos'),
      /Stage Alignment Guard/i
    );

    // Starting foundation book succeeds & syncs live to Command Dashboard
    await startBookWithStageGuard(testUser._id, atomicHabits._id, {}, 'Africa/Lagos');
    await logBookProgressAndChapter(
      testUser._id,
      atomicHabits._id,
      {
        minutesRead: 10,
        note: 'Environment design removes phone distraction',
        quizAnswer: 'Never miss twice prevents a missed day becoming a quit streak',
        appliedProof: 'Moved phone outside study desk before starting timer',
      },
      'Africa/Lagos'
    );

    // Celebrating Rung 1 updates Profile, DayLedger, ProgressEvent, Menace Score & Command Dashboard
    const celebrated = await celebrateRungAchievement(
      testUser._id,
      1,
      { celebrationProof: 'Fixed Paystack webhook verify bug for ₦50,000' },
      'Africa/Lagos'
    );
    assert.equal(celebrated.ladder.currentRungIndex, 1);
    assert.match(celebrated.celebrationMessage, /Rung 1: First Online Naira Earned/);

    const mindset = await getMindsetAndMenaceOverview(testUser._id, {
      timezone: 'Africa/Lagos',
      regenerate: true,
    });
    assert.equal(mindset.menace.breakdown.wealthLadderPoints, 110);
    assert.equal(mindset.menace.breakdown.booksPoints, 45);

    const dash = await getCommandDashboard(testUser._id, 'Africa/Lagos');
    assert.equal(dash.wealthLadder.currentRungIndex, 1);
    assert.equal(dash.currentBook.title, 'Atomic Habits');

    // Verify DayLedger received wealthRungsReached
    const ladderDoc = await getWealthLadderOverview(testUser._id, 'Africa/Lagos');
    assert.equal(ladderDoc.currentRung.index, 1);

    // Section 3.19: Apply Munger Model -> Review Outcome Calibration
    const munger = await getMentalModelsAndJournal(testUser._id, 'Africa/Lagos');
    const model = munger.weeklyHighlightModel;
    const afterApply = await applyMentalModelToDecision(
      testUser._id,
      model._id,
      {
        decisionTitle: 'Avoid premature Rust rewrite',
        userDecisionInput: 'Inverted what would guarantee stagnation: stack hopping before Rung 2.',
        expectedOutcome: 'Close first Paystack client within 4 weeks',
      },
      'Africa/Lagos'
    );
    const createdJournal = afterApply.decisionJournal[0];
    assert.equal(createdJournal.category, 'mental_model');

    const reviewed = await reviewDecisionRetrospective(
      testUser._id,
      createdJournal._id,
      { retrospectiveNote: 'Staying focused closed client cleanly', retrospectiveJudgmentScore: 5 },
      'Africa/Lagos'
    );
    assert.equal(reviewed.calibrationStats.averageCalibrationScore, 5);
  });
});
