import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatDurationWords,
  formatRepsSetsWords,
  numberToWords,
  sanitizeSpeechText,
} from '../../client/src/utils/speechFormatter.js';
import {
  DEFAULT_GUIDED_SETTINGS,
  WORKOUT_VOICE_CONFIG,
  formatCompleteScript,
  formatNextAnnouncement,
  formatRestAnnouncement,
  formatStartScript,
} from '../../client/src/config/workoutVoiceConfig.js';
import {
  buildWorkoutTimeline,
  collectTimelineAudioCues,
  getActiveSegmentAtTime,
  recomputeTimelineAfterRestChange,
} from '../../client/src/utils/workoutTimeline.js';

function installSpeechSpy() {
  const prevWindow = globalThis.window;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;
  const spoken = [];
  let cancelCount = 0;
  let speaking = false;

  class MockUtterance {
    constructor(text) {
      this.text = text;
      this.rate = 1;
      this.pitch = 1;
      this.volume = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    }
  }

  const storage = new Map();
  globalThis.SpeechSynthesisUtterance = MockUtterance;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    speechSynthesis: {
      get speaking() {
        return speaking;
      },
      pending: false,
      getVoices: () => [],
      cancel: () => {
        cancelCount += 1;
        speaking = false;
      },
      speak: (utt) => {
        speaking = true;
        spoken.push(utt.text);
        speaking = false;
        utt.onend?.();
      },
    },
  };

  return {
    spoken,
    getCancelCount: () => cancelCount,
    restore: () => {
      globalThis.window = prevWindow;
      globalThis.SpeechSynthesisUtterance = prevUtterance;
    },
  };
}

test('W1-01: speechFormatter formats durations, numbers, reps, and sanitizes dirty UI text', () => {
  assert.equal(numberToWords(0), 'zero');
  assert.equal(numberToWords(12), 'twelve');
  assert.equal(numberToWords(60), 'sixty');
  assert.equal(numberToWords(90), 'ninety');

  assert.equal(formatDurationWords(45), 'forty five seconds');
  assert.equal(formatDurationWords(60), 'sixty seconds');
  assert.equal(formatDurationWords(90), 'ninety seconds');
  assert.equal(formatDurationWords(120), 'two minutes');
  assert.equal(formatDurationWords(135), 'two minutes and fifteen seconds');

  assert.equal(formatRepsSetsWords(3, 12), 'three sets of twelve');
  assert.equal(formatRepsSetsWords(3, 30, true), 'three sets of thirty seconds');

  const dirty = '**Setup** [Beginner Step 1] 💪 standard_pushup 3x12 · Rest 60s · 1.2-0.5-1.7-0 tempo · target RPE 8...';
  const cleaned = sanitizeSpeechText(dirty);
  assert.doesNotMatch(cleaned, /[*_\[\]💪·]|RPE|\b60s\b|\b3x12\b|1\.2-0\.5|Beginner Step 1|\.\.\./i);
  assert.match(cleaned, /three sets of twelve/i);
  assert.match(cleaned, /sixty seconds/i);
  assert.match(cleaned, /\beffort\b/i);

  assert.equal(sanitizeSpeechText('Chair / Edge Dips'), 'Chair or Edge Dips');
  assert.equal(sanitizeSpeechText('12. Set complete.'), '12. Set complete.');
  assert.equal(sanitizeSpeechText('5'), '5');
});

test('W1-02: Golden Script simulated 3-exercise workout emits clean whitelisted speech via speechSynthesis spy', async () => {
  const spy = installSpeechSpy();
  try {
    const mod = await import(`../../client/src/services/voiceAudioService.js?w1_spy=${Date.now()}`);
    const service = mod.default;
    service.clearSpeechLog();
    service.setVoiceEnabled(true);

    const session = {
      exercises: [
        {
          exerciseKey: 'standard_pushup',
          name: 'Standard Push-Up',
          repDurationMs: 2000, // normal tempo >= 1500ms
          defaultRestSec: 60,
          sets: [{ targetReps: 4 }, { targetReps: 4 }],
        },
        {
          exerciseKey: 'plank_hold',
          name: 'Plank Hold',
          isIsometric: true,
          defaultRestSec: 90,
          sets: [{ targetHoldSec: 30 }],
        },
        {
          exerciseKey: 'fast_jacks',
          name: 'Jumping Jacks',
          repDurationMs: 1000, // fast tempo < 1500ms -> 5, 10, 11, 12
          defaultRestSec: 60,
          sets: [{ targetReps: 12 }],
        },
      ],
    };

    const startMs = 1_700_000_000_000;
    const timeline = buildWorkoutTimeline(session, DEFAULT_GUIDED_SETTINGS, startMs);
    const spokenSet = new Set();

    let prev = startMs - 1;
    const stepMs = 200;
    for (let now = startMs; now <= timeline.completionCueMs + 500; now += stepMs) {
      const cues = collectTimelineAudioCues(timeline, prev, now, DEFAULT_GUIDED_SETTINGS, spokenSet);
      cues.forEach((c) => {
        service.speak(c.text, { priority: c.priority, state: c.state, source: c.source });
      });
      prev = now;
    }

    // Verify speechSynthesis.speak received exact clean Golden Script sequence
    const lines = spy.spoken;
    assert.ok(lines.length >= 20, `Expected >=20 Golden Script lines, got ${lines.length}`);

    // 1. Opening & first countdown -> Go. -> reps 1..4
    assert.equal(lines[0], 'Guided workout started. First exercise: Standard Military Push Up.');
    assert.deepEqual(lines.slice(1, 7), ['5', '4', '3', '2', '1', 'Go.']);
    assert.deepEqual(lines.slice(7, 11), ['1', '2', '3', '4. Set complete.']);

    // 2. First rest -> sixty seconds -> halfway -> next set -> 5..1 -> Go.
    assert.equal(lines[11], 'Rest sixty seconds.');
    assert.equal(lines[12], 'Halfway through rest.');
    assert.match(lines[13], /^Next: set two of two, Standard Military Push Up\.$/);
    assert.deepEqual(lines.slice(14, 20), ['5', '4', '3', '2', '1', 'Go.']);

    // 3. Rest before Plank Hold -> Rest sixty seconds -> Halfway through rest -> Next: Rigid Forearm Plank Hold. -> 5..1 -> Hold. -> Ten seconds. -> Five seconds. -> 3,2,1 -> Done. Set complete.
    const restToPlankIdx = lines.indexOf('Next: Rigid Forearm Plank Hold.');
    assert.ok(restToPlankIdx > 20, 'Expected transition announcement Next: Rigid Forearm Plank Hold.');
    assert.equal(lines[restToPlankIdx - 2], 'Rest sixty seconds.');
    assert.equal(lines[restToPlankIdx - 1], 'Halfway through rest.');
    assert.deepEqual(lines.slice(restToPlankIdx + 1, restToPlankIdx + 7), ['5', '4', '3', '2', '1', 'Hold.']);
    const holdIdx = restToPlankIdx + 6;
    assert.deepEqual(lines.slice(holdIdx + 1, holdIdx + 7), [
      'Ten seconds.',
      'Five seconds.',
      '3',
      '2',
      '1',
      'Done. Set complete.',
    ]);

    // 4. Rest 90s -> Rest ninety seconds. -> Halfway through rest. -> Next: Jumping Jacks. -> fast tempo <1500ms only speaks 5, 10, 11, 12. -> Workout complete.
    const jacksIdx = lines.indexOf('Next: Jumping Jacks.');
    assert.ok(jacksIdx > holdIdx, 'Expected transition to Jumping Jacks');
    assert.equal(lines[jacksIdx - 2], 'Rest ninety seconds.');
    assert.equal(lines[jacksIdx - 1], 'Halfway through rest.');
    assert.deepEqual(lines.slice(jacksIdx + 1), [
      '5',
      '4',
      '3',
      '2',
      '1',
      'Go.',
      '5',
      '10',
      '11',
      '12.',
      'Workout complete. Great work.',
    ]);

    // 5. Strict blacklist check on ALL spoken strings (zero garbage)
    for (const line of lines) {
      assert.doesNotMatch(
        line,
        /[*_#`~|·•→=+\[\]()]|\bRPE\b|pectoralis|standard_pushup|\d+s\b|\d+x\d+|\.\.\./i,
        `Unexpected uncleaned token in spoken line: "${line}"`
      );
    }

    // 6. Verify coach/cuesEnabled adds crisp sanitized form cue without losing Golden Script flow
    const coachLines = [];
    const coachSpoken = new Set();
    let coachPrev = startMs - 1;
    const coachSettings = { ...DEFAULT_GUIDED_SETTINGS, verbosity: 'coach', cuesEnabled: true };
    const coachTimeline = buildWorkoutTimeline(
      {
        exercises: [
          {
            exerciseKey: 'standard_pushup',
            name: 'Standard Push-Up',
            repDurationMs: 2500,
            sets: [{ targetReps: 6 }],
          },
        ],
      },
      coachSettings,
      startMs
    );
    for (let now = startMs; now <= coachTimeline.completionCueMs + 300; now += 200) {
      const cues = collectTimelineAudioCues(coachTimeline, coachPrev, now, coachSettings, coachSpoken);
      cues.forEach((c) => coachLines.push(c));
      coachPrev = now;
    }
    const formCue = coachLines.find((c) => c.source === 'form_cue');
    assert.ok(formCue && formCue.text.length > 5 && !/Setup:|tempo/i.test(formCue.text));
  } finally {
    spy.restore();
  }
});

test('W1-03: 20-minute drift simulation (+15s rest extend, skip rest, and 12s background sleep stale-drop)', () => {
  // Build a >20 minute workout (4 exercises x 4 sets x (30s work + 60s rest) = ~24 min)
  const session = {
    exercises: ['wall_pushup', 'incline_pushup', 'standard_pushup', 'plank_hold'].map((key) => ({
      exerciseKey: key,
      name: key,
      isIsometric: key === 'plank_hold',
      repDurationMs: 2500,
      defaultRestSec: 60,
      sets: [
        { targetReps: 12, targetHoldSec: 30, restSec: 60 },
        { targetReps: 12, targetHoldSec: 30, restSec: 60 },
        { targetReps: 12, targetHoldSec: 30, restSec: 60 },
        { targetReps: 12, targetHoldSec: 30, restSec: 60 },
      ],
    })),
  };

  const t0 = 1_700_000_000_000;
  let timeline = buildWorkoutTimeline(session, DEFAULT_GUIDED_SETTINGS, t0);
  assert.ok(timeline.totalDurationMs > 20 * 60 * 1000, 'Timeline should exceed 20 minutes');

  const spokenSet = new Set();
  const emitted = [];
  let prev = t0 - 1;
  let extendedOnce = false;
  let skippedOnce = false;
  let sleptOnce = false;

  // Step simulated clock across entire 24+ minute session in 200ms ticks
  let now = t0;
  while (now <= timeline.completionCueMs + 500) {
    const active = getActiveSegmentAtTime(timeline, now);

    // 1. Trigger +15s rest on the first REST segment at 10s elapsed
    if (!extendedOnce && active.segment?.type === 'REST' && now >= active.segment.startMs + 10_000) {
      const beforeNextStart = timeline.segments[active.segmentIndex + 1].startMs;
      const res = recomputeTimelineAfterRestChange(timeline, active.segmentIndex, {
        deltaSec: 15,
        nowMs: now,
      });
      assert.equal(res.appliedDeltaSec, 15);
      assert.equal(res.newRestSec, 75);
      timeline = res.timeline;
      assert.equal(timeline.segments[active.segmentIndex + 1].startMs - beforeNextStart, 15_000);
      extendedOnce = true;
    }

    // 2. Trigger Skip Rest on the third REST segment
    if (!skippedOnce && active.segment?.id === 'rest-0-2' && now >= active.segment.startMs + 5_000) {
      const res = recomputeTimelineAfterRestChange(timeline, active.segmentIndex, {
        skipToCountdown: true,
        nowMs: now,
      });
      assert.ok(res.appliedDeltaSec < 0, 'Skip rest should shorten timeline cleanly');
      assert.equal(res.newRestSec, 8, 'Skip rest floor should preserve 5s countdown + 3s lead-in');
      timeline = res.timeline;
      skippedOnce = true;
    }

    // 3. Simulate a 12-second browser sleep/background throttle mid-workout around minute 12
    if (!sleptOnce && now >= t0 + 12 * 60 * 1000) {
      sleptOnce = true;
      now += 12_000;
      const cuesOnWake = collectTimelineAudioCues(timeline, prev, now, DEFAULT_GUIDED_SETTINGS, spokenSet);
      // Every emitted cue on wakeup must be within the last 1800ms (zero stale backlog replay)
      for (const c of cuesOnWake) {
        assert.ok(now - c.timestampMs <= WORKOUT_VOICE_CONFIG.STALE_GAP_MS);
      }
      prev = now;
      now += 200;
      continue;
    }

    const cues = collectTimelineAudioCues(timeline, prev, now, DEFAULT_GUIDED_SETTINGS, spokenSet);
    cues.forEach((c) => {
      // Zero cumulative drift check: cue triggers strictly within <=200ms of scheduled timestampMs
      const tickDelta = now - c.timestampMs;
      assert.ok(tickDelta >= 0 && tickDelta <= 200, `Expected cue drift <=200ms, got ${tickDelta}ms`);
      emitted.push(c);
    });

    prev = now;
    now += 200;
  }

  assert.equal(extendedOnce, true);
  assert.equal(skippedOnce, true);
  assert.equal(sleptOnce, true);
  assert.ok(emitted.some((e) => e.source === 'skip_rest'), 'Expected skip_rest cue to fire');
  assert.equal(emitted[emitted.length - 1].text, 'Workout complete. Great work.');
});

test('W1-04: unlockAudio never cancels recently queued active workout speech', async () => {
  const spy = installSpeechSpy();
  try {
    const mod = await import(`../../client/src/services/voiceAudioService.js?w1_unlock=${Date.now()}`);
    const service = mod.default;
    service.audioCtx = {
      state: 'suspended',
      resume: async () => {
        await new Promise((r) => setTimeout(r, 20));
      },
    };
    service.isAudioUnlocked = false;
    service.setVoiceEnabled(true);

    // Fire unlock concurrently with speak() (the exact race condition from commit 3efd5cc)
    const unlockPromise = service.unlockAudio({ requestWakeLock: false });
    service.speak('Guided workout started. First exercise: Standard Push Up.', {
      priority: 'high',
      state: 'SETUP_COUNTDOWN',
      source: 'golden_start',
    });
    const cancelsRightAfterSpeak = spy.getCancelCount();
    await unlockPromise;

    assert.equal(
      spy.getCancelCount(),
      cancelsRightAfterSpeak,
      'unlockAudio must NOT call speechSynthesis.cancel() after a real utterance started'
    );
    assert.deepEqual(spy.spoken, ['Guided workout started. First exercise: Standard Push Up.']);
  } finally {
    spy.restore();
  }
});
