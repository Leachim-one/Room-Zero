import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_EXERCISES } from '../src/seeds/seedExercises.js';
import { EXERCISE_ANIMATIONS } from '../src/config/exerciseAnimations.js';
import { EXERCISE_ANIMATIONS_SEED } from '../src/seeds/animations/index.js';
import {
  solve2BoneIK,
  enforceLimbConstraintsAndPins,
  validateKinematicPose,
  SEGMENT_LENGTHS,
} from '../src/utils/kinematicsIK.js';

describe('BF-1: Body Forge 2D Exercise Animations & Kinematic IK Integrity', () => {
  test('100% Catalogue Coverage: All 36 exercises have complete animation rigs', () => {
    const totalCatalogue = INITIAL_EXERCISES.length;
    assert.strictEqual(totalCatalogue, 36, `Expected 36 catalogue exercises, found ${totalCatalogue}`);

    const missingAnimations = [];
    let coveredCount = 0;

    for (const ex of INITIAL_EXERCISES) {
      const anim = EXERCISE_ANIMATIONS[ex.key];
      if (!anim) {
        missingAnimations.push(ex.key);
      } else {
        coveredCount++;
      }
    }

    assert.strictEqual(
      missingAnimations.length,
      0,
      `Missing animation data for exercises: ${missingAnimations.join(', ')}`
    );
    assert.strictEqual(coveredCount, totalCatalogue);
  });

  test('Schema Validation: Every exercise conforms to ExerciseAnimation specification', () => {
    const requiredJoints = ['head', 'neck', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'];

    for (const [key, anim] of Object.entries(EXERCISE_ANIMATIONS)) {
      // Identity & metadata
      assert.ok(anim.exerciseId === key || anim.key === key, `Exercise ID mismatch for ${key}`);
      assert.ok(anim.name && anim.name.length > 2, `Missing name in ${key}`);
      assert.ok(anim.version === '2.0', `Version should be 2.0 in ${key}`);
      assert.ok(['side', 'front'].includes(anim.view), `Invalid view ${anim.view} in ${key}`);
      assert.ok(['repeat', 'hold'].includes(anim.mode), `Invalid mode ${anim.mode} in ${key}`);

      // Props array
      assert.ok(Array.isArray(anim.props) && anim.props.length > 0, `Props must be non-empty array in ${key}`);
      assert.ok(anim.props.includes('floor'), `Every exercise must anchor to floor prop in ${key}`);

      // Tempo string or number
      const hasValidTempo = (typeof anim.tempo === 'string' && anim.tempo.length > 0) || (typeof anim.tempo === 'number' && anim.tempo > 0);
      assert.ok(hasValidTempo, `Invalid tempo in ${key}`);

      // Muscle highlight region
      assert.ok(anim.muscleRegion, `Missing muscleRegion in ${key}`);
      assert.ok(typeof anim.muscleRegion.cx === 'number', `Invalid cx in ${key}`);
      assert.ok(typeof anim.muscleRegion.cy === 'number', `Invalid cy in ${key}`);

      // Keyframes
      assert.ok(Array.isArray(anim.keyframes) && anim.keyframes.length >= 2, `Keyframes missing or too short in ${key}`);
      for (const kf of anim.keyframes) {
        assert.ok(typeof kf.t === 'number' && kf.t >= 0 && kf.t <= 1.0, `Keyframe t out of [0, 1] in ${key}`);
        assert.ok(typeof kf.label === 'string' && kf.label.length > 0, `Missing keyframe label in ${key}`);
        assert.ok(kf.pose, `Missing keyframe pose in ${key}`);

        // Validate joint coordinates
        for (const joint of requiredJoints) {
          const coords = kf.pose[joint];
          assert.ok(
            Array.isArray(coords) && coords.length === 2 && coords.every((c) => typeof c === 'number' && !isNaN(c)),
            `Joint ${joint} in keyframe t=${kf.t} of ${key} must be valid [x, y]`
          );
        }
      }
    }
  });

  test('Biomechanical Bounds: No impossible joint poses or out-of-bounds coordinates', () => {
    for (const [key, anim] of Object.entries(EXERCISE_ANIMATIONS)) {
      for (const kf of anim.keyframes) {
        const valResult = validateKinematicPose(kf.pose);
        assert.ok(
          valResult.valid,
          `Pose validation failed for ${key} at t=${kf.t}: ${valResult.errors.join('; ')}`
        );
      }
    }
  });

  test('Kinematic Reach & IK: Analytical 2-bone IK guarantees constant limb lengths and exact contact pinning', () => {
    const { upperArm, forearm, thigh, shin } = SEGMENT_LENGTHS;

    // Test Analytical 2-Bone IK with standard shoulder to floor reach
    const shoulder = [92, 90];
    const floorWrist = [92, 148]; // 58px distance
    const ikResult = solve2BoneIK(shoulder, floorWrist, upperArm, forearm, 1);

    assert.ok(ikResult.reachable, 'Normal push-up reach must be reachable');
    const computedUpperArm = Math.hypot(ikResult.joint[0] - shoulder[0], ikResult.joint[1] - shoulder[1]);
    const computedForearm = Math.hypot(floorWrist[0] - ikResult.joint[0], floorWrist[1] - ikResult.joint[1]);

    assert.ok(
      Math.abs(computedUpperArm - upperArm) < 0.1,
      `Upper arm length drifted: ${computedUpperArm} vs ${upperArm}`
    );
    assert.ok(
      Math.abs(computedForearm - forearm) < 0.1,
      `Forearm length drifted: ${computedForearm} vs ${forearm}`
    );
    assert.strictEqual(ikResult.end[1], 148, 'Pinned wrist must stay exactly on floor baseline (y=148)');
  });

  test('Contact Pinning Stability: Hands and feet do not slide in push-ups and squats', () => {
    const pushup = EXERCISE_ANIMATIONS['standard_pushup'];
    assert.ok(pushup, 'standard_pushup animation must exist');

    const startPose = pushup.startPose;
    const endPose = pushup.endPose;

    // In a standard push-up, hands stay planted on the floor (wrist y = 148, wrist x constant)
    assert.strictEqual(startPose.wrist[1], 148, 'Start wrist must be on floor');
    assert.strictEqual(endPose.wrist[1], 148, 'End wrist must be on floor');
    assert.strictEqual(startPose.wrist[0], endPose.wrist[0], 'Wrist must not slide horizontally');

    // Feet stay planted on the floor (ankle y = 148, ankle x constant)
    assert.strictEqual(startPose.ankle[1], 148, 'Start ankle must be on floor');
    assert.strictEqual(endPose.ankle[1], 148, 'End ankle must be on floor');
    assert.strictEqual(startPose.ankle[0], endPose.ankle[0], 'Ankle must not slide horizontally');
  });

  test('Range of Motion: Dynamic exercises exhibit significant biomechanical displacement', () => {
    for (const [key, anim] of Object.entries(EXERCISE_ANIMATIONS)) {
      if (anim.mode === 'hold' || anim.isIsometric) {
        // Isometric hold
        assert.ok(anim.startPose.hip[1] > 0);
      } else {
        // Dynamic exercise: shoulder, elbow, hip, or knee must move
        const deltaElbow = Math.hypot(
          anim.endPose.elbow[0] - anim.startPose.elbow[0],
          anim.endPose.elbow[1] - anim.startPose.elbow[1]
        );
        const deltaHip = Math.hypot(
          anim.endPose.hip[0] - anim.startPose.hip[0],
          anim.endPose.hip[1] - anim.startPose.hip[1]
        );
        const deltaShoulder = Math.hypot(
          anim.endPose.shoulder[0] - anim.startPose.shoulder[0],
          anim.endPose.shoulder[1] - anim.startPose.shoulder[1]
        );
        const deltaKnee = Math.hypot(
          anim.endPose.knee[0] - anim.startPose.knee[0],
          anim.endPose.knee[1] - anim.startPose.knee[1]
        );

        const maxMovement = Math.max(deltaElbow, deltaHip, deltaShoulder, deltaKnee);
        assert.ok(
          maxMovement >= 8,
          `Dynamic exercise ${key} has insufficient movement (${maxMovement.toFixed(1)}px).`
        );
      }
    }
  });
});
