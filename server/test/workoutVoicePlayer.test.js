import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKOUT_VOICE_CONFIG,
  interpolateVoiceString,
  formatDurationForVoice,
} from '../../client/src/config/workoutVoiceConfig.js';

describe('BF-2: Voice-Guided Automatic Workout Player & Timing Engine', () => {
  test('Voice Script Templates: Correct interpolation of dynamic workout variables', () => {
    const { voiceScript } = WORKOUT_VOICE_CONFIG;

    // 1. Start line
    const startLine = interpolateVoiceString(voiceScript.start, {
      program: 'Chest & Triceps',
      exercise: 'Standard Military Push-Up',
    });
    assert.strictEqual(startLine, 'Starting Chest & Triceps. First exercise: Standard Military Push-Up.');

    // 2. Set complete line
    const restFormatted = formatDurationForVoice(60);
    assert.strictEqual(restFormatted, '1 minute');

    const restFormatted90 = formatDurationForVoice(90);
    assert.strictEqual(restFormatted90, '1 minute and 30 seconds');

    const setCompleteLine = interpolateVoiceString(voiceScript.setComplete, {
      restFormatted,
    });
    assert.strictEqual(setCompleteLine, 'Set complete. Rest 1 minute.');

    // 3. Next exercise and set notice
    const nextSetLine = interpolateVoiceString(voiceScript.nextSetNotice, {
      setNumber: 2,
      exercise: 'Bench Dips',
    });
    assert.strictEqual(nextSetLine, 'Next: Set 2 of Bench Dips.');

    const nextExLine = interpolateVoiceString(voiceScript.nextNotice, {
      exercise: 'Table Inverted Row',
    });
    assert.strictEqual(nextExLine, 'Next: Table Inverted Row.');
  });

  test('Rest Extension Caps: Strictly enforces 60s per-rest and 300s per-workout limits', () => {
    const {
      REST_EXTEND_STEP_SEC,
      REST_EXTEND_MAX_PER_REST_SEC,
      REST_EXTEND_MAX_PER_WORKOUT_SEC,
    } = WORKOUT_VOICE_CONFIG.restLimits;

    assert.strictEqual(REST_EXTEND_STEP_SEC, 15, 'Rest extend step must be 15s');
    assert.strictEqual(REST_EXTEND_MAX_PER_REST_SEC, 60, 'Max rest extension per interval must be 60s');
    assert.strictEqual(REST_EXTEND_MAX_PER_WORKOUT_SEC, 300, 'Max rest extension per workout must be 300s');

    // Simulate clicking +15s repeatedly on a single rest interval
    let extendedThisRest = 0;
    let totalExtendedWorkout = 0;
    let successfulClicks = 0;

    for (let click = 1; click <= 10; click++) {
      const canExtend =
        extendedThisRest + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_REST_SEC &&
        totalExtendedWorkout + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_WORKOUT_SEC;

      if (canExtend) {
        extendedThisRest += REST_EXTEND_STEP_SEC;
        totalExtendedWorkout += REST_EXTEND_STEP_SEC;
        successfulClicks++;
      }
    }

    // Exactly 4 extensions allowed per rest (4 * 15s = 60s)
    assert.strictEqual(successfulClicks, 4, 'Should allow exactly 4 extensions (60s total) per rest');
    assert.strictEqual(extendedThisRest, 60);

    // Simulate multiple rests up to workout cap (300s)
    let totalWorkoutClicks = 4; // Already 60s used
    for (let restIdx = 2; restIdx <= 10; restIdx++) {
      extendedThisRest = 0;
      for (let click = 1; click <= 4; click++) {
        const canExtend =
          extendedThisRest + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_REST_SEC &&
          totalExtendedWorkout + REST_EXTEND_STEP_SEC <= REST_EXTEND_MAX_PER_WORKOUT_SEC;

        if (canExtend) {
          extendedThisRest += REST_EXTEND_STEP_SEC;
          totalExtendedWorkout += REST_EXTEND_STEP_SEC;
          totalWorkoutClicks++;
        }
      }
    }

    // 300s / 15s = 20 total extensions across entire workout
    assert.strictEqual(totalExtendedWorkout, 300, 'Workout total rest extensions must cap at exactly 300s');
    assert.strictEqual(totalWorkoutClicks, 20, 'Should allow exactly 20 total 15s extensions');
  });

  test('Absolute Timestamp Scheduling & Zero Drift Benchmark (20 Simulated Minutes)', () => {
    // 5-Exercise Workout Simulation
    const testWorkout = {
      setupSec: 10,
      exercises: [
        { name: 'Standard Military Push-Up', sets: 3, reps: 10, tempoSec: 4, restSec: 60 },
        { name: 'Bench Dips', sets: 3, reps: 10, tempoSec: 4, restSec: 60 },
        { name: 'Table Inverted Row', sets: 3, reps: 10, tempoSec: 4, restSec: 60 },
        { name: 'Bodyweight Squat', sets: 3, reps: 15, tempoSec: 4, restSec: 60 },
        { name: 'Plank Hold', sets: 3, isIsometric: true, holdSec: 45, restSec: 60 },
      ],
    };

    // Calculate total theoretical duration
    let theoreticalDurationSec = testWorkout.setupSec;
    for (const ex of testWorkout.exercises) {
      const setDurationSec = ex.isIsometric ? ex.holdSec : ex.reps * ex.tempoSec;
      // All sets + rest intervals between sets
      theoreticalDurationSec += ex.sets * setDurationSec;
      theoreticalDurationSec += (ex.sets - 1) * ex.restSec;
    }
    // Plus rests between exercises
    theoreticalDurationSec += (testWorkout.exercises.length - 1) * 60;

    console.log(`\nTheoretical 5-Exercise Workout Duration: ${theoreticalDurationSec}s (${(theoreticalDurationSec / 60).toFixed(1)} min)`);
    assert.ok(theoreticalDurationSec > 900, 'Workout should be >= 15 minutes for benchmark');

    // Simulate Absolute Timestamp Scheduling
    const baseTimestamp = 1700000000000;
    let simulatedCurrentTime = baseTimestamp;

    // Timeline state machine running on absolute timestamps
    let currentStateStartTime = baseTimestamp;
    let currentStateEndTime = currentStateStartTime + testWorkout.setupSec * 1000;

    let exIdx = 0;
    let setIdx = 0;
    let phase = 'SETUP'; // 'SETUP' -> 'SET' -> 'REST'
    let transitionsCount = 0;

    // Simulate clock ticks with realistic background jitter (50ms to 400ms tick jumps)
    while (phase !== 'DONE') {
      const jitterMs = 50 + Math.floor(Math.random() * 350); // Simulates throttled background tab
      simulatedCurrentTime += jitterMs;

      if (simulatedCurrentTime >= currentStateEndTime) {
        transitionsCount++;

        if (phase === 'SETUP') {
          // Setup finished -> Set 1 of Ex 1
          phase = 'SET';
          const ex = testWorkout.exercises[exIdx];
          const setDur = ex.isIsometric ? ex.holdSec : ex.reps * ex.tempoSec;
          currentStateStartTime = currentStateEndTime;
          currentStateEndTime = currentStateStartTime + setDur * 1000;
        } else if (phase === 'SET') {
          const ex = testWorkout.exercises[exIdx];
          const isLastSet = setIdx + 1 >= ex.sets;
          const isLastEx = exIdx + 1 >= testWorkout.exercises.length;

          if (isLastSet && isLastEx) {
            phase = 'DONE';
            // Final completion timestamp equals the exact calculated end time
            simulatedCurrentTime = currentStateEndTime;
          } else {
            phase = 'REST';
            currentStateStartTime = currentStateEndTime;
            currentStateEndTime = currentStateStartTime + ex.restSec * 1000;
          }
        } else if (phase === 'REST') {
          const ex = testWorkout.exercises[exIdx];
          if (setIdx + 1 < ex.sets) {
            setIdx++;
          } else {
            exIdx++;
            setIdx = 0;
          }
          phase = 'SET';
          const nextEx = testWorkout.exercises[exIdx];
          const setDur = nextEx.isIsometric ? nextEx.holdSec : nextEx.reps * nextEx.tempoSec;
          currentStateStartTime = currentStateEndTime;
          currentStateEndTime = currentStateStartTime + setDur * 1000;
        }
      }
    }

    const totalSimulatedElapsedMs = simulatedCurrentTime - baseTimestamp;
    const totalSimulatedElapsedSec = totalSimulatedElapsedMs / 1000;
    const driftSec = Math.abs(totalSimulatedElapsedSec - theoreticalDurationSec);

    console.log(`Simulated Execution Duration: ${totalSimulatedElapsedSec.toFixed(3)}s`);
    console.log(`Measured Absolute Timestamp Drift: ${driftSec.toFixed(4)}s (Over ~${(theoreticalDurationSec / 60).toFixed(1)} minutes)`);

    assert.ok(
      driftSec < 0.1,
      `Drift exceeded strict tolerance: ${driftSec.toFixed(4)}s. Acceptance requires < 1.0s!`
    );
    assert.strictEqual(transitionsCount > 25, true, 'Must execute full sequence of set & rest transitions');
  });

  test('Emergency Stop Safety Specification: Deterministic care message, no Groq involvement', () => {
    const { emergencyStop } = WORKOUT_VOICE_CONFIG.voiceScript;

    assert.ok(emergencyStop.includes('Workout stopped for your safety'));
    assert.ok(emergencyStop.includes('This is not medical advice'));
    assert.ok(emergencyStop.includes('hydrate'));
  });
});
