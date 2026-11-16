import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WORKOUT_VOICE_CONFIG,
  buildGuidedExerciseScript,
  resolveGuidedAudioState,
} from '../../client/src/config/workoutVoiceConfig.js';
import voiceAudioService from '../../client/src/services/voiceAudioService.js';

test('TG9-01: Voice guidance defaults to ON cleanly on fresh load', () => {
  assert.equal(WORKOUT_VOICE_CONFIG.defaults.voiceEnabled, true);
  assert.equal(WORKOUT_VOICE_CONFIG.defaults.captionsEnabled, true);
  assert.equal(voiceAudioService.voiceEnabled, true);
});

test('TG9-02: buildGuidedExerciseScript emits intro (name, muscles, setup, target) -> countdown -> active_cues -> rest', () => {
  const script = buildGuidedExerciseScript(
    {
      exerciseKey: 'wall_pushup',
      name: 'Wall Push-Up',
      defaultRestSec: 45,
      sets: [{ targetReps: 12 }, { targetReps: 12 }, { targetReps: 12 }],
    },
    { totalSets: 3, targetReps: 12, restSec: 45 }
  );

  assert.deepEqual(script.orderedSteps, ['intro', 'countdown', 'active_cues', 'rest']);
  assert.match(script.intro, /Wall Push/i);
  assert.match(script.intro, /pectoralis major|pectorals/i);
  assert.match(script.intro, /anterior deltoid/i);
  assert.match(script.intro, /Setup:/i);
  assert.match(script.intro, /3 sets of 12 reps/i);
  assert.deepEqual(script.countdown, ['3', '2', '1', 'Begin!']);
  assert.ok(script.activeCues.length >= 2);
  assert.match(script.rest, /45 seconds/i);
});

test('TG9-03: Quiet Mode defaults to captions + vibration with speech muted unless unmuted; unavailable speech falls back to captions', () => {
  const quietMuted = resolveGuidedAudioState({
    voiceEnabled: true,
    quietMode: true,
    explicitUnmuteInQuiet: false,
    speechSupported: true,
  });
  assert.equal(quietMuted.shouldSpeak, false);
  assert.equal(quietMuted.captionsActive, true);
  assert.equal(quietMuted.vibrateActive, true);
  assert.equal(quietMuted.fallbackReason, 'quiet_mode_muted');

  const quietUnmuted = resolveGuidedAudioState({
    voiceEnabled: true,
    quietMode: true,
    explicitUnmuteInQuiet: true,
    speechSupported: true,
  });
  assert.equal(quietUnmuted.shouldSpeak, true);

  const unsupported = resolveGuidedAudioState({
    voiceEnabled: true,
    quietMode: false,
    speechSupported: false,
  });
  assert.equal(unsupported.shouldSpeak, false);
  assert.equal(unsupported.captionsActive, true);
  assert.equal(unsupported.fallbackReason, 'speech_unavailable');
});
