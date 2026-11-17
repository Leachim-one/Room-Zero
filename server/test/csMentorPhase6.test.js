import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsMindsetSnapshot } from '../src/models/CsMindsetSnapshot.js';
import { CsEntrepreneurIdea } from '../src/models/CsEntrepreneurIdea.js';
import { CsFocusedTrackProgress } from '../src/models/CsFocusedTrackProgress.js';
import {
  FOCUSED_TRACKS_CATALOG,
  detectBurnoutRisk,
  computeMenaceScoreAndRank,
  getMindsetAndMenaceOverview,
  incubateIdeaDump,
  toggleFocusedLesson,
  getCommandDashboard,
} from '../src/services/csMindsetAndPaths.service.js';
import { saveDailyCheckIn } from '../src/services/csMentorProfile.service.js';

describe('CS-P6: Mindset Engine, Menace Mode, Focused Paths & Command Dashboard', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS P6 Tester',
      email: `tg16_p6_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsMindsetSnapshot.deleteMany({ userId: testUser._id }),
        CsEntrepreneurIdea.deleteMany({ userId: testUser._id }),
        CsFocusedTrackProgress.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P6-01: computeMenaceScoreAndRank deterministic scaling & detectBurnoutRisk guardrails', () => {
    const start = computeMenaceScoreAndRank({});
    assert.equal(start.score, 0);
    assert.equal(start.rank, 'Initiate Builder');

    const strong = computeMenaceScoreAndRank({
      streakDays: 5,
      activeDaysLast30: 10,
      totalHoursLearned: 10,
      totalHoursBuilt: 20,
      verifiedBuildsCount: 1,
      completedQuestsCount: 2,
      sellingOutreachCount: 1,
      adoptedOppsCount: 1,
      currentRungIndex: 1,
      curriculumPercent: 10,
      focusedModulesCompleted: 2,
    });
    assert.ok(strong.score >= 500 && strong.score < 850);
    assert.equal(strong.rank, 'Lagos Menace');
    const sumBreakdown = Object.values(strong.breakdown).reduce((a, b) => a + b, 0);
    assert.equal(sumBreakdown, strong.score);

    const elite = computeMenaceScoreAndRank({
      streakDays: 14,
      activeDaysLast30: 25,
      totalHoursLearned: 30,
      totalHoursBuilt: 60,
      verifiedBuildsCount: 4,
      completedQuestsCount: 8,
      sellingOutreachCount: 5,
      adoptedOppsCount: 2,
      currentRungIndex: 3,
      curriculumPercent: 40,
      focusedModulesCompleted: 5,
    });
    assert.ok(elite.score >= 850);
    assert.equal(elite.rank, 'Continental Architect');

    const healthy = detectBurnoutRisk({
      profile: { dailyCheckIns: [{ sleepHours: 7.5 }] },
      sessions: [],
      ledgers: [],
    });
    assert.equal(healthy.burnoutFlagged, false);

    const tired = detectBurnoutRisk({
      profile: {
        dailyCheckIns: [{ sleepHours: 5 }],
        weeklyReflections: [{ burnoutSignals: true }],
      },
      sessions: [
        { status: 'abandoned', abandonReason: 'tired' },
        { status: 'abandoned', abandonReason: 'tired' },
        { status: 'abandoned', abandonReason: 'tired' },
      ],
      ledgers: [],
    });
    assert.equal(tired.burnoutFlagged, true);
    assert.ok(tired.reasons.length >= 3);
    assert.match(tired.advice, /sleep/i);
  });

  test('CS-P6-02: Burnout suppresses Hype mode, Idea Incubator picks #1 zero-capital wedge, Investing disclaimer, Dashboard 3.16', async () => {
    // Normal briefing works cleanly
    const initial = await getMindsetAndMenaceOverview(testUser._id, { timezone: 'Africa/Lagos', hypeMode: true });
    assert.equal(initial.burnout.burnoutFlagged, false);
    assert.ok(initial.scoreHistory.length >= 1);

    // Log exhausted sleep (<6h) -> Burnout guardrail forces Hype OFF cleanly
    await saveDailyCheckIn(testUser._id, {
      freeToday: true,
      freeHours: 2,
      energy: 3,
      sleepHours: 4.5,
    });
    const burned = await getMindsetAndMenaceOverview(testUser._id, {
      timezone: 'Africa/Lagos',
      hypeMode: true,
      regenerate: true,
    });
    assert.equal(burned.burnout.burnoutFlagged, true);
    assert.equal(burned.dailyBriefing.hypeMode, false);

    // Idea dump ranks & selects TOP 1 candidate
    const incubated = await incubateIdeaDump(
      testUser._id,
      { rawDump: '1. Paystack SME Receipt SaaS\n2. Crypto Trading Bot Signals' },
      'Africa/Lagos'
    );
    assert.equal(incubated.ideas.length, 2);
    assert.equal(incubated.ideas.filter((i) => i.isSelectedTopPick).length, 1);

    // Investing Stocks track has strict Educational-Only / Not Financial Advice disclaimer
    assert.match(FOCUSED_TRACKS_CATALOG.investing_stocks.disclaimer, /NOT FINANCIAL ADVICE/i);
    const tog = await toggleFocusedLesson(testUser._id, 'inv_1', true);
    assert.ok(tog.completedLessonIds.includes('inv_1'));

    // Command Dashboard returns all required 3.16 fields
    const dash = await getCommandDashboard(testUser._id, 'Africa/Lagos');
    assert.ok('todaysPlan' in dash);
    assert.ok('amIFreeCheck' in dash);
    assert.ok('activeQuest' in dash);
    assert.ok('menace' in dash);
    assert.ok('wealthLadder' in dash);
    assert.ok('currentHorizon' in dash);
    assert.ok('hoursToday' in dash);
    assert.ok('standbyDueCount' in dash);
    assert.ok('currentBook' in dash);
    assert.ok('latestQuarterlyVerdict' in dash);
  });
});
