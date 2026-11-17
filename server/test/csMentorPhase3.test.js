import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsDailySchedule } from '../src/models/CsDailySchedule.js';
import { CsStudySession } from '../src/models/CsStudySession.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { PersonalLifeEntry } from '../src/models/PersonalLifeEntry.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import {
  analyzeSessionPatterns,
  buildEarnedSessionFeedback,
  detectPendingBlockNudge,
  buildPlannedBlocks,
  planDailySchedule,
  proposeReplan,
  respondToBlockNudge,
  recordSessionFromTimer,
  applyRecommendedAdaptation,
} from '../src/services/csTimeCoach.service.js';

describe('CS-P3: Time Manager, Adaptive Session Coach & Timer Verification', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    testUser = await User.create({
      name: 'CS P3 Tester',
      email: `tg16_p3_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
  });

  after(async () => {
    if (testUser?._id) {
      await Promise.all([
        CsDailySchedule.deleteMany({ userId: testUser._id }),
        CsStudySession.deleteMany({ userId: testUser._id }),
        CsDayLedger.deleteMany({ userId: testUser._id }),
        PersonalLifeEntry.deleteMany({ userId: testUser._id }),
        ProgressEvent.deleteMany({ userId: testUser._id }),
        CsMentorProfile.deleteMany({ userId: testUser._id }),
        User.deleteOne({ _id: testUser._id }),
      ]);
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('CS-P3-01: analyzeSessionPatterns detects ~40m early exit, evening slump, and sleep recovery guard', () => {
    // 20:00 UTC = 21:00 Africa/Lagos (evening)
    const eveningDate = new Date('2026-11-16T20:00:00.000Z');
    const mockSessions = [
      { type: 'learning', status: 'abandoned', durationSec: 38 * 60, abandonReason: 'stuck', startAt: eveningDate },
      { type: 'learning', status: 'abandoned', durationSec: 42 * 60, abandonReason: 'stuck', startAt: eveningDate },
      { type: 'building', status: 'completed', durationSec: 90 * 60, startAt: new Date('2026-11-16T09:00:00.000Z') },
    ];

    const res = analyzeSessionPatterns({
      sessions: mockSessions,
      profile: {
        onboarding: { dailyAvailableHours: 3, extremeCapacityHours: 6 },
        dailyCheckIns: [{ sleepHours: 5.5 }],
      },
      timezone: 'Africa/Lagos',
    });

    assert.equal(res.stats.totalSessions, 3);
    assert.equal(res.stats.abandonedSessions, 2);
    assert.equal(res.stats.avgAbandonedMin, 40);
    assert.ok(res.patterns.some((p) => p.id === 'early_dropoff_window'), 'Expected early drop-off ~40m pattern');
    assert.ok(res.patterns.some((p) => p.id === 'evening_slump'), 'Expected evening slump pattern');
    assert.ok(res.patterns.some((p) => p.id === 'stuck_on_concepts'), 'Expected stuck pattern');
    assert.ok(res.patterns.some((p) => p.id === 'sleep_recovery_guard'), 'Expected sleep recovery cap');
    assert.ok(res.recommendedCadence.learnMin < 60, 'Should adapt learnMin shorter than 60m');
    assert.ok(res.recommendedCadence.dailyHours <= 2, 'Should cap dailyHours when sleep < 6.5h');
  });

  test('CS-P3-02: buildPlannedBlocks default 1h->2h, buildEarnedSessionFeedback, and detectPendingBlockNudge', () => {
    const blocks3h = buildPlannedBlocks({
      totalHours: 3,
      learnMin: 60,
      buildMin: 120,
      startTimeHHMM: '09:00',
      nextTopic: { topicId: 't1', topicName: 'JS Closures', levelId: 'l0' },
      nextProject: { projectId: 'p1', projectName: 'Tip Calculator', milestone: 'Handle edge inputs' },
    });
    assert.equal(blocks3h.length, 2);
    assert.equal(blocks3h[0].type, 'learning');
    assert.equal(blocks3h[0].durationMin, 60);
    assert.equal(blocks3h[1].type, 'building');
    assert.equal(blocks3h[1].durationMin, 120);

    const blocks6h = buildPlannedBlocks({ totalHours: 6, learnMin: 60, buildMin: 120, startTimeHHMM: '09:00' });
    assert.equal(blocks6h.length, 4);

    assert.deepEqual(buildPlannedBlocks({ totalHours: 0 }), []);

    const feedback = buildEarnedSessionFeedback({
      session: {
        type: 'learning',
        status: 'completed',
        durationSec: 3600,
        topicName: 'JS Closures',
        projectName: 'Tip Calculator',
      },
      ledger: { hoursLearned: 1, hoursBuilt: 0 },
      quota: { topicsDoneToday: 1, dailyQuota: 2 },
    });
    assert.equal(feedback.tone, 'earned_praise');
    assert.match(feedback.message, /60m/);
    assert.match(feedback.message, /JS Closures/);

    const nudge = detectPendingBlockNudge(
      {
        isFreeToday: true,
        blocks: [{ blockId: 'b1', type: 'learning', title: 'Learn JS', startTime: '08:00', status: 'planned' }],
      },
      new Date('2026-11-17T08:30:00.000Z'), // 09:30 Lagos -> 90m past 08:00
      'Africa/Lagos'
    );
    assert.ok(nudge?.shouldNudge);
    assert.match(nudge.message, /Are you free now/i);

    // Late-night schedule crossing midnight (23:57 -> 01:02) must NOT trigger false overdue nudge at 23:58 Lagos
    const midnightNudge = detectPendingBlockNudge(
      {
        isFreeToday: true,
        blocks: [
          { blockId: 'b1', type: 'learning', title: 'Learn Late', startTime: '23:57', status: 'planned' },
          { blockId: 'b2', type: 'building', title: 'Build Post-Midnight', startTime: '01:02', status: 'planned' },
        ],
      },
      new Date('2026-11-17T22:58:00.000Z'), // 23:58 Africa/Lagos
      'Africa/Lagos'
    );
    assert.equal(midnightNudge, null);
  });

  test('CS-P3-03: Full DB workflow — privacy-safe daily plan, ask-before-replan, early exit adaptation & finished_early', async () => {
    const todayKey = '2026-11-17';

    await PersonalLifeEntry.create([
      {
        userId: testUser._id,
        date: todayKey,
        category: 'power_connectivity',
        title: 'Afternoon transformer maintenance',
        impactOnStudy: 'lighter_load',
        isPrivate: false,
      },
      {
        userId: testUser._id,
        date: todayKey,
        category: 'relationship',
        title: 'Private sensitive note',
        impactOnStudy: 'none',
        isPrivate: true,
      },
    ]);

    const schedule = await planDailySchedule(
      testUser._id,
      { date: todayKey, isFreeToday: true, plannedHours: 4.5, energyRating: 7 },
      'Africa/Lagos'
    );

    // Lighter load caps plannedHours softly at <= 3 and NEVER exposes private entry title
    assert.ok(schedule.plannedHours <= 3);
    assert.ok(!schedule.coachNote.includes('Private sensitive note'));
    assert.ok(!schedule.lifeConstraintsApplied.join(' ').includes('Private sensitive note'));
    assert.ok(schedule.blocks.length >= 1);

    // Propose re-plan requires explicit confirmation ("Ask before assuming")
    const proposed = await proposeReplan(testUser._id, { date: todayKey, lighterMode: true }, 'Africa/Lagos');
    assert.equal(proposed.replanProposal.hasProposal, true);

    const confirmed = await respondToBlockNudge(
      testUser._id,
      { date: todayKey, action: 'confirm_replan' },
      'Africa/Lagos'
    );
    assert.equal(confirmed.replanProposal.hasProposal, false);

    // Log 2 ~40m early exits with 'stuck' -> triggers adaptive shorter sprint recommendation
    await recordSessionFromTimer(
      testUser._id,
      {
        localDate: todayKey,
        type: 'learning',
        durationSec: 39 * 60,
        status: 'abandoned',
        abandonReason: 'stuck',
        topicName: 'Promises & Async/Await',
      },
      'Africa/Lagos'
    );

    const secondExit = await recordSessionFromTimer(
      testUser._id,
      {
        localDate: todayKey,
        type: 'learning',
        durationSec: 41 * 60,
        status: 'abandoned',
        abandonReason: 'stuck',
        topicName: 'Express Error Middleware',
      },
      'Africa/Lagos'
    );
    assert.ok(secondExit.patterns.some((p) => p.id === 'early_dropoff_window'));
    assert.ok(secondExit.recommendedCadence.learnMin < 60);

    // 'finished_early' saves cleanly as 'completed', NOT 'abandoned'
    const finishedEarly = await recordSessionFromTimer(
      testUser._id,
      {
        localDate: todayKey,
        blockId: confirmed.blocks[0]?.blockId || null,
        type: 'building',
        durationSec: 45 * 60,
        status: 'abandoned',
        abandonReason: 'finished_early',
        projectName: 'Receipt Webhook Demo',
      },
      'Africa/Lagos'
    );
    assert.equal(finishedEarly.session.status, 'completed');
    assert.equal(finishedEarly.feedback.tone, 'earned_praise');

    const adapted = await applyRecommendedAdaptation(testUser._id, { date: todayKey }, 'Africa/Lagos');
    assert.ok(adapted.appliedCadence.learnMin < 60);
  });
});
