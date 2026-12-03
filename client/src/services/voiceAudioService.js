/**
 * voiceAudioService.js
 * Hardware audio synthesis, Natural/Neural voice quality ranking, multi-engine TTS layer
 * (Browser Natural Neural, Groq Orpheus V1 English neural cache, Kokoro/Piper local profiles),
 * speech cancellation, persisted guided voice settings, WebAudio tones, and Screen Wake Lock API manager.
 */

import {
  DEFAULT_GUIDED_SETTINGS,
  WORKOUT_VOICE_CONFIG,
  fitCueToTimeWindow,
} from '../config/workoutVoiceConfig.js';
import { sanitizeSpeechText } from '../utils/speechFormatter.js';

const SETTINGS_STORAGE_KEY = 'bf_guided_settings_v1';
const VOICE_ENABLED_KEY = 'bf_voice_enabled';
const GLOBAL_PREFS_STORAGE_KEY = 'rz_user_preferences_v1';
const MAX_SPEECH_LOG = 300;

export const FREE_VOICE_ENGINES = Object.freeze([
  {
    id: 'browser_natural',
    name: 'Natural / Neural Browser Engine',
    badge: 'Recommended • 0 MB • Instant',
    license: 'Built-in OS / Edge Neural',
    offline: true,
    description:
      'Auto-selects Natural / Neural / Online voices (Aria, Andrew, Jenny, Sonia, Google, Siri) and deprioritizes robotic SAPI5 voices like Microsoft David.',
  },
  {
    id: 'groq_orpheus',
    name: 'Groq Orpheus Neural TTS (orpheus-v1-english)',
    badge: 'Studio Neural • Cached',
    license: 'Apache-2.0 via Groq Free Tier',
    offline: false,
    description:
      'Expressive human voices (Troy, Daniel, Autumn, Hannah) proxied via Room Zero server with SHA-256 audio buffer caching and instant countdown fallback.',
  },
  {
    id: 'kokoro_wasm',
    name: 'Kokoro-82M Warm Neural Profile',
    badge: 'Local Offline • Warm Prosody',
    license: 'Apache-2.0',
    offline: true,
    description:
      'Warm, human-paced prosody profile with softened pitch contour and WebAudio loudness normalization.',
  },
  {
    id: 'piper_wasm',
    name: 'Piper Tactical Neural Profile',
    badge: 'Local Offline • High Clarity',
    license: 'MIT',
    offline: true,
    description:
      'Crisp, low-latency articulation profile tuned for hands-free Workout Chamber and outdoor audio legibility.',
  },
]);

export const VOICE_PERSONA_PROFILES = Object.freeze({
  mentor: {
    id: 'mentor',
    label: 'Troy — Warm Mentor',
    orpheusVoice: 'troy',
    rateMultiplier: 0.98,
    pitchOffset: -0.03,
    preferredGenderKeywords: ['andrew', 'guy', 'ryan', 'christopher', 'eric', 'roger', 'daniel', 'alex', 'natural'],
    sampleText:
      'Consistency beats intensity when intensity cannot be repeated. Take a deep breath and focus on clean form today.',
  },
  drill_instructor: {
    id: 'drill_instructor',
    label: 'Daniel — Drill Instructor',
    orpheusVoice: 'daniel',
    rateMultiplier: 1.04,
    pitchOffset: -0.06,
    preferredGenderKeywords: ['christopher', 'guy', 'andrew', 'ryan', 'steffan', 'daniel', 'natural'],
    sampleText:
      'Lock your core, control the three second lowering phase, and leave one clean rep in reserve. Begin when ready.',
  },
  workout_guide: {
    id: 'workout_guide',
    label: 'Autumn — Guided Workout Coach',
    orpheusVoice: 'autumn',
    rateMultiplier: 1.0,
    pitchOffset: 0.02,
    preferredGenderKeywords: ['aria', 'jenny', 'ava', 'emma', 'sonia', 'libby', 'michelle', 'samantha', 'natural'],
    sampleText:
      'First exercise: Diamond Push-Ups. Three sets of twelve reps. Starting in five, four, three, two, one, go.',
  },
  calm_coach: {
    id: 'calm_coach',
    label: 'Hannah — Calm Recovery & Breathing',
    orpheusVoice: 'hannah',
    rateMultiplier: 0.93,
    pitchOffset: 0.0,
    preferredGenderKeywords: ['ava', 'aria', 'jenny', 'sonia', 'emma', 'samantha', 'karen', 'natural'],
    sampleText:
      'Rest sixty seconds. Shake out your shoulders, breathe in slowly through your nose, and let your heart rate settle.',
  },
});

export const BUILTIN_NEURAL_VOICES = Object.freeze([
  {
    name: 'Autumn — Orpheus Neural Studio (Guided Coach)',
    voiceURI: 'orpheus:autumn',
    orpheusVoice: 'autumn',
    personaId: 'workout_guide',
    lang: 'en-US',
    localService: false,
    isNeuralCloud: true,
  },
  {
    name: 'Troy — Orpheus Neural Studio (Warm Mentor)',
    voiceURI: 'orpheus:troy',
    orpheusVoice: 'troy',
    personaId: 'mentor',
    lang: 'en-US',
    localService: false,
    isNeuralCloud: true,
  },
  {
    name: 'Daniel — Orpheus Neural Studio (Drill Instructor)',
    voiceURI: 'orpheus:daniel',
    orpheusVoice: 'daniel',
    personaId: 'drill_instructor',
    lang: 'en-US',
    localService: false,
    isNeuralCloud: true,
  },
  {
    name: 'Hannah — Orpheus Neural Studio (Calm Recovery)',
    voiceURI: 'orpheus:hannah',
    orpheusVoice: 'hannah',
    personaId: 'calm_coach',
    lang: 'en-US',
    localService: false,
    isNeuralCloud: true,
  },
]);

const MICROSOFT_DAVID_REGEX = /\bMicrosoft David\b/i;
const LEGACY_ROBOTIC_VOICE_REGEX =
  /\b(Microsoft David|Microsoft Zira|Microsoft Mark|Microsoft Hazel|Microsoft George|Microsoft Susan|espeak|Festival)\b/i;
const NATURAL_NEURAL_VOICE_REGEX = /\b(Natural|Neural|Multilingual|Orpheus Neural)\b/i;
const ONLINE_CLOUD_VOICE_REGEX = /\b(Online|Cloud|Edge|Studio)\b/i;
const ENHANCED_VOICE_REGEX =
  /\b(Google|Siri|Samantha|Alex|Daniel|Karen|Moira|Tessa|Premium|Enhanced|Aria|Jenny|Guy|Andrew|Ava|Brian|Emma|Sonia|Ryan|Denise|Henri|Autumn|Troy|Hannah)/i;

/**
 * Deterministically scores a SpeechSynthesisVoice so human-sounding Natural/Neural voices
 * always outrank legacy robotic desktop SAPI5 voices like Microsoft David.
 */
export function scoreVoiceHumanQuality(voice, targetLang = 'en', personaId = 'workout_guide') {
  if (!voice) return -999;
  const name = String(voice.name || '');
  const uri = String(voice.voiceURI || '');
  const combined = `${name} ${uri}`;
  const lang = String(voice.lang || '').toLowerCase();
  const targetPrefix = String(targetLang || 'en').toLowerCase().slice(0, 2);

  let score = 0;

  if (lang.startsWith(targetPrefix)) {
    score += 100;
    if (lang === 'en-us' || lang === 'en-gb' || lang === 'en-ng' || lang === 'fr-fr') {
      score += 15;
    }
  } else {
    score -= 120;
  }

  if (voice.isNeuralCloud) {
    score += 110;
    if (voice.personaId === personaId) {
      score += 25;
    }
  }

  if (NATURAL_NEURAL_VOICE_REGEX.test(combined)) {
    score += 95;
  }
  if (ONLINE_CLOUD_VOICE_REGEX.test(combined)) {
    score += 55;
  }
  if (ENHANCED_VOICE_REGEX.test(combined)) {
    score += 45;
  }
  if (voice.localService === false) {
    score += 20;
  }

  const persona = VOICE_PERSONA_PROFILES[personaId];
  if (persona && Array.isArray(persona.preferredGenderKeywords)) {
    const lowerCombined = combined.toLowerCase();
    for (let i = 0; i < persona.preferredGenderKeywords.length; i += 1) {
      if (lowerCombined.includes(persona.preferredGenderKeywords[i])) {
        score += Math.max(5, 22 - i * 2);
        break;
      }
    }
  }

  if (LEGACY_ROBOTIC_VOICE_REGEX.test(combined)) {
    score -= 85;
  }
  if (MICROSOFT_DAVID_REGEX.test(combined)) {
    score -= 35; // Extra deprioritization so Microsoft David always ranks last among SAPI voices
  }

  return score;
}

export function classifyVoiceQualityTier(voice, targetLang = 'en') {
  const combined = `${voice?.name || ''} ${voice?.voiceURI || ''}`;
  const score = scoreVoiceHumanQuality(voice, targetLang);

  if (voice?.isNeuralCloud) {
    return {
      score,
      tier: 'studio_neural',
      badgeLabel: 'Studio Neural (Free)',
      isLegacyRobotic: false,
    };
  }
  if (NATURAL_NEURAL_VOICE_REGEX.test(combined)) {
    return {
      score,
      tier: 'neural_natural',
      badgeLabel: 'Neural Natural',
      isLegacyRobotic: false,
    };
  }
  if (LEGACY_ROBOTIC_VOICE_REGEX.test(combined)) {
    return {
      score,
      tier: 'legacy_robotic',
      badgeLabel: 'Legacy SAPI (Robotic)',
      isLegacyRobotic: true,
    };
  }
  if (ONLINE_CLOUD_VOICE_REGEX.test(combined) || ENHANCED_VOICE_REGEX.test(combined)) {
    return {
      score,
      tier: 'enhanced',
      badgeLabel: 'Enhanced Human',
      isLegacyRobotic: false,
    };
  }
  return {
    score,
    tier: 'standard',
    badgeLabel: 'Standard System',
    isLegacyRobotic: false,
  };
}

export function rankVoicesByQuality(voices = [], targetLang = 'en', personaId = 'workout_guide') {
  if (!Array.isArray(voices)) return [];
  return [...voices].sort((a, b) => {
    const diff =
      scoreVoiceHumanQuality(b, targetLang, personaId) -
      scoreVoiceHumanQuality(a, targetLang, personaId);
    if (diff !== 0) return diff;
    return String(a?.name || '').localeCompare(String(b?.name || ''));
  });
}

class VoiceAudioService {
  constructor() {
    this.audioCtx = null;
    this.selectedVoice = null;
    this.wakeLockSentinel = null;
    this.wakeLockDesired = false;
    this.isAudioUnlocked = false;
    this.isEngineWarmedUp = false;
    this.preparedCue = null;
    this.lastRealSpeakTs = 0;
    this.speechLog = [];
    this.speechQueue = [];
    this.isSpeakingActive = false;
    this.activeUtteranceMeta = null;
    this.utteranceSeq = 0;
    this.neuralBufferCache = new Map();
    this.activeNeuralSource = null;

    // Hydrate persisted settings cleanly
    const persisted = this.loadPersistedSettings();
    this.settings = persisted;
    this.voiceEnabled = persisted.voiceEnabled;
    this.speechRate = persisted.speechRate;
    this.speechPitch = persisted.speechPitch;
    this.speechVolume = persisted.speechVolume;
    this.repByRepVoice = persisted.repByRepVoice;
    this.beepsEnabled = persisted.beepsEnabled;

    // Callbacks for UI sync
    this.onSpeechStart = null;
    this.onSpeechEnd = null;
    this.onVoicesChanged = null;

    this.initAudioContext();
    this.bindVoicesChanged();
  }

  loadPersistedSettings() {
    const base = { ...DEFAULT_GUIDED_SETTINGS };
    if (typeof window === 'undefined' || !window.localStorage) {
      return base;
    }

    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        Object.assign(base, parsed);
      }
      const legacyToggle = window.localStorage.getItem(VOICE_ENABLED_KEY);
      if (legacyToggle === 'false') base.voiceEnabled = false;
      if (legacyToggle === 'true' && !raw) base.voiceEnabled = true;

      // Sync global preferences.voiceSpeed if present and guided settings haven't overridden rate
      const globalPrefsRaw = window.localStorage.getItem(GLOBAL_PREFS_STORAGE_KEY);
      if (globalPrefsRaw) {
        const globalPrefs = JSON.parse(globalPrefsRaw);
        const prefSpeed = Number(globalPrefs?.voiceSpeed);
        if (Number.isFinite(prefSpeed) && prefSpeed >= 0.5 && prefSpeed <= 2.0 && !raw) {
          base.speechRate = prefSpeed;
        }
      }

      // Auto-upgrade legacy Microsoft David selection unless user explicitly opted into legacy robotic voice
      if (
        base.selectedVoiceURI &&
        LEGACY_ROBOTIC_VOICE_REGEX.test(base.selectedVoiceURI) &&
        !base.allowLegacyRoboticVoice
      ) {
        base.selectedVoiceURI = '';
      }
    } catch {
      // Ignore malformed localStorage payload
    }

    return base;
  }

  persistSettings() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
      window.localStorage.setItem(VOICE_ENABLED_KEY, this.settings.voiceEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }

  getSettings() {
    return { ...this.settings };
  }

  updateSettings(partial = {}) {
    this.settings = { ...this.settings, ...partial };
    if (partial.voiceEnabled !== undefined) {
      this.voiceEnabled = Boolean(partial.voiceEnabled);
      this.settings.voiceEnabled = this.voiceEnabled;
    }
    if (partial.speechRate !== undefined) {
      this.speechRate = Number(partial.speechRate);
      this.settings.speechRate = this.speechRate;
    }
    if (partial.speechPitch !== undefined) {
      this.speechPitch = Number(partial.speechPitch);
      this.settings.speechPitch = this.speechPitch;
    }
    if (partial.speechVolume !== undefined) {
      this.speechVolume = Number(partial.speechVolume);
      this.settings.speechVolume = this.speechVolume;
    }
    if (partial.repByRepVoice !== undefined) this.repByRepVoice = Boolean(partial.repByRepVoice);
    if (partial.beepsEnabled !== undefined) this.beepsEnabled = Boolean(partial.beepsEnabled);
    if (partial.selectedVoiceURI !== undefined) {
      if (
        partial.selectedVoiceURI &&
        LEGACY_ROBOTIC_VOICE_REGEX.test(partial.selectedVoiceURI)
      ) {
        this.settings.allowLegacyRoboticVoice = true;
      }
      this.applySelectedVoiceURI(partial.selectedVoiceURI);
    }

    this.persistSettings();
    if (!this.voiceEnabled) {
      this.cancelSpeech();
    }
    return this.getSettings();
  }

  initAudioContext() {
    if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
    }
  }

  bindVoicesChanged() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      if (this.settings.selectedVoiceURI) {
        this.applySelectedVoiceURI(this.settings.selectedVoiceURI);
      } else {
        const best = this.getBestHumanVoice('en');
        if (best) this.selectedVoice = best;
      }
      if (typeof this.onVoicesChanged === 'function') {
        this.onVoicesChanged(this.getAvailableVoices());
      }
    };
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    } else {
      window.speechSynthesis.onvoiceschanged = syncVoices;
    }
  }

  applySelectedVoiceURI(voiceURI) {
    if (!voiceURI) {
      this.selectedVoice = this.getBestHumanVoice('en');
      return;
    }
    const voices = this.getAvailableVoices();
    const match = voices.find((v) => v.voiceURI === voiceURI || v.name === voiceURI);
    if (match) {
      this.selectedVoice = match;
    }
  }

  /**
   * Unlocks WebAudio context & Wake Lock without cancelling active real workout speech.
   */
  async unlockAudio({ requestWakeLock = true } = {}) {
    try {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const recentlySpoke = Date.now() - this.lastRealSpeakTs < 1500;
      if (
        !this.isAudioUnlocked &&
        !recentlySpoke &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        !window.speechSynthesis.speaking &&
        !window.speechSynthesis.pending &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        const silentUtterance = new SpeechSynthesisUtterance(' ');
        silentUtterance.volume = 0;
        silentUtterance.rate = 2.0;
        window.speechSynthesis.speak(silentUtterance);
      }

      if (requestWakeLock && this.settings.wakeLockEnabled) {
        await this.acquireWakeLock();
      }

      this.isAudioUnlocked = true;
    } catch (err) {
      console.warn('Audio unlock warning:', err);
    }
  }

  /**
   * Warms up Web Speech voices and WebAudio on user gesture so the first workout cue fires with zero cold lag.
   */
  warmUpSpeechEngine() {
    if (this.isEngineWarmedUp || typeof window === 'undefined') return;
    try {
      this.initAudioContext();
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if ('speechSynthesis' in window) {
        const voices = window.speechSynthesis.getVoices?.() || [];
        if (voices.length > 0 && !this.selectedVoice) {
          this.selectedVoice = this.getBestHumanVoice('en');
        }
        if (
          typeof SpeechSynthesisUtterance !== 'undefined' &&
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending &&
          Date.now() - this.lastRealSpeakTs > 1500
        ) {
          const primer = new SpeechSynthesisUtterance(' ');
          primer.volume = 0;
          primer.rate = 2.0;
          window.speechSynthesis.speak(primer);
        }
      }
      this.isEngineWarmedUp = true;
    } catch {
      // Ignore engine warm-up failures
    }
  }

  /**
   * Pre-computes fitted phrasing & dynamic speech rate for the next timeline cue.
   */
  prepareNextCue(cue) {
    if (!cue || !cue.text) {
      this.preparedCue = null;
      return null;
    }
    const baseRate = (Number(this.speechRate) || 1.0) * (Number(cue.rateMultiplier) || 1.0);
    const fitted = cue.skipRateSpeedup
      ? {
          text: sanitizeSpeechText(cue.text),
          rate: Math.min(1.6, Math.max(0.65, Number(baseRate.toFixed(2)))),
          trimmed: false,
        }
      : fitCueToTimeWindow(
          cue.text,
          cue.windowMs || 0,
          baseRate,
          cue.essentialText || ''
        );
    this.preparedCue = {
      id: cue.id,
      rawText: cue.text,
      ...fitted,
    };
    return this.preparedCue;
  }

  /**
   * Returns voices ranked by human Natural/Neural quality (never raw unsorted OS order).
   * Always includes the 4 Built-in Orpheus Neural Studio voices for English so users on
   * browsers with only legacy SAPI5 (Microsoft David) still get human neural voices first.
   */
  getAvailableVoices(targetLang = 'en') {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return [];
    }
    const osVoices = window.speechSynthesis.getVoices() || [];
    const targetPrefix = String(targetLang || 'en').toLowerCase().slice(0, 2);
    const personaId = this.settings?.voicePersona || 'workout_guide';
    const combined =
      targetPrefix === 'en' ? [...BUILTIN_NEURAL_VOICES, ...osVoices] : [...osVoices];
    return rankVoicesByQuality(combined, targetLang, personaId);
  }

  /**
   * Picks the best human-sounding voice for the requested language prefix ('en' or 'fr'),
   * avoiding Microsoft David whenever any Natural/Online/Enhanced/alternative voice exists.
   */
  getBestHumanVoice(targetLang = 'en') {
    const ranked = this.getAvailableVoices(targetLang);
    if (ranked.length === 0) return null;

    const targetPrefix = String(targetLang || 'en').toLowerCase().slice(0, 2);
    if (
      this.settings?.selectedVoiceURI &&
      targetPrefix === 'en'
    ) {
      const explicit = ranked.find(
        (v) =>
          v.voiceURI === this.settings.selectedVoiceURI ||
          v.name === this.settings.selectedVoiceURI
      );
      if (
        explicit &&
        (!LEGACY_ROBOTIC_VOICE_REGEX.test(`${explicit.name} ${explicit.voiceURI}`) ||
          this.settings.allowLegacyRoboticVoice)
      ) {
        return explicit;
      }
    }

    const matchingLang = ranked.filter((v) =>
      String(v.lang || '').toLowerCase().startsWith(targetPrefix)
    );
    if (matchingLang.length > 0) {
      const nonRobotic = matchingLang.find(
        (v) => !LEGACY_ROBOTIC_VOICE_REGEX.test(`${v.name} ${v.voiceURI}`)
      );
      return nonRobotic || matchingLang[0];
    }

    return ranked[0];
  }

  setVoice(voice) {
    this.selectedVoice = voice || null;
    const uri = voice?.voiceURI || '';
    const isLegacy = Boolean(uri && LEGACY_ROBOTIC_VOICE_REGEX.test(`${voice?.name || ''} ${uri}`));
    this.updateSettings({
      selectedVoiceURI: uri,
      allowLegacyRoboticVoice: isLegacy,
    });
  }

  isSpeechSupported() {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  setVoiceEnabled(enabled) {
    this.updateSettings({ voiceEnabled: Boolean(enabled) });
  }

  triggerVibration(pattern = [80, 40, 80]) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore blocked vibration call
      }
    }
  }

  setSpeechParams({ rate, pitch, volume, repByRepVoice, beepsEnabled, voiceEngine, voicePersona } = {}) {
    const partial = {};
    if (rate !== undefined) partial.speechRate = rate;
    if (pitch !== undefined) partial.speechPitch = pitch;
    if (volume !== undefined) partial.speechVolume = volume;
    if (repByRepVoice !== undefined) partial.repByRepVoice = repByRepVoice;
    if (beepsEnabled !== undefined) partial.beepsEnabled = beepsEnabled;
    if (voiceEngine !== undefined) partial.voiceEngine = voiceEngine;
    if (voicePersona !== undefined) partial.voicePersona = voicePersona;
    this.updateSettings(partial);
  }

  getSpeechLog() {
    return [...this.speechLog];
  }

  clearSpeechLog() {
    this.speechLog = [];
  }

  recordSpeechLog(entry) {
    this.speechLog.push(entry);
    if (this.speechLog.length > MAX_SPEECH_LOG) {
      this.speechLog.shift();
    }
    if (typeof window !== 'undefined') {
      window.__bfSpeechLog = this.speechLog;
    }
  }

  /**
   * Computes prosody-shaped rate and pitch based on active engine & persona so even fallback
   * synthesis sounds natural and human.
   */
  getEffectiveProsody(voiceObj = null) {
    const engine = this.settings?.voiceEngine || 'browser_natural';
    const persona =
      VOICE_PERSONA_PROFILES[this.settings?.voicePersona] || VOICE_PERSONA_PROFILES.workout_guide;

    let rate = Number(this.speechRate) || 1.0;
    let pitch = Number(this.speechPitch) || 1.0;

    if (engine === 'kokoro_wasm') {
      rate = rate * 0.98;
      pitch = pitch * 0.97;
    } else if (engine === 'piper_wasm') {
      rate = rate * 1.02;
      pitch = pitch * 1.01;
    } else {
      rate = rate * (persona.rateMultiplier || 1.0);
      pitch = pitch + (persona.pitchOffset || 0);
    }

    // If the only available voice on the host OS is a legacy SAPI voice, soften its robotic edge
    if (voiceObj && LEGACY_ROBOTIC_VOICE_REGEX.test(`${voiceObj.name} ${voiceObj.voiceURI}`)) {
      rate = Math.min(1.02, rate * 0.96);
      pitch = Math.max(0.92, pitch - 0.04);
    }

    return {
      rate: Math.min(1.6, Math.max(0.65, Number(rate.toFixed(2)))),
      pitch: Math.min(1.3, Math.max(0.75, Number(pitch.toFixed(2)))),
    };
  }

  /**
   * Speaks sanitized Golden Script text using ranked Human Natural voices with stale speech cancellation.
   * Preserves synchronous SpeechSynthesis execution for frame-accurate <= 200ms Golden Script workout cues.
   */
  speak(
    text,
    {
      priority = 'normal',
      muted = false,
      onEnd = null,
      state = 'ACTIVE',
      source = 'voice',
      lang = 'en-US',
      voiceOverride = null,
      windowMs = 0,
      essentialText = '',
      cueId = null,
      interrupt = false,
      queue = false,
      nonInterruptible = false,
      forceInterrupt = false,
      rateMultiplier = 1.0,
      skipRateSpeedup = false,
      scheduledAtMs = null,
      maxDelayMs = null,
    } = {}
  ) {
    if (!text) return;
    const cleanText = sanitizeSpeechText(text);
    if (!cleanText) return;

    const targetVoiceHint = voiceOverride || this.selectedVoice;
    const { rate: prosodyRate, pitch } = this.getEffectiveProsody(targetVoiceHint);
    const scaledBaseRate = Math.min(
      1.6,
      Math.max(0.65, Number((prosodyRate * (Number(rateMultiplier) || 1.0)).toFixed(2)))
    );

    const cachedFit =
      cueId && this.preparedCue?.id === cueId && this.preparedCue?.rawText === text
        ? this.preparedCue
        : null;
    const fitted = skipRateSpeedup
      ? { text: cleanText, rate: scaledBaseRate, trimmed: false }
      : cachedFit ||
        fitCueToTimeWindow(cleanText, windowMs, scaledBaseRate, essentialText);
    const spokenText = fitted.text || cleanText;

    const QUEUED_SOURCES = new Set([
      'rest_announce',
      'rest_halfway',
      'next_exercise',
      'skip_rest',
      'rest_countdown',
      'setup_countdown',
    ]);
    const useQueue = Boolean(queue || QUEUED_SOURCES.has(source));
    const isCountdown = source === 'rest_countdown' || source === 'setup_countdown';
    const effectiveNonInterruptible = Boolean(
      nonInterruptible || source === 'next_exercise' || source === 'skip_rest'
    );
    const nowMs = Date.now();
    const isRealWallClock = Number.isFinite(scheduledAtMs) && Math.abs(nowMs - scheduledAtMs) < 60000;
    const ageAnchorMs = isRealWallClock ? scheduledAtMs : nowMs;
    const resolvedMaxDelayMs =
      maxDelayMs !== null && maxDelayMs !== undefined
        ? maxDelayMs
        : isCountdown && isRealWallClock
        ? 850
        : null;

    if (typeof window === 'undefined') {
      this.lastRealSpeakTs = nowMs;
      this.recordSpeechLog({
        timestamp: this.lastRealSpeakTs,
        state,
        source,
        priority,
        engine: this.settings?.voiceEngine || 'browser_natural',
        persona: this.settings?.voicePersona || 'workout_guide',
        muted: Boolean(muted || !this.voiceEnabled),
        text: spokenText,
      });
      if (onEnd) onEnd();
      return;
    }

    if (muted || !this.voiceEnabled) {
      this.lastRealSpeakTs = nowMs;
      this.recordSpeechLog({
        timestamp: this.lastRealSpeakTs,
        state,
        source,
        priority,
        engine: this.settings?.voiceEngine || 'browser_natural',
        persona: this.settings?.voicePersona || 'workout_guide',
        muted: true,
        text: spokenText,
      });
      if (this.onSpeechStart) {
        this.onSpeechStart(spokenText);
      }
      if (onEnd) setTimeout(onEnd, 200);
      return;
    }

    if (!this.isSpeechSupported()) {
      this.lastRealSpeakTs = nowMs;
      this.recordSpeechLog({
        timestamp: this.lastRealSpeakTs,
        state,
        source,
        priority,
        engine: this.settings?.voiceEngine || 'browser_natural',
        persona: this.settings?.voicePersona || 'workout_guide',
        muted: false,
        text: spokenText,
      });
      if (this.onSpeechStart) {
        this.onSpeechStart(spokenText);
      }
      this.playTick();
      if (onEnd) setTimeout(onEnd, 350);
      return;
    }

    const item = {
      cleanText,
      spokenText,
      fitted,
      prosodyRate: scaledBaseRate,
      pitch,
      priority,
      onEnd,
      state,
      source,
      lang,
      voiceOverride,
      cueId,
      skipRateSpeedup: Boolean(skipRateSpeedup),
      nonInterruptible: effectiveNonInterruptible,
      isCountdown,
      ageAnchorMs,
      maxDelayMs: effectiveNonInterruptible ? null : resolvedMaxDelayMs,
    };

    const synthBusy = Boolean(
      this.isSpeakingActive ||
        window.speechSynthesis.speaking ||
        window.speechSynthesis.pending
    );

    if (synthBusy && !forceInterrupt) {
      if (this.activeUtteranceMeta?.nonInterruptible || (useQueue && !interrupt)) {
        if (isCountdown) {
          this.speechQueue = this.speechQueue.filter((q) => !q.isCountdown);
        }
        this.speechQueue.push(item);
        return;
      }
    }

    if (synthBusy) {
      this.cancelSpeech();
    } else if (forceInterrupt) {
      this.speechQueue = [];
    }

    this._startUtterance(item);
  }

  _startUtterance(item) {
    if (!item || typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (item.maxDelayMs != null && Date.now() - item.ageAnchorMs > item.maxDelayMs) {
      this._drainSpeechQueue();
      return;
    }

    this.lastRealSpeakTs = Date.now();
    this.recordSpeechLog({
      timestamp: this.lastRealSpeakTs,
      state: item.state,
      source: item.source,
      priority: item.priority,
      engine: this.settings?.voiceEngine || 'browser_natural',
      persona: this.settings?.voicePersona || 'workout_guide',
      muted: false,
      text: item.spokenText,
    });

    if (this.onSpeechStart) {
      this.onSpeechStart(item.spokenText);
    }

    try {
      const utterance = new SpeechSynthesisUtterance(item.spokenText);
      utterance.lang = item.lang || 'en-US';

      const targetVoice =
        item.voiceOverride || this.selectedVoice || this.getBestHumanVoice(utterance.lang);
      const nativeOsVoice =
        targetVoice && !targetVoice.isNeuralCloud
          ? targetVoice
          : (window.speechSynthesis.getVoices?.() || [])
              .slice()
              .sort(
                (a, b) =>
                  scoreVoiceHumanQuality(b, utterance.lang, this.settings?.voicePersona) -
                  scoreVoiceHumanQuality(a, utterance.lang, this.settings?.voicePersona)
              )[0] || null;
      if (nativeOsVoice) {
        try {
          utterance.voice = nativeOsVoice;
        } catch {
          // Ignore non-native voice handle in mock environments
        }
      }

      const finalProsody = this.getEffectiveProsody(targetVoice);
      if (item.skipRateSpeedup) {
        utterance.rate = Math.min(1.6, Math.max(0.65, Number(item.fitted.rate || item.prosodyRate || finalProsody.rate)));
      } else {
        const maxRate = Math.max(finalProsody.rate, WORKOUT_VOICE_CONFIG.MAX_DYNAMIC_SPEECH_RATE || 1.25);
        utterance.rate = Math.min(maxRate, Math.max(finalProsody.rate, item.fitted.rate || finalProsody.rate));
      }
      utterance.pitch = finalProsody.pitch ?? item.pitch;
      utterance.volume = this.speechVolume;

      this.utteranceSeq += 1;
      const mySeq = this.utteranceSeq;
      this.isSpeakingActive = true;
      this.activeUtteranceMeta = {
        nonInterruptible: item.nonInterruptible,
        source: item.source,
        cueId: item.cueId,
      };

      const words = String(item.spokenText || '').trim().split(/\s+/).filter(Boolean).length;
      const maxWaitMs = Math.max(4000, Math.min(15000, words * 1000 + 3000));
      let settled = false;
      let safetyTimer = null;

      const finish = () => {
        if (settled || mySeq !== this.utteranceSeq) return;
        settled = true;
        if (safetyTimer) clearTimeout(safetyTimer);
        this.isSpeakingActive = false;
        this.activeUtteranceMeta = null;
        if (this.onSpeechEnd) this.onSpeechEnd();
        if (item.onEnd) item.onEnd();
        this._drainSpeechQueue();
      };

      safetyTimer = setTimeout(finish, maxWaitMs);
      if (typeof safetyTimer?.unref === 'function') {
        safetyTimer.unref();
      }
      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('Speech synthesis execution failed, falling back:', err);
      this.isSpeakingActive = false;
      this.activeUtteranceMeta = null;
      if (item.onEnd) item.onEnd();
      this._drainSpeechQueue();
    }
  }

  _drainSpeechQueue() {
    if (this.isSpeakingActive || this.speechQueue.length === 0) return;
    while (this.speechQueue.length > 0) {
      const next = this.speechQueue.shift();
      if (!next) continue;
      if (next.maxDelayMs != null && Date.now() - next.ageAnchorMs > next.maxDelayMs) {
        continue;
      }
      this._startUtterance(next);
      return;
    }
  }

  /**
   * Speaks a French or English vocabulary word/sentence in the Languages module
   * using the highest-scored Natural/Neural voice for that language and the user's speed preference.
   */
  speakLanguageWord(text, language = 'french', { rateOverride = null, onEnd = null } = {}) {
    if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }
    const isFrench = String(language).toLowerCase().startsWith('fr');
    const langTag = isFrench ? 'fr-FR' : 'en-US';
    const bestVoice = this.getBestHumanVoice(isFrench ? 'fr' : 'en');

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(String(text).trim());
      utterance.lang = langTag;
      if (bestVoice) {
        try {
          utterance.voice = bestVoice;
        } catch {
          // ignore
        }
      }
      const baseRate = Number(rateOverride) || Math.min(1.15, Math.max(0.75, (Number(this.speechRate) || 1.0) * 0.92));
      utterance.rate = baseRate;
      utterance.pitch = 1.0;
      utterance.volume = this.speechVolume;
      if (onEnd) {
        utterance.onend = onEnd;
        utterance.onerror = onEnd;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      if (onEnd) onEnd();
    }
  }

  /**
   * Auditions or plays speech through the selected Voice Lab engine (including Groq Orpheus
   * neural endpoint with WebAudio buffer caching, or local Natural/Kokoro/Piper profiles).
   */
  async speakWithEngine(
    text,
    {
      engine = this.settings?.voiceEngine || 'browser_natural',
      persona = this.settings?.voicePersona || 'workout_guide',
      voiceOverride = null,
      apiClient = null,
      onEnd = null,
    } = {}
  ) {
    const cleanText = sanitizeSpeechText(text);
    if (!cleanText) {
      if (onEnd) onEnd();
      return { provider: engine, fallback: true };
    }

    if (engine === 'groq_orpheus' && apiClient) {
      const cacheKey = `${persona}|${Number(this.speechRate).toFixed(2)}|${cleanText}`;
      try {
        let payload = this.neuralBufferCache.get(cacheKey);
        if (!payload) {
          const res = await apiClient.post('/tts/synthesize', {
            text: cleanText,
            persona,
            speed: this.speechRate,
          });
          payload = res?.data?.data;
          if (payload?.audioBase64) {
            this.neuralBufferCache.set(cacheKey, payload);
          }
        }

        if (payload?.audioBase64 && this.audioCtx) {
          if (this.audioCtx.state === 'suspended') {
            await this.audioCtx.resume();
          }
          const binaryStr = window.atob(payload.audioBase64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i += 1) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const decoded = await this.audioCtx.decodeAudioData(bytes.buffer.slice(0));
          this.cancelSpeech();
          const source = this.audioCtx.createBufferSource();
          const gainNode = this.audioCtx.createGain();
          gainNode.gain.value = this.speechVolume;
          source.buffer = decoded;
          source.connect(gainNode);
          gainNode.connect(this.audioCtx.destination);
          this.activeNeuralSource = source;
          source.onended = () => {
            this.activeNeuralSource = null;
            if (onEnd) onEnd();
          };
          source.start(0);
          this.recordSpeechLog({
            timestamp: Date.now(),
            state: 'VOICE_LAB',
            source: 'groq_orpheus',
            priority: 'normal',
            engine: 'groq_orpheus',
            persona,
            muted: false,
            text: cleanText,
          });
          return {
            provider: 'groq_orpheus',
            fallback: false,
            cached: Boolean(payload.cached),
            voice: payload.voice,
          };
        }
      } catch {
        // Fall through to local Natural voice
      }
    }

    this.speak(cleanText, {
      state: 'VOICE_LAB',
      source: engine,
      voiceOverride,
      onEnd,
    });

    const chosenVoice = voiceOverride || this.selectedVoice || this.getBestHumanVoice('en');
    return {
      provider: engine,
      fallback: engine === 'groq_orpheus',
      voice: chosenVoice?.name || 'System Natural Voice',
    };
  }

  cancelSpeech() {
    this.utteranceSeq += 1;
    this.speechQueue = [];
    this.isSpeakingActive = false;
    this.activeUtteranceMeta = null;
    if (this.activeNeuralSource) {
      try {
        this.activeNeuralSource.stop();
      } catch {
        // ignore
      }
      this.activeNeuralSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.onSpeechEnd) {
      this.onSpeechEnd();
    }
  }

  // ── WebAudio Synthesizer Methods ──

  playCueBeep(beepType) {
    switch (beepType) {
      case 'softTick':
        this.playTick();
        break;
      case 'countdownBeep':
        this.playCountdownPip();
        break;
      case 'goChime':
        this.playGoChime();
        break;
      case 'completionTone':
        this.playCompletionTone();
        break;
      case 'emergencyTone':
        this.playEmergencyTone();
        break;
      default:
        break;
    }
  }

  playTone(freq, durationSec = 0.05, type = 'sine', gainVal = 0.15) {
    if (!this.beepsEnabled || !this.audioCtx) return;

    try {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);

      gain.gain.setValueAtTime(Math.max(0.001, gainVal * this.speechVolume), this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + durationSec);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + durationSec);
    } catch (err) {
      console.warn('Tone playback failed:', err);
    }
  }

  playTick() {
    this.playTone(WORKOUT_VOICE_CONFIG.frequencies.softTick, 0.03, 'sine', 0.08);
  }

  playCountdownPip() {
    this.playTone(WORKOUT_VOICE_CONFIG.frequencies.countdownBeep, 0.06, 'triangle', 0.15);
  }

  playGoChime() {
    this.playTone(WORKOUT_VOICE_CONFIG.frequencies.goChime, 0.18, 'triangle', 0.25);
  }

  playCompletionTone() {
    this.playTone(WORKOUT_VOICE_CONFIG.frequencies.completionTone, 0.12, 'sine', 0.2);
    setTimeout(() => {
      this.playTone(WORKOUT_VOICE_CONFIG.frequencies.completionTone * 1.25, 0.2, 'sine', 0.2);
    }, 120);
  }

  playEmergencyTone() {
    this.playTone(WORKOUT_VOICE_CONFIG.frequencies.emergencyTone, 0.25, 'sine', 0.2);
  }

  // ── Screen Wake Lock API ──

  async acquireWakeLock() {
    this.wakeLockDesired = true;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    try {
      this.wakeLockSentinel = await navigator.wakeLock.request('screen');
      this.wakeLockSentinel.addEventListener('release', () => {
        this.wakeLockSentinel = null;
      });

      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
    } catch (err) {
      console.warn('Wake Lock request error:', err);
    }
  }

  handleVisibilityChange = async () => {
    if (
      this.wakeLockDesired &&
      !this.wakeLockSentinel &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible'
    ) {
      try {
        this.wakeLockSentinel = await navigator.wakeLock.request('screen');
        this.wakeLockSentinel.addEventListener('release', () => {
          this.wakeLockSentinel = null;
        });
      } catch (err) {
        console.warn('Wake Lock re-acquire failed:', err);
      }
    }
  };

  async releaseWakeLock() {
    this.wakeLockDesired = false;
    if (this.wakeLockSentinel) {
      try {
        await this.wakeLockSentinel.release();
        this.wakeLockSentinel = null;
      } catch (err) {
        console.warn('Wake Lock release error:', err);
      }
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  destroy() {
    this.cancelSpeech();
    this.releaseWakeLock();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
  }
}

export const voiceAudioService = new VoiceAudioService();
export default voiceAudioService;
