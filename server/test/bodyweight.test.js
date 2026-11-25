import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import {
  WEEKLY_SPLIT_TEMPLATE,
  evaluateWorkoutAdaptation,
  getWeeklySchedule,
  generateWorkoutSession,
  swapExerciseVariation,
  recordWorkoutSession,
  getBodyweightAnalytics,
} from '../src/services/bodyweight.service.js';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';
import { Exercise } from '../src/models/Exercise.js';
import { WorkoutSession } from '../src/models/WorkoutSession.js';
import { BodyweightState } from '../src/models/BodyweightState.js';
import { PersonalRecord } from '../src/models/PersonalRecord.js';
import { DayLog } from '../src/models/DayLog.js';
import { User } from '../src/models/User.js';
import { MODULE_REGISTRY, resetUserAccountScope } from '../src/config/modules.js';

describe('Body Forge - Weekly Internship Split & Schedule Integrity', () => {
  test('weekly split defines all 7 days of the week with exact Sunday rest protocol', () => {
    assert.equal(WEEKLY_SPLIT_TEMPLATE.length, 7);

    const sunday = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Sunday');
    assert.ok(sunday);
    assert.equal(sunday.focus, 'rest');
    assert.match(sunday.sessionType, /Mandatory Active Rest/i);
  });

  test('condenses Monday, Wednesday, and Friday for internship duties (30-35 min)', () => {
    const mon = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Monday');
    const wed = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Wednesday');
    const fri = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Friday');

    assert.equal(mon.isInternshipDay, true);
    assert.ok(mon.targetDurationMin <= 35, 'Monday must be 30-35 min');

    assert.equal(wed.isInternshipDay, true);
    assert.ok(wed.targetDurationMin <= 35, 'Wednesday must be 30-35 min');

    assert.equal(fri.isInternshipDay, true);
    assert.ok(fri.targetDurationMin <= 35, 'Friday must be 30-35 min');
  });

  test('allocates deeper 40-45 min sessions on Tuesday and Thursday', () => {
    const tue = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Tuesday');
    const thu = WEEKLY_SPLIT_TEMPLATE.find((d) => d.dayName === 'Thursday');

    assert.equal(tue.isInternshipDay, false);
    assert.ok(tue.targetDurationMin >= 40, 'Tuesday should be longer session');

    assert.equal(thu.isInternshipDay, false);
    assert.ok(thu.targetDurationMin >= 40, 'Thursday should be longer session');
  });
});

describe('Body Forge - Pure Adaptive Overload Engine & Edge Cases', () => {
  test('increments volume scale by 5% when all targets hit at RPE <= 8', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 1,
      currentVolumeScale: 1.0,
      consecutiveHits: 0,
      overallRPE: 7,
      allTargetsHit: true,
      sessionsCompleted: 1,
    });

    assert.equal(adaptation.newVolumeScale, 1.05);
    assert.equal(adaptation.consecutiveHits, 1);
    assert.equal(adaptation.newLevel, 1);
    assert.match(adaptation.recommendation, /Progressive overload increased/i);
  });

  test('promotes to next tier when 3 consecutive clean sessions achieved', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 1,
      currentVolumeScale: 1.15,
      consecutiveHits: 2,
      overallRPE: 7.5,
      allTargetsHit: true,
      sessionsCompleted: 3,
    });

    assert.equal(adaptation.newLevel, 2, 'Should promote tier from 1 to 2');
    assert.equal(adaptation.newVolumeScale, 1.0, 'Volume scale resets to baseline on new tier');
    assert.equal(adaptation.consecutiveHits, 0);
    assert.match(adaptation.recommendation, /Ascended to Tier 2/i);
  });

  test('Tier 4 (Elite) cap: does not promote beyond Tier 4 and caps consecutive hits at 3', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 4,
      currentVolumeScale: 1.2,
      consecutiveHits: 3,
      overallRPE: 7,
      allTargetsHit: true,
      sessionsCompleted: 10,
    });

    assert.equal(adaptation.newLevel, 4, 'Tier must not exceed 4');
    assert.equal(adaptation.consecutiveHits, 3, 'Consecutive hits must be capped at 3');
    assert.equal(adaptation.newVolumeScale, 1.25);
  });

  test('eases volume down by 5% and resets consecutive hits on failure or high RPE (9-10)', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 2,
      currentVolumeScale: 1.1,
      consecutiveHits: 2,
      overallRPE: 9.5,
      allTargetsHit: false,
      sessionsCompleted: 4,
    });

    assert.ok(adaptation.newVolumeScale < 1.1, 'Volume scale should ease down');
    assert.equal(adaptation.consecutiveHits, 0);
  });

  test('recommends deload week every 16 sessions (4th week milestone) with 15% volume ease', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 2,
      currentVolumeScale: 1.2,
      consecutiveHits: 1,
      overallRPE: 7,
      allTargetsHit: true,
      sessionsCompleted: 15, // 16th session completes
    });

    assert.equal(adaptation.deloadRecommended, true);
    assert.ok(adaptation.newVolumeScale < 1.2, 'Deload should reduce volume scale');
    assert.match(adaptation.recommendation, /Deload milestone reached/i);
  });

  test('recommends deload on extreme exertion (RPE >= 9.5) with 15% volume ease', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: 3,
      currentVolumeScale: 1.4,
      consecutiveHits: 1,
      overallRPE: 10,
      allTargetsHit: true,
      sessionsCompleted: 5,
    });

    assert.equal(adaptation.deloadRecommended, true);
    assert.equal(adaptation.newVolumeScale, 1.19); // 1.4 * 0.85 = 1.19
    assert.equal(adaptation.consecutiveHits, 0);
  });

  test('enforces volume scale floor and ceiling boundaries (0.75 min, 1.8 max)', () => {
    // Upper boundary
    let scale = 1.0;
    for (let i = 0; i < 30; i++) {
      const res = evaluateWorkoutAdaptation({
        currentLevel: 4,
        currentVolumeScale: scale,
        consecutiveHits: 0,
        overallRPE: 7,
        allTargetsHit: true,
        sessionsCompleted: 1,
      });
      scale = res.newVolumeScale;
    }
    assert.ok(scale <= 1.8, `Scale should not exceed 1.8 cap, got ${scale}`);

    // Lower boundary
    scale = 1.0;
    for (let i = 0; i < 30; i++) {
      const res = evaluateWorkoutAdaptation({
        currentLevel: 1,
        currentVolumeScale: scale,
        consecutiveHits: 0,
        overallRPE: 9,
        allTargetsHit: false,
        sessionsCompleted: 1,
      });
      scale = res.newVolumeScale;
    }
    assert.ok(scale >= 0.75, `Scale should not drop below 0.75 floor, got ${scale}`);
  });

  test('defensively handles undefined, null, or string parameters without crashing', () => {
    const adaptation = evaluateWorkoutAdaptation({
      currentLevel: '2',
      currentVolumeScale: '1.1',
      consecutiveHits: '1',
      overallRPE: '7',
      allTargetsHit: true,
      sessionsCompleted: '5',
    });

    assert.equal(typeof adaptation.newLevel, 'number');
    assert.equal(typeof adaptation.newVolumeScale, 'number');
    assert.equal(typeof adaptation.consecutiveHits, 'number');
    assert.equal(adaptation.newVolumeScale, 1.15);
  });
});

describe('Body Forge - Calisthenic Exercise Bank Integrity', () => {
  test('contains zero-equipment progression chains covering all required muscle groups', () => {
    const requiredMuscles = [
      'chest',
      'abs',
      'back',
      'shoulders',
      'triceps',
      'biceps',
      'legs',
      'glutes',
      'conditioning',
    ];

    for (const m of requiredMuscles) {
      const hasExercise = INITIAL_EXERCISES.some((ex) => ex.muscleGroups.includes(m));
      assert.ok(hasExercise, `Missing exercise for muscle group: ${m}`);
    }
  });

  test('pushup progression chain contains full 8 steps from wall pushups to one-arm pushup', () => {
    const pushupChain = INITIAL_EXERCISES.filter((ex) => ex.progressionChain === 'pushup_chain');
    assert.ok(pushupChain.length >= 8, 'Expected at least 8 progression steps in pushup chain');

    const wall = pushupChain.find((ex) => ex.key === 'wall_pushup');
    const standard = pushupChain.find((ex) => ex.key === 'standard_pushup');
    const oneArm = pushupChain.find((ex) => ex.key === 'one_arm_pushup');

    assert.ok(wall);
    assert.ok(standard);
    assert.ok(oneArm);
    assert.ok(wall.progressionOrder < standard.progressionOrder);
    assert.ok(standard.progressionOrder < oneArm.progressionOrder);
  });

  test('flags improvised table and towel pulling movements as optional equipment', () => {
    const tableRow = INITIAL_EXERCISES.find((ex) => ex.key === 'table_inverted_row');
    const towelRow = INITIAL_EXERCISES.find((ex) => ex.key === 'towel_door_row');

    assert.ok(tableRow);
    assert.ok(towelRow);
    assert.equal(tableRow.equipment, 'optional');
    assert.equal(towelRow.equipment, 'optional');
  });

  test('pure calisthenics have equipment strictly set to none', () => {
    const standardPushup = INITIAL_EXERCISES.find((ex) => ex.key === 'standard_pushup');
    const squat = INITIAL_EXERCISES.find((ex) => ex.key === 'bodyweight_squat');
    const plank = INITIAL_EXERCISES.find((ex) => ex.key === 'plank_hold');

    assert.equal(standardPushup.equipment, 'none');
    assert.equal(squat.equipment, 'none');
    assert.equal(plank.equipment, 'none');
  });
});

describe('Body Forge - Database & Service Endpoint Integration Tests', () => {
  let testUserId;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // Ensure exercises are seeded in database
    const count = await Exercise.countDocuments();
    if (count === 0) {
      await Exercise.insertMany(INITIAL_EXERCISES);
    }

    // Create unique test user
    const user = await User.create({
      name: 'BodyForge API Tester',
      email: `bf_integration_${Date.now()}@example.com`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    testUserId = user._id;
  });

  after(async () => {
    if (testUserId) {
      await resetUserAccountScope({ userId: testUserId, scope: 'everything' });
      await User.findByIdAndDelete(testUserId);
    }
    await mongoose.disconnect();
  });

  test('1. getWeeklySchedule returns complete 7-day schedule matrix and today info', async () => {
    const result = await getWeeklySchedule({ userId: testUserId, userTimezone: 'Africa/Lagos' });

    assert.ok(result.todayStr);
    assert.ok(typeof result.dayOfWeek === 'number');
    assert.ok(result.todaySchedule);
    assert.equal(result.schedule.length, 7);
    assert.equal(result.todaySessionCompleted, false);
  });

  test('2. generateWorkoutSession generates session with scaled targets and actualReps initialized to 0', async () => {
    const session = await generateWorkoutSession({
      userId: testUserId,
      muscleGroup: 'chest',
    });

    assert.equal(session.muscleGroup, 'chest');
    assert.equal(session.level, 1);
    assert.ok(session.exercises.length >= 2, 'Should generate at least 2 structured exercises');

    // Verify sets are clean (actualReps = 0, completed = false)
    for (const ex of session.exercises) {
      assert.ok(ex.sets.length >= 2);
      for (const s of ex.sets) {
        assert.equal(s.actualReps, 0, 'actualReps must start at 0 until completed');
        assert.equal(s.completed, false, 'completed must start as false');
      }
    }
  });

  test('3. swapExerciseVariation steps up (harder) and down (easier) along chain and respects boundaries', async () => {
    // Wall pushup (step 1) -> cannot go easier
    const easierFromStep1 = await swapExerciseVariation({
      exerciseKey: 'wall_pushup',
      direction: 'easier',
    });
    assert.equal(easierFromStep1.key, 'wall_pushup', 'Should remain wall_pushup when at step 1');

    // Wall pushup -> harder -> step 2 (incline_pushup)
    const harder = await swapExerciseVariation({
      exerciseKey: 'wall_pushup',
      direction: 'harder',
    });
    assert.equal(harder.key, 'incline_pushup');

    // Incline pushup -> easier -> step 1 (wall_pushup)
    const backDown = await swapExerciseVariation({
      exerciseKey: 'incline_pushup',
      direction: 'easier',
    });
    assert.equal(backDown.key, 'wall_pushup');
  });

  test('4. recordWorkoutSession logs session, auto-completes DayLog checklist, and awards PRs only for completed sets', async () => {
    const session = await generateWorkoutSession({
      userId: testUserId,
      muscleGroup: 'chest',
    });

    // Mark set 1 completed with 20 reps, set 2 uncompleted
    const targetEx = session.exercises[0];
    targetEx.sets[0].completed = true;
    targetEx.sets[0].actualReps = 20;

    const result = await recordWorkoutSession({
      userId: testUserId,
      muscleGroup: 'chest',
      programName: session.programName,
      durationMin: 30,
      exercises: session.exercises,
      overallRPE: 7,
      notes: 'Clean lockout',
      userTimezone: 'Africa/Lagos',
    });

    assert.ok(result.session);
    assert.ok(result.adaptation);
    assert.ok(result.message);

    // Verify DayLog habit checklist auto-completion
    const todayLog = await DayLog.findOne({ userId: testUserId, date: result.session.date });
    assert.ok(todayLog);
    assert.equal(todayLog.checklist.bodyweight, true, 'Checklist bodyweight habit must be auto-completed');

    // Verify PR was created for targetEx
    const pr = await PersonalRecord.findOne({
      userId: testUserId,
      exerciseKey: targetEx.exerciseKey,
      metricType: 'reps',
    });
    assert.ok(pr);
    assert.equal(pr.value, 20);
  });

  test('5. getBodyweightAnalytics aggregates PRs, streak, and 30-day muscle volume', async () => {
    const analytics = await getBodyweightAnalytics({
      userId: testUserId,
      userTimezone: 'Africa/Lagos',
    });

    assert.ok(analytics.totalSessionsCompleted >= 1);
    assert.ok(analytics.streak >= 1);
    assert.ok(analytics.totalRepsAllTime >= 20);
    assert.ok(analytics.personalRecords.length >= 1);
    assert.ok(analytics.muscleVolume.chest);
    assert.ok(analytics.recentSessions.length >= 1);
  });

  test('6. Danger Zone Reset (scope: bodyweight) wipes workout sessions, muscle states, PRs, and resets checklist', async () => {
    const resetResult = await resetUserAccountScope({
      userId: testUserId,
      scope: 'bodyweight',
    });

    assert.equal(resetResult.scope, 'bodyweight');
    assert.ok(resetResult.deletedCounts['Workout Sessions'] >= 1);
    assert.ok(resetResult.deletedCounts['Personal Records'] >= 1);

    // Verify collections are empty for user
    const sessionsAfter = await WorkoutSession.countDocuments({ userId: testUserId });
    const statesAfter = await BodyweightState.countDocuments({ userId: testUserId });
    const prsAfter = await PersonalRecord.countDocuments({ userId: testUserId });
    const todayLogAfter = await DayLog.findOne({ userId: testUserId });

    assert.equal(sessionsAfter, 0, 'All sessions must be wiped');
    assert.equal(statesAfter, 0, 'All muscle states must be wiped');
    assert.equal(prsAfter, 0, 'All PRs must be wiped');
    if (todayLogAfter) {
      assert.equal(todayLogAfter.checklist.bodyweight, false, 'Checklist bodyweight must be reset to false');
    }
  });

  test('7. UNLOCK_ALL and Module Registry Day 1 Clearance verification', () => {
    assert.equal(MODULE_REGISTRY.bodyweight.unlockDay, 1, 'Body Forge unlocks on Day 1');
    assert.ok(MODULE_REGISTRY.bodyweight.models.length >= 3, 'Registers WorkoutSession, BodyweightState, PersonalRecord');
  });
});
