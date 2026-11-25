import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { Exercise } from '../src/models/Exercise.js';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';
import { EXERCISE_ANIMATIONS } from '../src/config/exerciseAnimations.js';
import { swapExerciseVariation } from '../src/services/bodyweight.service.js';

describe('T3: More Exercises for Shoulders, Glutes, and Biceps — Bank Integrity', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await connectDB();
    }
  });

  test('Tier Distribution: At least 2 exercises in every tier (beginner, intermediate, advanced, elite) for Shoulders, Glutes, and Biceps', () => {
    const targetMuscles = ['shoulders', 'glutes', 'biceps'];
    const tiers = ['beginner', 'intermediate', 'advanced', 'elite'];

    for (const muscle of targetMuscles) {
      const exercisesForMuscle = INITIAL_EXERCISES.filter(
        (ex) => ex.primaryMuscle === muscle
      );

      // Verify at least 10 exercises per target group
      assert.ok(
        exercisesForMuscle.length >= 10,
        `Expected at least 10 exercises for ${muscle}, got ${exercisesForMuscle.length}`
      );

      for (const tier of tiers) {
        const countInTier = exercisesForMuscle.filter((ex) => ex.tier === tier).length;
        assert.ok(
          countInTier >= 2,
          `Expected >= 2 exercises in ${tier} tier for ${muscle}, got ${countInTier}`
        );
      }
    }
  });

  test('Progression Chains: Bidirectional validity and no broken links (A.progressionOf <-> B.regressionOf)', () => {
    const exMap = new Map();
    for (const ex of INITIAL_EXERCISES) {
      exMap.set(ex.key, ex);
    }

    const targetMuscles = ['shoulders', 'glutes', 'biceps'];
    const exercisesToTest = INITIAL_EXERCISES.filter((ex) =>
      targetMuscles.includes(ex.primaryMuscle)
    );

    for (const ex of exercisesToTest) {
      // 1. If progressionOf is set, target must exist
      if (ex.progressionOf) {
        const harder = exMap.get(ex.progressionOf);
        assert.ok(
          harder,
          `Exercise ${ex.key} references non-existent progressionOf '${ex.progressionOf}'`
        );
        // Bidirectional link check
        assert.equal(
          harder.regressionOf,
          ex.key,
          `Broken bidirectional link: ${ex.key}.progressionOf is '${ex.progressionOf}', but ${harder.key}.regressionOf is '${harder.regressionOf}'`
        );
      }

      // 2. If regressionOf is set, target must exist
      if (ex.regressionOf) {
        const easier = exMap.get(ex.regressionOf);
        assert.ok(
          easier,
          `Exercise ${ex.key} references non-existent regressionOf '${ex.regressionOf}'`
        );
        // Bidirectional link check
        assert.equal(
          easier.progressionOf,
          ex.key,
          `Broken bidirectional link: ${ex.key}.regressionOf is '${ex.regressionOf}', but ${easier.key}.progressionOf is '${easier.progressionOf}'`
        );
      }
    }
  });

  test('Acyclic Progression Traversal: Traversal along progressionOf terminates without cycles', () => {
    const exMap = new Map();
    for (const ex of INITIAL_EXERCISES) {
      exMap.set(ex.key, ex);
    }

    const roots = INITIAL_EXERCISES.filter(
      (ex) =>
        ['shoulders', 'glutes', 'biceps'].includes(ex.primaryMuscle) &&
        !ex.regressionOf
    );

    assert.ok(roots.length >= 3, 'Must have at least 3 root movements (one per group)');

    for (const root of roots) {
      const visited = new Set();
      let current = root;

      while (current) {
        assert.ok(
          !visited.has(current.key),
          `Cycle detected in progression chain containing ${current.key}`
        );
        visited.add(current.key);
        current = current.progressionOf ? exMap.get(current.progressionOf) : null;
      }
    }
  });

  test('Animation Rig Integrity: All target exercises have complete keyframes and joint angles', () => {
    const targetMuscles = ['shoulders', 'glutes', 'biceps'];
    const exercisesToTest = INITIAL_EXERCISES.filter((ex) =>
      targetMuscles.includes(ex.primaryMuscle)
    );

    const requiredJoints = [
      'head',
      'neck',
      'shoulder',
      'elbow',
      'wrist',
      'hip',
      'knee',
      'ankle',
    ];
    const requiredAngles = ['head', 'torso', 'upperArm', 'forearm', 'thigh', 'calf'];

    for (const ex of exercisesToTest) {
      const anim = EXERCISE_ANIMATIONS[ex.key];
      assert.ok(anim, `Missing animation entry for exercise '${ex.key}'`);

      assert.ok(anim.keyframes && anim.keyframes.length >= 3, `Keyframes missing or < 3 for ${ex.key}`);

      for (const kf of anim.keyframes) {
        assert.ok(kf.pose, `Keyframe missing pose in ${ex.key}`);
        for (const joint of requiredJoints) {
          assert.ok(
            Array.isArray(kf.pose[joint]) && kf.pose[joint].length === 2,
            `Joint '${joint}' coordinates missing or invalid in ${ex.key} at t=${kf.t}`
          );
        }

        if (kf.jointAngles) {
          for (const angle of requiredAngles) {
            assert.equal(
              typeof kf.jointAngles[angle],
              'number',
              `Joint angle '${angle}' missing in ${ex.key} at t=${kf.t}`
            );
          }
        }
      }
    }
  });

  test('Equipment Classification: Improvised equipment movements flagged optional or improvised', () => {
    const tableRow = INITIAL_EXERCISES.find((ex) => ex.key === 'table_underhand_curl');
    const backpackCurl = INITIAL_EXERCISES.find((ex) => ex.key === 'backpack_biceps_curl');
    const hipThrust = INITIAL_EXERCISES.find((ex) => ex.key === 'elevated_hip_thrust');
    const chinup = INITIAL_EXERCISES.find((ex) => ex.key === 'chin_up_strict');

    assert.ok(tableRow);
    assert.equal(tableRow.equipment, 'improvised');
    assert.ok(tableRow.equipmentDetails.length > 5);

    assert.ok(backpackCurl);
    assert.equal(backpackCurl.equipment, 'improvised');

    assert.ok(hipThrust);
    assert.equal(hipThrust.equipment, 'improvised');

    assert.ok(chinup);
    assert.equal(chinup.equipment, 'optional');
  });

  test('Service Swapper Integration: swapExerciseVariation steps up and down cleanly using progressionOf and regressionOf', async () => {
    // Step up from scapular_wall_slides -> pike_pushup
    const nextHarder = await swapExerciseVariation({
      exerciseKey: 'scapular_wall_slides',
      direction: 'harder',
    });
    assert.equal(nextHarder.key, 'pike_pushup');

    // Step down from pike_pushup -> scapular_wall_slides
    const nextEasier = await swapExerciseVariation({
      exerciseKey: 'pike_pushup',
      direction: 'easier',
    });
    assert.equal(nextEasier.key, 'scapular_wall_slides');

    // Step up from single_leg_glute_bridge -> elevated_hip_thrust
    const nextGlute = await swapExerciseVariation({
      exerciseKey: 'single_leg_glute_bridge',
      direction: 'harder',
    });
    assert.equal(nextGlute.key, 'elevated_hip_thrust');

    // Step up from seated_towel_hammer_curl -> doorframe_row_curl
    const nextBicep = await swapExerciseVariation({
      exerciseKey: 'seated_towel_hammer_curl',
      direction: 'harder',
    });
    assert.equal(nextBicep.key, 'doorframe_row_curl');
  });
});
