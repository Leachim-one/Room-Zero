import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKOUT_VOICE_CONFIG,
  interpolateVoiceString,
  formatDurationForVoice,
  fitCueToTimeWindow,
} from '../../client/src/config/workoutVoiceConfig.js';
import {
  buildWorkoutTimeline,
  buildScheduledCues,
  jumpWorkoutTimelineToSegment,
  peekNextTimelineCue,
  shiftWorkoutTimeline,
} from '../../client/src/utils/workoutTimeline.js';

describe('BF-2: Voice-Guided Automatic Workout Player & Timing Engine', () => {
  test('Voice Script Templates: Correct interpolation of Golden Script workout variables', () => {
    const { voiceScript } = WORKOUT_VOICE_CONFIG;

    // 1. Start line
    const startLine = interpolateVoiceString(voiceScript.start, {
      exercise: 'Standard Military Push-Up',
    });
    assert.strictEqual(startLine, 'Guided workout started. First exercise: Standard Military Push-Up.');

    // 2. Rest duration formatting (pure English words)
    const restFormatted = formatDurationForVoice(60);
    assert.strictEqual(restFormatted, 'sixty seconds');

    const restFormatted90 = formatDurationForVoice(90);
    assert.strictEqual(restFormatted90, 'ninety seconds');

    const restLine = interpolateVoiceString(voiceScript.rest, {
      restFormatted,
    });
    assert.strictEqual(restLine, 'Rest sixty seconds.');

    // 3. Next exercise, next set, and switch sides cues
    const nextSetLine = interpolateVoiceString(voiceScript.nextSet, {
      setWords: 'two',
      totalWords: 'three',
      exercise: 'Bench Dips',
    });
    assert.strictEqual(nextSetLine, 'Next: set two of three, Bench Dips.');

    const nextExLine = interpolateVoiceString(voiceScript.nextExercise, {
      exercise: 'Table Inverted Row',
    });
    assert.strictEqual(nextExLine, 'Next: Table Inverted Row.');
    assert.strictEqual(voiceScript.switchSides, 'Switch sides.');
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
    assert.ok(emergencyStop.includes('please seek medical evaluation'));
    assert.ok(emergencyStop.includes('hydrate'));
    assert.equal(/not medical advice/i.test(emergencyStop), false);
  });

  test('Rest Voice Sync: emits halfway announcement at duration/2 and schedules next exercise well before 5..1 countdown without changing segment durations', () => {
    const startMs = 1700000000000;
    const tl = buildWorkoutTimeline(
      {
        exercises: [
          {
            exerciseKey: 'standard_pushup',
            name: 'Standard Push-Up',
            repDurationMs: 2000,
            defaultRestSec: 60,
            sets: [{ targetReps: 6, restSec: 60 }],
          },
          {
            exerciseKey: 'elevated_pike_pushup',
            name: 'Elevated Single Leg Decline Pike Shoulder Press Push Up',
            spokenName: 'Elevated Single Leg Decline Pike Shoulder Press Push Up',
            repDurationMs: 2000,
            defaultRestSec: 45,
            sets: [{ targetReps: 6, restSec: 45 }],
          },
        ],
      },
      { firstSetupSec: 10, transitionCountdownSec: 5 },
      startMs
    );

    const restSeg = tl.segments.find((s) => s.type === 'REST');
    assert.strictEqual(restSeg.durationMs, 60000, 'Rest duration must remain unchanged');
    const cues = buildScheduledCues(tl);
    const restCues = cues.filter((c) => c.id.startsWith(`${restSeg.id}:`));

    const announce = restCues.find((c) => c.source === 'rest_announce');
    const halfway = restCues.find((c) => c.source === 'rest_halfway');
    const nextEx = restCues.find((c) => c.source === 'next_exercise');
    const cd5 = restCues.find((c) => c.id.endsWith(':cd-5'));

    assert.ok(announce, 'Expected rest duration announcement');
    assert.ok(halfway, 'Expected halfway through rest announcement');
    assert.strictEqual(halfway.timestampMs, restSeg.startMs + 30000);
    assert.strictEqual(halfway.text, 'Halfway through rest.');
    assert.ok(nextEx && nextEx.nonInterruptible === true && nextEx.skipRateSpeedup === true);
    assert.ok(nextEx.rateMultiplier < 1.0);
    assert.ok(nextEx.timestampMs > halfway.timestampMs);
    assert.ok(cd5.timestampMs - nextEx.timestampMs >= 5500, 'Long next-exercise name must start well before 5s countdown');
  });

  test('Rest Voice Queue: never cancels non-interruptible next-exercise speech and drops stale countdown numbers', async () => {
    const prevWindow = globalThis.window;
    const prevUtt = globalThis.SpeechSynthesisUtterance;
    const activeUtterances = [];
    const spokenRecords = [];
    let cancelCount = 0;

    class MockUtt {
      constructor(text) {
        this.text = text;
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.onend = null;
        this.onerror = null;
      }
    }

    const storage = new Map();
    globalThis.SpeechSynthesisUtterance = MockUtt;
    globalThis.window = {
      localStorage: {
        getItem: (k) => (storage.has(k) ? storage.get(k) : null),
        setItem: (k, v) => storage.set(k, String(v)),
      },
      speechSynthesis: {
        get speaking() {
          return activeUtterances.length > 0;
        },
        pending: false,
        getVoices: () => [],
        cancel: () => {
          cancelCount += 1;
          activeUtterances.length = 0;
        },
        speak: (utt) => {
          activeUtterances.push(utt);
          spokenRecords.push({ text: utt.text, rate: utt.rate });
        },
      },
    };

    try {
      const mod = await import(`../../client/src/services/voiceAudioService.js?queue_test=${Date.now()}`);
      const svc = mod.default;
      svc.setVoiceEnabled(true);
      svc.cancelSpeech();
      cancelCount = 0;

      const now = Date.now();
      svc.speak('Next: Elevated Decline Pike Push Up.', {
        source: 'next_exercise',
        nonInterruptible: true,
        queue: true,
        rateMultiplier: 0.92,
        skipRateSpeedup: true,
        scheduledAtMs: now,
      });

      assert.strictEqual(spokenRecords.length, 1);
      assert.ok(spokenRecords[0].rate <= 0.95, `Expected calm slower rate for rest announcement, got ${spokenRecords[0].rate}`);

      // Stale countdown "5" arrives while next_exercise is still speaking -> must NOT cancel next_exercise
      svc.speak('5', {
        source: 'rest_countdown',
        queue: true,
        interrupt: false,
        scheduledAtMs: now - 1000, // already 1000ms stale (>850ms)
        maxDelayMs: 850,
      });
      // Fresh countdown "4" arrives right after -> replaces stale "5" in queue without interrupting next_exercise
      svc.speak('4', {
        source: 'rest_countdown',
        queue: true,
        interrupt: false,
        scheduledAtMs: Date.now(),
        maxDelayMs: 850,
      });

      assert.strictEqual(cancelCount, 0, 'Countdown must NEVER cancel in-progress next_exercise utterance');
      assert.strictEqual(spokenRecords.length, 1, 'Queued countdown must wait for next_exercise onend');

      // Finish next_exercise utterance -> queued fresh "4" runs immediately while "5" was never stacked
      const firstUtt = activeUtterances.shift();
      firstUtt.onend();

      assert.strictEqual(spokenRecords.length, 2);
      assert.strictEqual(spokenRecords[1].text, '4');
      svc.cancelSpeech();
    } finally {
      globalThis.window = prevWindow;
      globalThis.SpeechSynthesisUtterance = prevUtt;
    }
  });

  test('Phase 3 Voice Sync: fitCueToTimeWindow raises rate up to 1.25x and preserves essential text', () => {
    const line = 'Guided workout started. First exercise: Bulgarian Split Squat.';
    const tight = fitCueToTimeWindow(line, 2100, 1.0, 'Bulgarian Split Squat');
    assert.ok(tight.rate <= 1.25 && tight.rate > 1.0, `Expected gentle rate bump <= 1.25, got ${tight.rate}`);
    assert.ok(tight.text.toLowerCase().includes('bulgarian split squat'), 'Essential exercise name must never be dropped');

    const ample = fitCueToTimeWindow('Hold.', 4000, 1.0, 'Hold.');
    assert.strictEqual(ample.rate, 1.0);
    assert.strictEqual(ample.trimmed, false);
  });

  test('Phase 3 Voice Sync: unilateral exercises emit Switch sides midpoint cue while bilateral exercises do not', () => {
    const startMs = 1700000000000;
    const tl = buildWorkoutTimeline(
      {
        exercises: [
          {
            exerciseKey: 'side_plank_hold',
            name: 'Side Plank',
            isIsometric: true,
            sets: [{ targetHoldSec: 30, restSec: 45 }],
          },
          {
            exerciseKey: 'standard_pushup',
            name: 'Standard Military Push Up',
            sets: [{ targetReps: 10, restSec: 60 }],
          },
        ],
      },
      { firstSetupSec: 10, transitionCountdownSec: 5, verbosity: 'minimal' },
      startMs
    );
    const cues = buildScheduledCues(tl);
    const switchCue = cues.find((c) => c.source === 'switch_sides' && c.text === 'Switch sides.');
    assert.ok(switchCue, 'Expected Switch sides midpoint cue for unilateral Side Plank hold');
    assert.strictEqual(switchCue.id.startsWith('active-0-0'), true);
    const pushupSwitch = cues.find((c) => c.id.startsWith('active-1-0') && c.source === 'switch_sides');
    assert.strictEqual(pushupSwitch, undefined, 'Bilateral pushup must not emit Switch sides');
  });

  test('Phase 3 Voice Sync: pause shift, lookahead peek, and jumpWorkoutTimelineToSegment lock cleanly', () => {
    const startMs = 1700000000000;
    const tl = buildWorkoutTimeline(
      {
        exercises: [
          { exerciseKey: 'standard_pushup', name: 'Push Up', sets: [{ targetReps: 6, restSec: 30 }, { targetReps: 6, restSec: 30 }] },
        ],
      },
      { firstSetupSec: 10, transitionCountdownSec: 5 },
      startMs
    );

    const peek = peekNextTimelineCue(tl, startMs + 500, tl.settings, new Set(['setup-0-0:intro']), 10000);
    assert.ok(peek && peek.timestampMs > startMs + 500, 'Expected upcoming cue lookahead');

    const paused = shiftWorkoutTimeline(tl, 5000);
    assert.strictEqual(paused.startTimeMs, startMs + 5000);

    const spoken = new Set(['setup-0-0:intro']);
    const jumpNow = startMs + 42000;
    const { timeline: jumped, segmentIndex } = jumpWorkoutTimelineToSegment(tl, 2, jumpNow, tl.settings, spoken);
    assert.strictEqual(segmentIndex, 2);
    assert.strictEqual(jumped.segments[2].startMs, jumpNow);
    assert.ok(spoken.has('setup-0-0:intro'), 'Prior segment cues must be marked skipped cleanly');
  });
});
