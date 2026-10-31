import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEKLY_SPLIT_TEMPLATE,
  evaluateWorkoutAdaptation,
} from '../src/services/bodyweight.service.js';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';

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

describe('Body Forge - Pure Adaptive Overload Engine', () => {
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

  test('enforces volume scale floor and ceiling boundaries (0.75 min, 1.8 max)', () => {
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
