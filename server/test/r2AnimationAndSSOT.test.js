import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  EXERCISE_REGISTRY,
  resolveExerciseKey,
  getExercise,
  getSpokenName,
} from '../../client/src/config/exerciseRegistry.js';
import {
  MOVEMENT_SPECS_2D,
  R2_GOLDEN_IDS,
  getMovementSpec2D,
} from '../../client/src/animation2d/specs/index.js';
import {
  validateMovementSpec,
  validateExercisePairDiscrimination,
} from '../../client/src/animation2d/validators.js';
import { buildPropsList } from '../../client/src/animation2d/props.js';

describe('Phase R2: Identity SSOT & 2D Biomechanical Rig Validators', () => {
  test('SSOT resolveExerciseKey rejects fuzzy substring overlaps and resolves exact IDs/names only', () => {
    assert.equal(resolveExerciseKey('pike_pushup'), 'pike_pushup');
    assert.equal(resolveExerciseKey('diamond_pushup'), 'diamond_pushup');
    assert.equal(resolveExerciseKey('Pike Push-Up'), 'pike_pushup');
    assert.equal(resolveExerciseKey({ exerciseKey: 'bulgarian_split_squat', name: 'Pike Push-Up' }), 'bulgarian_split_squat');

    // Legacy C1 root cause check: partial substring overlap must never match another exercise
    assert.equal(resolveExerciseKey('pushup'), null);
    assert.equal(resolveExerciseKey('pike'), null);
    assert.equal(resolveExerciseKey('diamond'), null);
    assert.equal(resolveExerciseKey('mountain'), null);
    assert.equal(resolveExerciseKey('nonexistent_ex_123'), null);
  });

  test('EXERCISE_REGISTRY contains zero legacy /media/exercises URLs and getMovementSpec2D returns null on unauthored specs', () => {
    const keys = Object.keys(EXERCISE_REGISTRY);
    assert.equal(keys.length, 69);

    for (const k of keys) {
      const rec = EXERCISE_REGISTRY[k];
      assert.equal(rec.media, undefined, `Legacy 3D media block leaked on ${k}`);
      assert.ok(getExercise(k), `getExercise failed for ${k}`);
      assert.ok(getSpokenName(k), `getSpokenName missing for ${k}`);
    }

    assert.equal(getMovementSpec2D('unknown_exercise_id'), null);
    assert.equal(getMovementSpec2D(null), null);
    for (const id of R2_GOLDEN_IDS) {
      assert.ok(getMovementSpec2D(id), `Golden R2 spec missing for ${id}`);
    }
  });

  test('Canonical props engine renders upright non-inverted bench, chair, wall, and floor_mat geometries', () => {
    const props = buildPropsList([
      { type: 'floor_mat', x: 50, width: 200 },
      { type: 'bench', x: 60, width: 70, height: 54 },
      { type: 'chair', x: 60, width: 48, seatHeight: 54 },
      { type: 'wall', x: 280 },
    ]);

    const mat = props.find((p) => p.type === 'floor_mat');
    assert.ok(mat.rect.y <= 225);

    const bench = props.find((p) => p.type === 'bench');
    assert.ok(bench.pad.y < bench.legs[0].y, 'Bench pad must sit above legs (not inverted)');
    assert.ok(bench.solids.length >= 1);

    const chair = props.find((p) => p.type === 'chair');
    assert.ok(chair.backrest.y < chair.seat.y, 'Chair backrest must rise above seat');
    assert.ok(chair.seat.y < chair.legs[0].y, 'Chair seat must sit above legs');

    const wall = props.find((p) => p.type === 'wall');
    assert.ok(wall.rect.height > 100);
    assert.ok(wall.solids.length >= 1);
  });

  test('All 7 Golden R2 specs pass deterministic kinematic, ROM, ground/prop collision, foot orientation & loop validators', () => {
    assert.deepEqual([...R2_GOLDEN_IDS], [
      'mountain_climbers',
      'hollow_body_hold',
      'lsit_floor',
      'lying_leg_raise',
      'bulgarian_split_squat',
      'pike_pushup',
      'diamond_pushup',
    ]);

    for (const id of R2_GOLDEN_IDS) {
      const spec = getMovementSpec2D(id);
      const res = validateMovementSpec(spec, 25);
      assert.equal(res.valid, true, `${id} failed validation: ${res.issues.join(' | ')}`);
      assert.ok(res.summary.maxBoneDrift <= 1.0, `${id} bone drift too high: ${res.summary.maxBoneDrift}`);
      assert.ok(res.summary.maxSolidPenetration <= 2.5, `${id} prop clip too high: ${res.summary.maxSolidPenetration}`);
      assert.ok(res.summary.loopError <= 2.0, `${id} loop jump too large: ${res.summary.loopError}`);
    }
  });

  test('Pairwise discrimination separates pike_pushup (<=100 deg hip) vs diamond_pushup (>=165 deg plank)', () => {
    const res = validateExercisePairDiscrimination(
      MOVEMENT_SPECS_2D.pike_pushup,
      MOVEMENT_SPECS_2D.diamond_pushup
    );
    assert.equal(res.valid, true, res.issues.join(' | '));
    assert.ok(res.maxPikeHipDeg <= 100);
    assert.ok(res.minDiamondHipDeg >= 165);
  });
});
