import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import {
  MOVEMENT_LADDERS,
  PATTERN_ORDER,
  PROGRESSION_GATES,
  getRung,
  validateMovementDAG,
  arePrerequisitesMet,
} from '../src/config/movementLadders.js';
import { ProgressionEngine } from '../src/services/progressionEngine.service.js';
import {
  getUserProgressionSnapshot,
  calibrateUserPlacement,
} from '../src/services/progressionLedger.service.js';
import { recordWorkoutSession } from '../src/services/bodyweight.service.js';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';
import { Exercise } from '../src/models/Exercise.js';
import { User } from '../src/models/User.js';
import { ProgressionState } from '../src/models/ProgressionState.js';
import { ProgressionEvent } from '../src/models/ProgressionEvent.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';

const ROOT_DIR = path.resolve(process.cwd(), process.cwd().endsWith('server') ? '..' : '.');

describe('Phase R4 - Unified DAG Progression Engine & Safety Invariants', () => {
  test('DAG covers all 69 catalogue exercises, is strictly acyclic, and reaches every elite skill from Level 1', () => {
    const qaPath = path.resolve(ROOT_DIR, 'ANIMATION_QA.json');
    const qa = JSON.parse(fs.readFileSync(qaPath, 'utf8'));
    const all69Keys = Object.keys(qa.animations);

    const validation = validateMovementDAG(all69Keys);
    assert.equal(validation.acyclic, true, `Cycle detected: ${validation.cycleNodes.join(', ')}`);
    assert.equal(validation.totalDagNodes, 69);
    assert.deepEqual(validation.missingPrereqRefs, []);
    assert.deepEqual(validation.orphanedCatalogueKeys, []);
    assert.equal(validation.eliteReachable, true, `Unreachable elite targets: ${validation.unreachableEliteTargets.join(', ')}`);

    for (const eliteKey of [
      'one_arm_pushup',
      'wall_handstand_pushup',
      'freestanding_handstand_hold',
      'pistol_squat_progression',
      'dragon_flag_negatives',
      'chin_up_strict',
      'single_leg_rdl',
    ]) {
      assert.ok(all69Keys.includes(eliteKey));
    }
  });

  test('strictly rejects unverified_as_prescribed sessions from XP, exposure credit, or promotion', () => {
    const startMs = Date.UTC(2026, 0, 5, 9, 0, 0);
    const baseline = ProgressionEngine.createFreshBaseline(new Date(startMs));
    let state = baseline.horizontal_push;
    state.prescriptionReps = 15; // at mastery threshold

    // Even 10 unverified sessions spanning 5 weeks must never promote or grant exposure
    for (let i = 0; i < 10; i += 1) {
      const res = ProgressionEngine.evaluatePatternSession({
        patternState: state,
        allPatternStates: baseline,
        masteredExerciseKeys: [],
        exerciseResult: {
          exerciseKey: 'wall_pushup',
          name: 'Wall Push-Up',
          verificationStatus: 'unverified_as_prescribed',
          exerciseEffort: 6,
          sets: [
            { setNumber: 1, targetReps: 15, actualReps: 15, completed: true },
            { setNumber: 2, targetReps: 15, actualReps: 15, completed: true },
            { setNumber: 3, targetReps: 15, actualReps: 15, completed: true },
          ],
        },
        now: new Date(startMs + (i + 1) * 4 * 86400000),
      });

      assert.equal(res.event.eventType, 'UNVERIFIED_HELD');
      assert.equal(res.earnedXp, 0);
      assert.equal(res.nextState.currentLevel, 1);
      assert.equal(res.nextState.verifiedExposuresOnRung, 0);
      state = res.nextState;
    }
  });

  test('enforces minimum >= 4 verified exposures AND >= 2 weeks before promotion, plus cross-pattern DAG lock', () => {
    const startMs = Date.UTC(2026, 0, 5, 9, 0, 0);
    const baseline = ProgressionEngine.createFreshBaseline(new Date(startMs));
    let hpState = { ...baseline.horizontal_push, prescriptionReps: 15 };

    // 3 verified mastery sessions in Week 1 -> holds on Lv 1 (neither >= 4 exposures nor >= 2 weeks met)
    for (let i = 0; i < 3; i += 1) {
      const res = ProgressionEngine.evaluatePatternSession({
        patternState: hpState,
        allPatternStates: baseline,
        masteredExerciseKeys: [],
        exerciseResult: {
          exerciseKey: 'wall_pushup',
          verificationStatus: 'verified',
          exerciseEffort: 7,
          sets: Array.from({ length: 3 }, () => ({ actualReps: 15, completed: true, rpe: 7 })),
        },
        now: new Date(startMs + (i + 1) * 2 * 86400000),
      });
      assert.equal(res.nextState.currentLevel, 1);
      hpState = res.nextState;
    }

    // 4th session still within Day 10 (< 14 days / 2 weeks) -> still held!
    const day10 = ProgressionEngine.evaluatePatternSession({
      patternState: hpState,
      allPatternStates: baseline,
      masteredExerciseKeys: [],
      exerciseResult: {
        exerciseKey: 'wall_pushup',
        verificationStatus: 'verified',
        exerciseEffort: 7,
        sets: Array.from({ length: 3 }, () => ({ actualReps: 15, completed: true, rpe: 7 })),
      },
      now: new Date(startMs + 10 * 86400000),
    });
    assert.equal(day10.nextState.currentLevel, 1, 'Time gate < 2 weeks must block premature promotion');
    hpState = day10.nextState;

    // Session after >= 14 days & >= 4 exposures -> promotes cleanly to Lv 2 (incline_pushup)
    const day15 = ProgressionEngine.evaluatePatternSession({
      patternState: hpState,
      allPatternStates: baseline,
      masteredExerciseKeys: [],
      exerciseResult: {
        exerciseKey: 'wall_pushup',
        verificationStatus: 'verified',
        exerciseEffort: 7,
        sets: Array.from({ length: 3 }, () => ({ actualReps: 15, completed: true, rpe: 7 })),
      },
      now: new Date(startMs + 15 * 86400000),
    });
    assert.equal(day15.event.eventType, 'PROMOTED');
    assert.equal(day15.nextState.currentLevel, 2);
    assert.equal(day15.nextState.exerciseKey, 'incline_pushup');

    // Verify cross-pattern gate blocks Lv 7 -> Lv 8 (One-Arm Push-Up) if Core < Lv 5
    const gatedState = {
      ...baseline,
      horizontal_push: {
        ...baseline.horizontal_push,
        currentLevel: 7,
        exerciseKey: 'pseudo_planche_pushup',
        prescriptionReps: 10,
        verifiedExposuresOnRung: 5,
        enteredAt: new Date(startMs),
      },
      anterior_core: { ...baseline.anterior_core, currentLevel: 2 },
    };

    const blockedRes = ProgressionEngine.evaluatePatternSession({
      patternState: gatedState.horizontal_push,
      allPatternStates: gatedState,
      masteredExerciseKeys: ['pseudo_planche_pushup'],
      exerciseResult: {
        exerciseKey: 'pseudo_planche_pushup',
        verificationStatus: 'verified',
        exerciseEffort: 8,
        sets: Array.from({ length: 3 }, () => ({ actualReps: 10, completed: true, rpe: 8 })),
      },
      now: new Date(startMs + 21 * 86400000),
    });
    assert.equal(blockedRes.event.eventType, 'PREREQUISITE_BLOCKED');
    assert.equal(blockedRes.nextState.currentLevel, 7);

    // Once anterior_core reaches Level 5, One-Arm Push-Up unlocks!
    gatedState.anterior_core.currentLevel = 5;
    const unlockedRes = ProgressionEngine.evaluatePatternSession({
      patternState: gatedState.horizontal_push,
      allPatternStates: gatedState,
      masteredExerciseKeys: ['pseudo_planche_pushup', 'hollow_body_hold'],
      exerciseResult: {
        exerciseKey: 'pseudo_planche_pushup',
        verificationStatus: 'verified',
        exerciseEffort: 8,
        sets: Array.from({ length: 3 }, () => ({ actualReps: 10, completed: true, rpe: 8 })),
      },
      now: new Date(startMs + 24 * 86400000),
    });
    assert.equal(unlockedRes.event.eventType, 'PROMOTED');
    assert.equal(unlockedRes.nextState.exerciseKey, 'one_arm_pushup');
  });

  test('honest placement calibration: fresh user starts at Level 1 (0 XP), Combine places sub-elite conservatively', () => {
    const fresh = ProgressionEngine.calibrateInitialPlacement({ verifiedSessions: [], combineResults: null });
    assert.equal(fresh.overallLevel, 1);
    assert.equal(fresh.totalXp, 0);
    assert.equal(fresh.rating, 860);
    assert.equal(fresh.method, 'fresh_default');

    const combine = ProgressionEngine.calibrateInitialPlacement({
      combineResults: { pushupsMax: 30, pullupsMax: 10, squatsMax: 40, plankSec: 95 },
    });
    assert.equal(combine.method, 'manual_combine');
    assert.ok(combine.patterns.horizontal_push.currentLevel <= 4, 'Must not place straight into Advanced/Elite skills');
    assert.equal(arePrerequisitesMet(combine.patterns, combine.masteredExerciseKeys, 'one_arm_pushup').met, false);
  });

  test('52-week simulations across 6 archetypes honor zero skipped prereqs, <= 10% weekly jump, and 0 unverified promotions', () => {
    const consistent = ProgressionEngine.runLongitudinalSimulation('consistent', 52);
    const intermittent = ProgressionEngine.runLongitudinalSimulation('intermittent', 52);
    const plateau = ProgressionEngine.runLongitudinalSimulation('plateau', 52);
    const injury = ProgressionEngine.runLongitudinalSimulation('injury_interruption', 52);
    const advanced = ProgressionEngine.runLongitudinalSimulation('advanced_starter', 52);
    const unverified = ProgressionEngine.runLongitudinalSimulation('unverified_only', 52);

    for (const sim of [consistent, intermittent, plateau, injury, advanced, unverified]) {
      assert.equal(sim.skippedPrerequisitesCount, 0, `${sim.archetype} skipped prerequisites`);
      assert.equal(sim.unverifiedPromotionsCount, 0, `${sim.archetype} had unverified promotions`);
      assert.ok(
        sim.maxWeeklyVolumeJumpPct <= PROGRESSION_GATES.MAX_WEEKLY_VOLUME_GROWTH_PCT,
        `${sim.archetype} exceeded 10% weekly jump: ${sim.maxWeeklyVolumeJumpPct}%`
      );
    }

    assert.ok(consistent.eliteSkillsUnlocked.length >= 4, 'Consistent 52-week trainee must reach multiple elite skills');
    assert.ok(advanced.eliteSkillsUnlocked.length >= 5, 'Advanced starter over 52 weeks must unlock elite skills');
    assert.ok(consistent.deloadsTriggered >= 7, '4-week deloads must trigger periodically over 52 weeks');
    assert.equal(unverified.totalPromotions, 0, 'Unverified sessions alone must result in 0 promotions');
    assert.equal(unverified.finalOverallLevel, 1, 'Unverified trainee stays at Level 1');
  });
});

describe('Phase R4 - MongoDB Persistence, API Ledger & Danger Zone Reset', () => {
  let testUserId;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const count = await Exercise.countDocuments();
    if (count === 0) {
      await Exercise.insertMany(INITIAL_EXERCISES);
    }
    const user = await User.create({
      name: 'R4 Progression Tester',
      email: `r4_dag_${Date.now()}@example.com`,
      password: 'TestPassword123!',
    });
    testUserId = user._id;
  });

  after(async () => {
    if (testUserId) {
      await MODULE_REGISTRY.bodyweight.reset(testUserId);
      await User.deleteOne({ _id: testUserId });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('fresh account initializes honestly at Level 1 / 0 XP and rejects unverified follow-along promotion', async () => {
    const snap = await getUserProgressionSnapshot(testUserId);
    assert.equal(snap.ratingData.overallLevel, 1);
    assert.equal(snap.ratingData.totalXp, 0);
    assert.equal(snap.ratingData.rating, 860);
    assert.equal(snap.patterns.length, 7);

    // Submit unverified hands-free session
    const unverifiedSubmit = await recordWorkoutSession({
      userId: testUserId,
      muscleGroup: 'chest',
      durationMin: 20,
      overallRPE: 6,
      rpeMode: 'quick',
      exercises: [
        {
          exerciseKey: 'wall_pushup',
          name: 'Wall Push-Up',
          muscleGroup: 'chest',
          verificationStatus: 'unverified_as_prescribed',
          sets: [
            { setNumber: 1, targetReps: 15, actualReps: 15, completed: true },
            { setNumber: 2, targetReps: 15, actualReps: 15, completed: true },
            { setNumber: 3, targetReps: 15, actualReps: 15, completed: true },
          ],
        },
      ],
    });

    assert.equal(unverifiedSubmit.progression.sessionXp, 0);
    assert.equal(unverifiedSubmit.progression.unverifiedHeldCount, 1);

    const afterUnverified = await getUserProgressionSnapshot(testUserId);
    assert.equal(afterUnverified.ratingData.totalXp, 0);
    assert.equal(afterUnverified.patterns.find((p) => p.patternId === 'horizontal_push').verifiedExposuresOnRung, 0);
    assert.equal(afterUnverified.recentEvents[0].eventType, 'UNVERIFIED_HELD');
  });

  test('verified session increments exposure/XP cleanly, calibration updates placement, and Danger Zone Reset wipes progression state', async () => {
    const verifiedSubmit = await recordWorkoutSession({
      userId: testUserId,
      muscleGroup: 'chest',
      durationMin: 25,
      overallRPE: 7,
      rpeMode: 'detailed',
      exercises: [
        {
          exerciseKey: 'wall_pushup',
          name: 'Wall Push-Up',
          muscleGroup: 'chest',
          verificationStatus: 'verified',
          exerciseEffort: 7,
          sets: [
            { setNumber: 1, targetReps: 8, actualReps: 10, rpe: 7, completed: true },
            { setNumber: 2, targetReps: 8, actualReps: 10, rpe: 7, completed: true },
            { setNumber: 3, targetReps: 8, actualReps: 10, rpe: 7, completed: true },
          ],
        },
      ],
    });

    assert.ok(verifiedSubmit.progression.sessionXp > 0);

    const afterVerified = await getUserProgressionSnapshot(testUserId);
    const hp = afterVerified.patterns.find((p) => p.patternId === 'horizontal_push');
    assert.equal(hp.verifiedExposuresOnRung, 1);

    // Calibrate placement
    const calibrated = await calibrateUserPlacement(testUserId, {
      mode: 'combine',
      pushupsMax: 20,
      pullupsMax: 5,
      squatsMax: 25,
      plankSec: 65,
    });
    assert.equal(calibrated.calibration.method, 'manual_combine');
    assert.ok(calibrated.patterns.find((p) => p.patternId === 'horizontal_push').currentLevel >= 3);

    // Danger Zone Reset must wipe ProgressionState and ProgressionEvent completely
    await MODULE_REGISTRY.bodyweight.reset(testUserId);
    const countStates = await ProgressionState.countDocuments({ userId: testUserId });
    const countEvents = await ProgressionEvent.countDocuments({ userId: testUserId });
    assert.equal(countStates, 0);
    assert.equal(countEvents, 0);

    // Next snapshot rebuilds fresh Level 1 baseline
    const afterReset = await getUserProgressionSnapshot(testUserId);
    assert.equal(afterReset.ratingData.overallLevel, 1);
    assert.equal(afterReset.ratingData.totalXp, 0);
  });
});
