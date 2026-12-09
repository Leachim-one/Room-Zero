import { geolocation, isNative } from '../../platform/index.js';

/**
 * Browser & Native-aware platform adapters for Cardio Live Route.
 * Uses Capacitor / Native Geolocation & Keep-Awake automatically on native shells.
 */

export function createBrowserCardioAdapter() {
  let wakeLockSentinel = null;
  let watchId = null;
  let nativeWatchHandle = null;

  async function requestWakeLock() {
    try {
      if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        return true;
      }
    } catch {
      // Unsupported or tab hidden
    }
    return false;
  }

  async function releaseWakeLock() {
    try {
      if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch {
      // Ignore release errors
    }
  }

  function startGeolocation(onFix, onError) {
    if (isNative()) {
      geolocation
        .watchPosition(
          (pos) => {
            onFix?.({
              lat: pos.coords?.latitude ?? pos.lat,
              lng: pos.coords?.longitude ?? pos.lng,
              accuracy: pos.coords?.accuracy ?? pos.accuracy ?? 15,
              heading: pos.coords?.heading ?? pos.heading ?? null,
              timestamp: pos.timestamp || Date.now(),
            });
          },
          (err) => onError?.(err),
          { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
        )
        .then((id) => {
          nativeWatchHandle = id;
        })
        .catch((err) => onError?.(err));
      return true;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError?.(new Error('Browser Geolocation is unavailable on this device.'));
      return false;
    }
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        onFix?.({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? 15,
          heading: pos.coords.heading,
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => onError?.(err),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 }
    );
    return true;
  }

  function stopGeolocation() {
    if (nativeWatchHandle !== null) {
      geolocation.clearWatch(nativeWatchHandle).catch(() => {});
      nativeWatchHandle = null;
    }
    if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
  }

  function speakCue(text) {
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis && text) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(String(text));
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Speech API optional
    }
  }

  function playDistanceAlarm() {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([250, 120, 250, 120, 400]);
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [880, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.18);
        osc.stop(ctx.currentTime + i * 0.18 + 0.17);
      });
    } catch {
      // Requires user gesture on mobile browsers
    }
  }

  return {
    requestWakeLock,
    releaseWakeLock,
    startGeolocation,
    stopGeolocation,
    speakCue,
    playDistanceAlarm,
  };
}
