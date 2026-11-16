/**
 * voiceAudioService.js
 * Hardware audio synthesis, speech cancellation, WebAudio fallback,
 * and Screen Wake Lock API manager for hands-free workout sessions.
 */

import { WORKOUT_VOICE_CONFIG } from '../config/workoutVoiceConfig.js';

class VoiceAudioService {
  constructor() {
    this.audioCtx = null;
    this.selectedVoice = null;
    this.voiceEnabled =
      typeof window === 'undefined'
        ? WORKOUT_VOICE_CONFIG.defaults.voiceEnabled
        : window.localStorage?.getItem('bf_voice_enabled') !== 'false';
    this.speechRate = WORKOUT_VOICE_CONFIG.defaults.speechRate;
    this.speechPitch = WORKOUT_VOICE_CONFIG.defaults.speechPitch;
    this.speechVolume = WORKOUT_VOICE_CONFIG.defaults.speechVolume;
    this.repByRepVoice = WORKOUT_VOICE_CONFIG.defaults.repByRepVoice;
    this.beepsEnabled = WORKOUT_VOICE_CONFIG.defaults.beepsEnabled;
    this.wakeLockSentinel = null;
    this.isAudioUnlocked = false;

    // Callbacks for UI sync
    this.onSpeechStart = null;
    this.onSpeechEnd = null;

    // Initialize WebAudio context lazily
    this.initAudioContext();
  }

  initAudioContext() {
    if (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
    }
  }

  /**
   * Unlocks both WebAudio context and SpeechSynthesis with user gesture
   */
  async unlockAudio() {
    if (this.isAudioUnlocked) return;

    try {
      // 1. Resume WebAudio context
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      // 2. Unlock SpeechSynthesis with empty silent utterance
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const silentUtterance = new SpeechSynthesisUtterance(' ');
        silentUtterance.volume = 0.01;
        silentUtterance.rate = 2.0;
        window.speechSynthesis.speak(silentUtterance);
      }

      // 3. Acquire screen wake lock
      await this.acquireWakeLock();

      this.isAudioUnlocked = true;
    } catch (err) {
      console.warn('Audio unlock warning:', err);
    }
  }

  /**
   * Retrieves list of available SpeechSynthesis voices
   */
  getAvailableVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return [];
    }
    const voices = window.speechSynthesis.getVoices();
    // Sort English and high-quality voices to top
    return voices.sort((a, b) => {
      const aEn = a.lang.startsWith('en') ? 1 : 0;
      const bEn = b.lang.startsWith('en') ? 1 : 0;
      return bEn - aEn;
    });
  }

  setVoice(voice) {
    this.selectedVoice = voice;
  }

  isSpeechSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  setVoiceEnabled(enabled) {
    this.voiceEnabled = Boolean(enabled);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('bf_voice_enabled', this.voiceEnabled ? 'true' : 'false');
    }
    if (!this.voiceEnabled) {
      this.cancelSpeech();
    }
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

  setSpeechParams({ rate, pitch, volume, repByRepVoice, beepsEnabled }) {
    if (rate !== undefined) this.speechRate = rate;
    if (pitch !== undefined) this.speechPitch = pitch;
    if (volume !== undefined) this.speechVolume = volume;
    if (repByRepVoice !== undefined) this.repByRepVoice = repByRepVoice;
    if (beepsEnabled !== undefined) this.beepsEnabled = beepsEnabled;
  }

  /**
   * Speaks line using SpeechSynthesis with stale speech cancellation
   */
  speak(text, { priority = 'normal', muted = false, onEnd = null } = {}) {
    if (!text || typeof window === 'undefined') return;

    if (this.onSpeechStart) {
      this.onSpeechStart(text);
    }

    if (muted || !this.voiceEnabled) {
      if (onEnd) setTimeout(onEnd, 350);
      return;
    }

    if (!this.isSpeechSupported()) {
      // Fallback: WebAudio tone + onEnd
      this.playTick();
      if (onEnd) setTimeout(onEnd, 500);
      return;
    }

    try {
      // NON-NEGOTIABLE: Cancel stale speech so speech never piles up
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      if (this.selectedVoice) {
        try {
          utterance.voice = this.selectedVoice;
        } catch {
          // Ignore non-native or disconnected voice handle so speech never aborts
        }
      }
      utterance.rate = this.speechRate;
      utterance.pitch = this.speechPitch;
      utterance.volume = this.speechVolume;

      utterance.onend = () => {
        if (this.onSpeechEnd) this.onSpeechEnd();
        if (onEnd) onEnd();
      };

      utterance.onerror = (e) => {
        console.warn('SpeechSynthesis error:', e);
        if (this.onSpeechEnd) this.onSpeechEnd();
        if (onEnd) onEnd();
      };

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

      gain.gain.setValueAtTime(gainVal * this.speechVolume, this.audioCtx.currentTime);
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

  // ── Screen Wake Lock API ──

  async acquireWakeLock() {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }

    try {
      this.wakeLockSentinel = await navigator.wakeLock.request('screen');
      this.wakeLockSentinel.addEventListener('release', () => {
        this.wakeLockSentinel = null;
      });

      // Handle visibility changes to re-acquire lock if tab was minimized and returned
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
      }
    } catch (err) {
      console.warn('Wake Lock request error:', err);
    }
  }

  handleVisibilityChange = async () => {
    if (this.wakeLockSentinel !== null && typeof document !== 'undefined' && document.visibilityState === 'visible') {
      try {
        this.wakeLockSentinel = await navigator.wakeLock.request('screen');
      } catch (err) {
        console.warn('Wake Lock re-acquire failed:', err);
      }
    }
  };

  async releaseWakeLock() {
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
