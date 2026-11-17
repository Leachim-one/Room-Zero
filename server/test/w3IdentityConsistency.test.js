import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXERCISE_REGISTRY,
  getAllExercises,
  getExercise,
  resolveExerciseKey,
} from '../../client/src/config/exerciseRegistry.js';
import { getCleanSpokenExerciseName } from '../../client/src/config/workoutVoiceConfig.js';
import {
  buildScheduledCues,
  buildWorkoutTimeline,
} from '../../client/src/utils/workoutTimeline.js';

test('W3-01: Identity consistency across all SSOT exercises (spokenName === title === key)', () => {
  const all = getAllExercises();
  assert.ok(all.length >= 25, `Expected full catalogue (>=25 exercises), got ${all.length}`);

  for (const ex of all) {
    // 1. Canonical resolution
    const resolvedByKey = resolveExerciseKey(ex.key);
    const resolvedByName = resolveExerciseKey(ex.name);
    assert.equal(resolvedByKey, ex.key, `Key mismatch for ${ex.key}`);
    assert.equal(resolvedByName, ex.key, `Name resolution mismatch for ${ex.name}`);

    const meta = getExercise(ex.key);
    assert.ok(meta, `Missing getExercise entry for ${ex.key}`);
    assert.equal(meta.name, ex.name);

    // 2. Spoken name cleanliness (no symbols, no snake_case, no emojis, no tempo)
    const cleanSpoken = getCleanSpokenExerciseName(ex.key);
    assert.ok(cleanSpoken.length >= 3, `Empty spoken name for ${ex.key}`);
    assert.doesNotMatch(
      cleanSpoken,
      /[_/*#`~|·•→=+\[\]()]/,
      `Dirty token in spokenName for ${ex.key}: "${cleanSpoken}"`
    );

    // 3. Timeline identity binding matches UI title, spokenName, and [data-exercise-id] key
    const tl = buildWorkoutTimeline(
      {
        exercises: [
          {
            exerciseKey: ex.key,
            name: ex.name,
            isIsometric: Boolean(ex.durationEstimate?.isIsometric),
            sets: [{ targetReps: 6, targetHoldSec: 15, restSec: 30 }],
          },
        ],
      },
      { firstSetupSec: 10, transitionCountdownSec: 5 },
      1_700_000_000_000
    );

    const setupSeg = tl.segments.find((s) => s.type === 'SETUP_COUNTDOWN');
    const activeSeg = tl.segments.find((s) => s.type === 'SET_ACTIVE');
    assert.ok(setupSeg && activeSeg, `Missing timeline segments for ${ex.key}`);
    assert.equal(activeSeg.exerciseKey, ex.key);
    assert.equal(activeSeg.exerciseTitle, ex.name);
    assert.equal(activeSeg.spokenName, cleanSpoken);

    const cues = buildScheduledCues(tl, { firstSetupSec: 10, transitionCountdownSec: 5 });
    assert.equal(
      cues[0].text,
      `Guided workout started. First exercise: ${cleanSpoken}.`,
      `Golden start line must match cleanSpoken for ${ex.key}`
    );
  }
});
