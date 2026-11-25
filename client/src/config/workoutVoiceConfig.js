/**
 * workoutVoiceConfig.js
 * Configuration parameters and strict whitelisted Golden Script voice formatters
 * for the Body Forge hands-free autonomous workout player.
 */

import { getExercise, getSpokenName } from './exerciseRegistry.js';
import {
  formatDurationWords,
  formatRepsSetsWords,
  numberToWords,
  sanitizeSpeechText,
} from '../utils/speechFormatter.js';

export const DEFAULT_GUIDED_SETTINGS = {
  voiceEnabled: true,
  captionsEnabled: true,
  speechRate: 1.0,
  speechPitch: 1.0,
  speechVolume: 1.0,
  repByRepVoice: true,
  firstSetupSec: 10,
  transitionCountdownSec: 5, // configurable 3..15 seconds
  verbosity: 'minimal', // 'minimal' | 'standard' | 'coach'
  cuesEnabled: false,
  beepsEnabled: true,
  wakeLockEnabled: true,
  restExtendStepSec: 15,
  manualModeOptIn: false,
  selectedVoiceURI: '',
  voiceEngine: 'browser_natural', // 'browser_natural' | 'groq_orpheus' | 'kokoro_wasm' | 'piper_wasm'
  voicePersona: 'workout_guide', // 'mentor' | 'drill_instructor' | 'workout_guide' | 'calm_coach'
  telegramVoiceNotesEnabled: false,
  allowLegacyRoboticVoice: false,
};

export const WORKOUT_VOICE_CONFIG = {
  // Golden Script whitelisted voice templates
  voiceScript: {
    start: 'Guided workout started. First exercise: {exercise}.',
    go: 'Go.',
    done: 'Done.',
    halfway: 'Halfway.',
    setComplete: 'Set complete.',
    setCompleteWithRep: '{n}. Set complete.',
    rest: 'Rest {restFormatted}.',
    nextExercise: 'Next: {exercise}.',
    nextSet: 'Next: set {setWords} of {totalWords}, {exercise}.',
    skipRest: 'Skipping rest.',
    holdStart: 'Hold.',
    holdTenSec: 'Ten seconds.',
    holdFiveSec: 'Five seconds.',
    finish: 'Workout complete. Great work.',
    emergencyStop:
      'Workout stopped for your safety. Rest now, hydrate, and breathe deeply. If pain, dizziness, or chest discomfort persists, please seek medical evaluation. This is not medical advice.',
  },

  // Rest extension & safety floor constraints
  restLimits: {
    MIN_REST_FLOOR_SEC: 5,
    REST_EXTEND_STEP_SEC: 15,
    REST_EXTEND_MAX_PER_REST_SEC: 60,
    REST_EXTEND_MAX_PER_WORKOUT_SEC: 300,
    MIN_TRANSITION_SEC: 3,
    MAX_TRANSITION_SEC: 15,
  },

  PRE_WORKOUT_SETUP_SEC: 10,
  TRANSITION_COUNTDOWN_SEC: 5,
  REST_LEAD_IN_SEC: 5,
  FAST_TEMPO_THRESHOLD_MS: 1500,
  STALE_GAP_MS: 1800,

  defaults: { ...DEFAULT_GUIDED_SETTINGS },

  frequencies: {
    softTick: 800,
    countdownBeep: 600,
    goChime: 1200,
    completionTone: 900,
    emergencyTone: 440,
  },
};

/**
 * Resolve clean, symbol-free spoken exercise name from SSOT registry.
 */
export function getCleanSpokenExerciseName(exercise) {
  const meta = getExercise(exercise);
  const raw =
    meta?.spokenName ||
    (typeof exercise === 'object' && exercise ? exercise.spokenName || exercise.name : null) ||
    getSpokenName(exercise);
  return sanitizeSpeechText(raw) || 'Next exercise';
}

/**
 * Interpolates template strings with dynamic variables.
 */
export function interpolateVoiceString(template, vars = {}) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    return vars[key] !== undefined ? String(vars[key]) : '';
  });
}

/**
 * Formats seconds into pure English spoken words (< 120s in seconds, >= 120s in minutes).
 */
export function formatDurationForVoice(seconds) {
  return formatDurationWords(seconds);
}

/**
 * Golden Script: Opening line when user presses Guided Start.
 */
export function formatStartScript(exercise, { sets, reps, isIsometric = false, verbosity = 'minimal' } = {}) {
  const spokenName = getCleanSpokenExerciseName(exercise);
  const base = interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.start, {
    exercise: spokenName,
  });
  if ((verbosity === 'standard' || verbosity === 'coach') && sets && reps) {
    const prescription = formatRepsSetsWords(sets, reps, isIsometric);
    return sanitizeSpeechText(`${base} ${prescription}.`);
  }
  return sanitizeSpeechText(base);
}

/**
 * Golden Script: Transition announcement before countdown begins.
 */
export function formatNextAnnouncement({
  exercise,
  isSameExercise = false,
  setNumber = 1,
  totalSets = 1,
} = {}) {
  const spokenName = getCleanSpokenExerciseName(exercise);
  if (isSameExercise && totalSets > 1) {
    return sanitizeSpeechText(
      interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.nextSet, {
        setWords: numberToWords(setNumber),
        totalWords: numberToWords(totalSets),
        exercise: spokenName,
      })
    );
  }
  return sanitizeSpeechText(
    interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.nextExercise, {
      exercise: spokenName,
    })
  );
}

/**
 * Golden Script: Dynamic rep call or final rep completion line.
 */
export function formatRepCue(repNumber, totalReps, isFinalSetOfWorkout = false) {
  const n = Math.max(1, Math.round(Number(repNumber) || 1));
  const total = Math.max(1, Math.round(Number(totalReps) || 1));
  if (n >= total) {
    return isFinalSetOfWorkout ? `${n}.` : `${n}. Set complete.`;
  }
  return String(n);
}

/**
 * Golden Script: Isometric hold cue phrase.
 */
export function formatHoldCue(cueType) {
  switch (cueType) {
    case 'start':
      return WORKOUT_VOICE_CONFIG.voiceScript.holdStart;
    case 'ten':
      return WORKOUT_VOICE_CONFIG.voiceScript.holdTenSec;
    case 'five':
      return WORKOUT_VOICE_CONFIG.voiceScript.holdFiveSec;
    case 'halfway':
      return WORKOUT_VOICE_CONFIG.voiceScript.halfway;
    case 'done':
      return WORKOUT_VOICE_CONFIG.voiceScript.done;
    case '3':
    case '2':
    case '1':
      return cueType;
    default:
      return sanitizeSpeechText(cueType);
  }
}

/**
 * Golden Script: Rest announcement ("Rest sixty seconds.").
 */
export function formatRestAnnouncement(restSec) {
  const restFormatted = formatDurationWords(restSec);
  return sanitizeSpeechText(
    interpolateVoiceString(WORKOUT_VOICE_CONFIG.voiceScript.rest, { restFormatted })
  );
}

/**
 * Golden Script: Completion line.
 */
export function formatCompleteScript() {
  return WORKOUT_VOICE_CONFIG.voiceScript.finish;
}

/**
 * Extract one clean, short form cue when cues/coach verbosity is explicitly enabled.
 */
export function formatCoachFormCue(exercise) {
  const meta = getExercise(exercise?.exerciseKey || exercise?.key || exercise) || {};
  const rawCue = meta.cues?.[0] || exercise?.cues?.[0] || '';
  if (!rawCue) return '';
  const cleaned = sanitizeSpeechText(rawCue);
  // Trim at first period to keep cue crisp (< ~10 words) so it never collides with rep counting
  const firstSentence = cleaned.split('.')[0].trim();
  return firstSentence ? `${firstSentence}.` : '';
}

/**
 * Builds clean, sanitized sequence compatible with legacy callers.
 */
export function buildGuidedExerciseScript(exercise = {}, setInfo = {}) {
  const meta = getExercise(exercise?.exerciseKey || exercise?.key || exercise) || {};
  const totalSets = setInfo.totalSets || exercise?.sets?.length || 3;
  const isHold = Boolean(exercise?.isIsometric ?? meta.durationEstimate?.isIsometric);
  const targetReps = setInfo.targetReps || exercise?.sets?.[0]?.targetReps || 10;
  const targetHold = setInfo.targetHoldSec || exercise?.sets?.[0]?.targetHoldSec || 30;
  const restSec = setInfo.restSec || exercise?.defaultRestSec || 60;
  const cue = formatCoachFormCue(exercise);

  return {
    orderedSteps: ['intro', 'countdown', 'active_cues', 'rest'],
    intro: formatStartScript(exercise, {
      sets: totalSets,
      reps: isHold ? targetHold : targetReps,
      isIsometric: isHold,
      verbosity: 'minimal',
    }),
    countdown: ['5', '4', '3', '2', '1', 'Go.'],
    activeCues: cue ? [cue, 'Halfway.', 'Set complete.'] : ['1', 'Halfway.', 'Set complete.'],
    rest: `Set complete. ${formatRestAnnouncement(restSec)}`,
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
    vibrateActive: Boolean(quietMode && !explicitUnmuteInQuiet),
    fallbackReason: voiceEnabled ? null : 'voice_disabled',
  };
}
