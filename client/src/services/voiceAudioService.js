/**
 * voiceAudioService.js
 * Hardware audio synthesis, speech cancellation, persisted guided voice settings,
 * WebAudio fallback tones, dev/test speech log, and Screen Wake Lock API manager.
 */

import { DEFAULT_GUIDED_SETTINGS, WORKOUT_VOICE_CONFIG } from '../config/workoutVoiceConfig.js';
import { sanitizeSpeechText } from '../utils/speechFormatter.js';

const SETTINGS_STORAGE_KEY = 'bf_guided_settings_v1';
const VOICE_ENABLED_KEY = 'bf_voice_enabled';
const MAX_SPEECH_LOG = 300;

class VoiceAudioService {
  constructor() {
    this.audioCtx = null;
    this.selectedVoice = null;
    this.wakeLockSentinel = null;
    this.wakeLockDesired = false;
    this.isAudioUnlocked = false;
    this.lastRealSpeakTs = 0;
    this.speechLog = [];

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
    if (partial.speechRate !== undefined) this.speechRate = Number(partial.speechRate);
    if (partial.speechPitch !== undefined) this.speechPitch = Number(partial.speechPitch);
    if (partial.speechVolume !== undefined) this.speechVolume = Number(partial.speechVolume);
    if (partial.repByRepVoice !== undefined) this.repByRepVoice = Boolean(partial.repByRepVoice);
    if (partial.beepsEnabled !== undefined) this.beepsEnabled = Boolean(partial.beepsEnabled);
    if (partial.selectedVoiceURI !== undefined) {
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
      if (this.settings.selectedVoiceURI && !this.selectedVoice) {
        this.applySelectedVoiceURI(this.settings.selectedVoiceURI);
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
      this.selectedVoice = null;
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

      // Only prime speechSynthesis if no real utterance was recently queued/speaking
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

  getAvailableVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return [];
    }
    const voices = window.speechSynthesis.getVoices() || [];
    return [...voices].sort((a, b) => {
      const aEn = a.lang?.startsWith('en') ? 1 : 0;
      const bEn = b.lang?.startsWith('en') ? 1 : 0;
      return bEn - aEn;
    });
  }

  setVoice(voice) {
    this.selectedVoice = voice || null;
    this.updateSettings({ selectedVoiceURI: voice?.voiceURI || '' });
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

  setSpeechParams({ rate, pitch, volume, repByRepVoice, beepsEnabled } = {}) {
    const partial = {};
    if (rate !== undefined) partial.speechRate = rate;
    if (pitch !== undefined) partial.speechPitch = pitch;
    if (volume !== undefined) partial.speechVolume = volume;
    if (repByRepVoice !== undefined) partial.repByRepVoice = repByRepVoice;
    if (beepsEnabled !== undefined) partial.beepsEnabled = beepsEnabled;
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
   * Speaks sanitized Golden Script text using SpeechSynthesis with stale speech cancellation.
   */
  speak(text, { priority = 'normal', muted = false, onEnd = null, state = 'ACTIVE', source = 'voice' } = {}) {
    if (!text) return;
    const cleanText = sanitizeSpeechText(text);
    if (!cleanText) return;

    this.lastRealSpeakTs = Date.now();
    this.recordSpeechLog({
      timestamp: this.lastRealSpeakTs,
      state,
      source,
      priority,
      muted: Boolean(muted || !this.voiceEnabled),
      text: cleanText,
    });

    if (typeof window === 'undefined') {
      if (onEnd) onEnd();
      return;
    }

    if (this.onSpeechStart) {
      this.onSpeechStart(cleanText);
    }

    if (muted || !this.voiceEnabled) {
      if (onEnd) setTimeout(onEnd, 200);
      return;
    }

    if (!this.isSpeechSupported()) {
      this.playTick();
      if (onEnd) setTimeout(onEnd, 350);
      return;
    }

    try {
      // Cancel stale speech before new line so utterances never backlog across cues
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(cleanText);
      if (this.selectedVoice) {
        try {
          utterance.voice = this.selectedVoice;
        } catch {
          // Ignore non-native voice handle
        }
      }
      utterance.rate = this.speechRate;
      utterance.pitch = this.speechPitch;
      utterance.volume = this.speechVolume;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        if (this.onSpeechEnd) this.onSpeechEnd();
        if (onEnd) onEnd();
      };

      const safetyTimer = onEnd ? setTimeout(finish, 8000) : null;

      utterance.onend = finish;
      utterance.onerror = finish;

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('Speech synthesis execution failed, falling back:', err);
      if (onEnd) onEnd();
    }
  }

  cancelSpeech() {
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
