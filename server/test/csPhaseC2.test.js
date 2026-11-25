import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { setClockOverride, resetClockOverride } from '../src/services/csClock.service.js';
import { CurriculumLevel } from '../src/models/CurriculumLevel.js';
import { CsStageDefinition } from '../src/models/CsStageDefinition.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsPlanVersion } from '../src/models/CsPlanVersion.js';
import { CsActiveTimer } from '../src/models/CsActiveTimer.js';
import { CsStudySession } from '../src/models/CsStudySession.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { User } from '../src/models/User.js';
import { seedCurriculum } from '../src/seeds/seedCurriculum.js';
import { seedCsStageDefinitions } from '../src/seeds/seedCsStages.js';
import { ensureUserStagesInitialized } from '../src/services/csStageCatalog.service.js';
import { toggleProgress } from '../src/services/curriculum.service.js';
import {
  DIAGNOSTIC_QUESTIONS,
  transitionStageStatus,
  evaluateStageOverruns,
  submitOptionalDiagnostic,
  completeConversationalOnboarding,
} from '../src/services/csStageEngine.service.js';
import {
  runServerTimerAction,
  acceptOrRejectPlanVersion,
} from '../src/services/csMentorTools.service.js';

describe('CS-C2: Stages, Durations, Timers, Plan Card, Onboarding & Optional Diagnostic', () => {
  const createdUserIds = [];

  async function makeUser(tag) {
    const u = await User.create({
      name: `C2 ${tag}`,
      email: `cs_c2_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    return u;
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const lvlCount = await CurriculumLevel.countDocuments();
    if (lvlCount < 35) {
      await seedCurriculum();
    }
  });

  afterEach(() => {
    resetClockOverride();
  });

  after(async () => {
    resetClockOverride();
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid);
      await User.deleteOne({ _id: uid });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C2-01: Global CsStageDefinition seeder maps 100% of CurriculumLevels (>= 42 stages, >= 380 topics / >= 76 projects) starting at s1_js_vars', async () => {
    const dbLevels = await CurriculumLevel.find().lean();
    const expectedStages = dbLevels.length - 1 + 8;
    const expectedTopics = dbLevels.reduce((sum, l) => sum + (l.topics?.length || 0), 0);
    const expectedProjects = dbLevels.reduce((sum, l) => sum + (l.projects?.length || 0), 0);

    const res = await seedCsStageDefinitions();
    assert.ok(res.totalStages >= 42);
    assert.equal(res.totalStages, expectedStages);
    assert.ok(res.totalTopicsMapped >= 380);
    assert.equal(res.totalTopicsMapped, expectedTopics);
    assert.ok(res.totalProjectsMapped >= 76);
    assert.equal(res.totalProjectsMapped, expectedProjects);

    const firstDef = await CsStageDefinition.findOne({ order: 1 }).lean();
    assert.equal(firstDef.stageId, 's1_js_vars');
    assert.equal(firstDef.phase, 'beginner');
    assert.equal(firstDef.plannedDays, 4);
  });

  test('C2-02: Stage day counting & overrun check-in (Day 1 -> Day 4 OK -> Day 5 Overdue +1d)', async () => {
    const user = await makeUser('overrun');
    setClockOverride('2026-11-10T09:00:00Z');
    await ensureUserStagesInitialized(user._id, 'Africa/Lagos');

    // Day 4 (Nov 13) -> still within 4 plannedDays
    setClockOverride('2026-11-13T18:00:00Z');
    const day4 = await evaluateStageOverruns(user._id, 'Africa/Lagos');
    assert.equal(day4, null);

    // Day 5 (Nov 14) -> overdue +1d, flags stage without locking learner out
    setClockOverride('2026-11-14T10:00:00Z');
    const day5 = await evaluateStageOverruns(user._id, 'Africa/Lagos');
    assert.ok(day5, 'Overdue check-in returned on Day 5');
    assert.equal(day5.stageId, 's1_js_vars');
    assert.equal(day5.daysElapsed, 5);
    assert.equal(day5.plannedDays, 4);
    assert.equal(day5.daysOverdue, 1);

    const s1 = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(s1.overdueFlag, true);
    assert.equal(s1.status, 'active');
  });

  test('C2-03: Stage state machine syncs topic checkoffs -> ready_for_test, prevents skipping tests & unlocks Stage 2 on pass', async () => {
    const user = await makeUser('fsm');
    setClockOverride('2026-11-19T10:00:00Z');
    await ensureUserStagesInitialized(user._id, 'Africa/Lagos');

    // Checking off all 3 Stage 1 topics (`l0:t:0`, `l0:t:1`, `l0:t:4`) flips status to ready_for_test
    for (const tid of ['l0:t:0', 'l0:t:1', 'l0:t:4']) {
      await toggleProgress({
        userId: user._id,
        itemId: tid,
        itemType: 'topic',
        levelId: 'l0',
        completed: true,
        userTimezone: 'Africa/Lagos',
        userSignupDate: user.signupDate,
      });
    }

    let s1 = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(s1.status, 'ready_for_test');

    // Cannot skip stage test directly
    await assert.rejects(
      () => transitionStageStatus(user._id, 's1_js_vars', 'passed', { scorePct: 90 }),
      /cannot skip/i
    );

    // Move to testing -> fail with 60% -> moves to revision, keeps Stage 2 locked
    await transitionStageStatus(user._id, 's1_js_vars', 'testing');
    await transitionStageStatus(user._id, 's1_js_vars', 'revision', {
      scorePct: 60,
      missedConcepts: ['const vs let'],
    });
    let s2 = await CsStageProgress.findOne({ userId: user._id, stageId: 's2_js_ops' }).lean();
    assert.equal(s2.status, 'locked');

    // Revision -> testing -> fail below 75% rejects passed
    await transitionStageStatus(user._id, 's1_js_vars', 'testing');
    await assert.rejects(
      () => transitionStageStatus(user._id, 's1_js_vars', 'passed', { scorePct: 70 }),
      /at least 75%/i
    );

    // Pass at 85% -> Stage 1 passed & Stage 2 unlocked active
    const passRes = await transitionStageStatus(user._id, 's1_js_vars', 'passed', { scorePct: 85 });
    assert.equal(passRes.stage.status, 'passed');
    assert.equal(passRes.unlockedNextStage.stageId, 's2_js_ops');
    assert.equal(passRes.unlockedNextStage.status, 'active');

    const profile = await CsMentorProfile.findOne({ userId: user._id }).lean();
    assert.equal(profile.activeStageId, 's2_js_ops');

    // Fast-learner early test on active s2_js_ops without checking off every topic first
    const fastTest = await transitionStageStatus(user._id, 's2_js_ops', 'testing');
    assert.equal(fastTest.stage.status, 'testing');
  });

  test('C2-04: Timer alreadyRunning guard & 4h (14400s) max auto-end cap persistence', async () => {
    const user = await makeUser('timer_cap');
    setClockOverride('2026-11-19T12:00:00Z');
    await ensureUserStagesInitialized(user._id, 'Africa/Lagos');

    const firstStart = await runServerTimerAction(
      user._id,
      'start',
      { durationMin: 25, label: 'First Focus Block' },
      'Africa/Lagos'
    );
    assert.equal(firstStart.timer.label, 'First Focus Block');

    // Duplicate start without replaceExisting must NOT clobber active timer
    const secondStart = await runServerTimerAction(
      user._id,
      'start',
      { durationMin: 45, label: 'Should Not Clobber' },
      'Africa/Lagos'
    );
    assert.equal(secondStart.alreadyRunning, true);
    assert.equal(secondStart.timer.label, 'First Focus Block');

    // Advance clock +4.5 hours (+16200s) -> exceeds 4h safety cap
    setClockOverride('2026-11-19T16:30:00Z');
    const afterCap = await runServerTimerAction(user._id, 'get', {}, 'Africa/Lagos');
    assert.equal(afterCap.autoEnded, true);
    assert.equal(afterCap.timer, null);
    assert.equal(afterCap.autoEndedSummary.cappedMin, 240);

    assert.equal(await CsActiveTimer.countDocuments({ userId: user._id }), 0);

    const cappedSession = await CsStudySession.findOne({
      userId: user._id,
      abandonReason: 'max_duration_auto_checkin',
    }).lean();
    assert.ok(cappedSession, 'Capped study session recorded');
    assert.equal(cappedSession.durationSec, 14400);

    const stageDoc = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(stageDoc.hoursLogged, 4);
  });

  test('C2-05: Conversational onboarding proposes Plan v2 without mutating stage durations until Accept', async () => {
    const user = await makeUser('onboarding');
    setClockOverride('2026-11-19T10:00:00Z');
    await ensureUserStagesInitialized(user._id, 'Africa/Lagos');

    const beforeStage = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(beforeStage.plannedDays, 4);

    const onbRes = await completeConversationalOnboarding(
      user._id,
      {
        dailyAvailableHours: 1.5,
        scheduleConstraints: 'Internship weekdays',
        goals: 'Full-Stack Job',
      },
      'Africa/Lagos',
      user
    );

    assert.equal(onbRes.profile.onboardingCompleted, true);
    assert.equal(onbRes.plan.version, 2);
    assert.equal(onbRes.plan.status, 'proposed');
    assert.equal(onbRes.planCard.requiresApproval, true);
    assert.equal(onbRes.planCard.scheduleConstraints, 'Internship weekdays');

    // Stage 1 stays at 4d BEFORE user accepts Plan v2
    const stillUnchanged = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(stillUnchanged.plannedDays, 4);

    // Accepting Plan v2 supersedes v1 and applies scaled plannedDays (`ceil(6 / 1.5) = 4` -> pick s2 plannedHours=5 => ceil(5/1.5)=4)
    const acceptRes = await acceptOrRejectPlanVersion(user._id, onbRes.plan._id, { decision: 'accept' }, 'Africa/Lagos');
    assert.equal(acceptRes.plan.status, 'accepted');

    const v1 = await CsPlanVersion.findOne({ userId: user._id, version: 1 }).lean();
    assert.equal(v1.status, 'superseded');
    const updatedProfile = await CsMentorProfile.findOne({ userId: user._id }).lean();
    assert.equal(updatedProfile.onboarding.dailyAvailableHours, 1.5);
  });

  test('C2-06: Optional diagnostic sequential test-out & Reset Registry preserves global CsStageDefinition (42 docs)', async () => {
    const user = await makeUser('diagnostic');
    await ensureUserStagesInitialized(user._id, 'Africa/Lagos');

    // Answer S1 & S2 100%, miss S3, answer S4 100% -> strict sequential rule passes S1 & S2 ONLY and stops at S3!
    const answers = {};
    for (const q of DIAGNOSTIC_QUESTIONS) {
      if (q.stageId === 's3_js_cond') {
        answers[q.id] = (q.correctIndex + 1) % q.options.length;
      } else {
        answers[q.id] = q.correctIndex;
      }
    }

    const diagRes = await submitOptionalDiagnostic(user._id, answers, 'Africa/Lagos', user);
    assert.deepEqual(diagRes.testedOutStageIds, ['s1_js_vars', 's2_js_ops']);
    assert.equal(diagRes.recommendedStageId, 's3_js_cond');
    assert.equal(diagRes.plan.status, 'proposed');

    const s1 = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    const s2 = await CsStageProgress.findOne({ userId: user._id, stageId: 's2_js_ops' }).lean();
    const s3 = await CsStageProgress.findOne({ userId: user._id, stageId: 's3_js_cond' }).lean();
    const s4 = await CsStageProgress.findOne({ userId: user._id, stageId: 's4_js_loops' }).lean();

    assert.equal(s1.status, 'passed');
    assert.equal(s1.unlockedByDiagnostic, true);
    assert.equal(s2.status, 'passed');
    assert.equal(s3.status, 'active');
    assert.equal(s4.status, 'locked');

    // User reset wipes user stages/plans/profile while preserving global CsStageDefinition catalog
    const defsBeforeReset = await CsStageDefinition.countDocuments();
    await MODULE_REGISTRY.cs.reset(user._id);
    assert.equal(await CsStageProgress.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsPlanVersion.countDocuments({ userId: user._id }), 0);
    assert.ok(defsBeforeReset >= 42);
    assert.equal(await CsStageDefinition.countDocuments(), defsBeforeReset);
  });
});
