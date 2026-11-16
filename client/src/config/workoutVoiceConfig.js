/**
 * workoutVoiceConfig.js
 * Configuration parameters and voice line templates for Body Forge hands-free workout player.
 * All thresholds, limits, and script templates live here for easy tuning.
 */

import { getExercise } from './exerciseRegistry.js';

export const WORKOUT_VOICE_CONFIG = {
  // Voice script templates
  voiceScript: {
    // 1. Workout initialization
    start: 'Starting {program}. First exercise: {exercise}.',

    // 2. Setup countdown before the first exercise
    setupCountdownNotice: 'Prepare for first exercise: {exercise}. Starting in 10 seconds.',
    setup10: '10',
    setup5: '5',
    setup4: '4',
    setup3: '3',
    setup2: '2',
    setup1: '1',
    go: 'Go!',

    // 3. During set
    halfway: 'Halfway.',
    lastThree: 'Last three.',
    repCount: '{n}', // Used only if repByRepVoice setting is enabled

    // 4. Set completion & Rest
    setComplete: 'Set complete. Rest {restFormatted}.',

    // 5. Rest interval countdowns
    nextNotice: 'Next: {exercise}.',
    nextSetNotice: 'Next: Set {setNumber} of {exercise}.',
    skipRest: 'Skipping rest. Next: {exercise}. 10 seconds to get into position.',
    skipRestSet: 'Skipping rest. Next: Set {setNumber} of {exercise}. 10 seconds to get into position.',
    rest10Notice: '10 seconds left. Get into position.',
    restCountdown10: '10',
    restCountdown5: '5',
    restCountdown4: '4',
    restCountdown3: '3',
    restCountdown2: '2',
    restCountdown1: '1',

    // 6. Finish
    finish: 'Congratulations, you are done. Great work.',

    // 7. Emergency stop care message
    emergencyStop: 'Workout stopped for your safety. Rest now, hydrate, and breathe deeply. If pain, dizziness, or chest discomfort persists, please seek medical evaluation. This is not medical advice.',
  },

  // Rest extension constraints (Mandatory non-negotiable caps)
  restLimits: {
    MIN_REST_FLOOR_SEC: 10, // Mandatory minimum rest / setup buffer before next set
    REST_EXTEND_STEP_SEC: 15,
    REST_EXTEND_MAX_PER_REST_SEC: 60,
    REST_EXTEND_MAX_PER_WORKOUT_SEC: 300,
  },

  // Setup time before first exercise (seconds)
  PRE_WORKOUT_SETUP_SEC: 10,

  // Rest lead-in notice time (seconds before rest ends to announce next exercise and count down)
  REST_LEAD_IN_SEC: 10,

  // Default audio settings
  defaults: {
    voiceEnabled: true,
    captionsEnabled: true,
    speechRate: 1.05,
    speechPitch: 1.0,
    speechVolume: 1.0,
    repByRepVoice: false, // Rep-by-rep voice is off by default as per spec
    beepsEnabled: true,
  },

  // WebAudio Beep Frequencies (Hz) for fallback and countdown pacing
  frequencies: {
    softTick: 800,       // Gentle second tick during countdown
    countdownBeep: 600,  // Pre-countdown warning pip
    goChime: 1200,       // Energetic chime for "Go"
    completionTone: 900, // Set completion pleasant chord
    emergencyTone: 440,  // Low steady tone on emergency abort
  },
};

/**
 * Interpolates template strings with dynamic variables
 * e.g. interpolateVoiceString("Next: {exercise}", { exercise: "Push-Up" })
 */
export function interpolateVoiceString(template, vars = {}) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    return vars[key] !== undefined ? String(vars[key]) : '';
  });
}

/**
 * Formats seconds into human-readable voice string
 * e.g. 60 -> "1 minute", 90 -> "1 minute and 30 seconds", 45 -> "45 seconds"
 */
export function formatDurationForVoice(seconds) {
  const s = Math.round(seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;

  if (mins === 0) return `${secs} seconds`;
  if (secs === 0) return `${mins} minute${mins > 1 ? 's' : ''}`;
  return `${mins} minute${mins > 1 ? 's' : ''} and ${secs} seconds`;
}

/**
 * Builds the deterministic spoken & caption sequence for Guided Start:
 * intro (name, muscles, setup cue, target) -> countdown (3-2-1) -> tempo active cues -> rest announcement.
 */
export function buildGuidedExerciseScript(exercise = {}, setInfo = {}) {
  const meta = getExercise(exercise?.exerciseKey || exercise?.key || exercise) || {};
  const label = meta.spokenName || meta.name || exercise?.name || 'Exercise';
  const primary = (meta.muscles?.primary || [])
    .map((m) => m.replace(/_/g, ' '))
    .join(', ') || (exercise?.muscleGroup || 'full body');
  const secondaryList = (meta.muscles?.secondary || []).map((m) => m.replace(/_/g, ' '));
  const secondaryText = secondaryList.length > 0 ? `Secondary: ${secondaryList.join(', ')}. ` : '';
  const setupCue = meta.cues?.[0] || exercise?.cues?.[0] || 'Brace core and assume controlled starting form.';
  const totalSets = setInfo.totalSets || exercise?.sets?.length || 3;
  const isHold = Boolean(exercise?.isIsometric ?? meta.durationEstimate?.isIsometric);
  const targetVal = isHold
    ? `${setInfo.targetHoldSec || exercise?.sets?.[0]?.targetHoldSec || 30} second holds`
    : `${setInfo.targetReps || exercise?.sets?.[0]?.targetReps || 10} reps`;
  const restSec = setInfo.restSec || exercise?.defaultRestSec || 60;

  const tempoNotation = meta.tempoNotation || (typeof meta.tempo === 'string' ? meta.tempo : meta.tempo?.notation) || '2-1-2-0';

  return {
    orderedSteps: ['intro', 'countdown', 'active_cues', 'rest'],
    intro: `Starting ${label}. Primary muscles: ${primary}. ${secondaryText}Setup: ${setupCue} Target: ${totalSets} sets of ${targetVal}.`,
    countdown: ['3', '2', '1', 'Begin!'],
    activeCues: [
      `Follow ${tempoNotation} tempo — controlled lower.`,
      'Halfway — keep shoulder blades and core locked.',
      'Final reps — drive through clean lockout.',
    ],
    rest: `Set complete. Rest ${formatDurationForVoice(restSec)}.`,
  };
}

/**
 * Resolves effective voice / caption / vibration output under Quiet Mode and speech availability.
 */
export function resolveGuidedAudioState({
  voiceEnabled = WORKOUT_VOICE_CONFIG.defaults.voiceEnabled,
  quietMode = false,
  explicitUnmuteInQuiet = false,
  speechSupported = true,
  captionsEnabled = true,
} = {}) {
  if (!speechSupported) {
    return {
      shouldSpeak: false,
      captionsActive: true,
      vibrateActive: true,
      fallbackReason: 'speech_unavailable',
    };
  }
  if (quietMode && !explicitUnmuteInQuiet) {
    return {
      shouldSpeak: false,
      captionsActive: true,
      vibrateActive: true,
      fallbackReason: 'quiet_mode_muted',
    };
  }
  return {
    shouldSpeak: Boolean(voiceEnabled),
    captionsActive: Boolean(captionsEnabled),
    vibrateActive: Boolean(quietMode),
    fallbackReason: null,
  };
}
