import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  EXERCISE_REGISTRY,
  resolveExerciseKey,
  getExercise,
  getSpokenName,
  hasExercise,
  getAllExercises,
} from '../src/config/exerciseRegistry.js';

describe('ExerciseRegistry SSOT Contract', () => {
  test('contains exactly 69 exercises', () => {
    const list = getAllExercises();
    assert.strictEqual(list.length, 69);
  });

  test('guarantees valid structure, display name, spoken name, and media paths for all exercises', () => {
    for (const [key, ex] of Object.entries(EXERCISE_REGISTRY)) {
      assert.strictEqual(ex.key, key);
      assert.ok(ex.name, `Missing name for ${key}`);
      assert.ok(ex.spokenName, `Missing spokenName for ${key}`);
      assert.ok(!ex.spokenName.includes('-'), `Hyphen found in spokenName for ${key}: ${ex.spokenName}`);
      assert.strictEqual(ex.media.video, `/media/exercises/${key}/loop.mp4`);
      assert.strictEqual(ex.media.poster, `/media/exercises/${key}/poster.webp`);
    }
  });

  test('resolves exercise key from various object formats without ad-hoc guesswork', () => {
    // 1. Direct key
    assert.strictEqual(resolveExerciseKey('pike_pushup'), 'pike_pushup');

    // 2. Object with exerciseKey (Database WorkoutSession format)
    assert.strictEqual(resolveExerciseKey({ exerciseKey: 'pike_pushup', name: 'Floor Pike Push-Up' }), 'pike_pushup');

    // 3. Object with key (Client state format)
    assert.strictEqual(resolveExerciseKey({ key: 'bench_seated_knee_tuck' }), 'bench_seated_knee_tuck');

    // 4. Object with exerciseId (Legacy format)
    assert.strictEqual(resolveExerciseKey({ exerciseId: 'diamond_pushup' }), 'diamond_pushup');

    // 5. By display name
    assert.strictEqual(resolveExerciseKey('Floor Pike Push-Up'), 'pike_pushup');
    assert.strictEqual(resolveExerciseKey('Pike Push-Up'), 'pike_pushup');
  });

  test('never returns an ad-hoc fallback on missing keys (returns null)', () => {
    assert.strictEqual(getExercise('non_existent_exercise'), null);
    assert.strictEqual(getExercise(null), null);
    assert.strictEqual(getExercise(undefined), null);
  });

  test('resolves spoken names correctly for AI voice announcements', () => {
    assert.strictEqual(getSpokenName('pike_pushup'), 'Floor Pike Push Up');
    assert.strictEqual(getSpokenName({ exerciseKey: 'wall_pushup' }), 'Wall Push Up');
    assert.strictEqual(getSpokenName({ exerciseKey: 'bench_seated_knee_tuck' }), 'Seated Bench Knee Tuck');
  });
});
