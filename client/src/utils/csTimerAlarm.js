/**
 * csTimerAlarm.js
 * Reliable background-tab WebAudio alarm + Browser/ServiceWorker notifications + persisted timer math.
 */

export const TIMER_STORAGE_KEY = 'r0_cs_active_timer_v1';

export function playTimerAlarmChime(kind = 'learn_done') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs =
      kind === 'build_done'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'test'
        ? [587.33, 880.0]
        : [440, 554.37, 659.25];

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.45);
    });
    return true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermissionSafe() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function dispatchBackgroundNotification({ title, body, tag = 'r0-cs-timer' }) {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { delivered: false, channel: 'none' };
  }
  if (Notification.permission !== 'granted') {
    return { delivered: false, channel: Notification.permission };
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: '/icons/icon-192.png',
          requireInteraction: true,
        });
        return { delivered: true, channel: 'service_worker' };
      }
      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CS_TIMER_ALARM',
          title,
          body,
          tag,
        });
        return { delivered: true, channel: 'sw_message' };
      }
    }
  } catch {
    // fallback below
  }

  try {
    new Notification(title, { body, tag, icon: '/icons/icon-192.png' });
    return { delivered: true, channel: 'notification_api' };
  } catch {
    return { delivered: false, channel: 'error' };
  }
}

export function loadPersistedTimer() {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.startedAtMs || !parsed.targetDurationSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedTimer(timer) {
  try {
    if (!timer) {
      localStorage.removeItem(TIMER_STORAGE_KEY);
      return;
    }
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // ignore storage errors
  }
}

export function clearPersistedTimer() {
  try {
    localStorage.removeItem(TIMER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function computeTimerClock(timer, nowMs = Date.now()) {
  if (!timer) return { elapsedSec: 0, remainingSec: 0, progressPct: 0, expired: false };
  const refNow = timer.status === 'paused' && timer.pausedAtMs ? timer.pausedAtMs : nowMs;
  const elapsedMs = Math.max(0, refNow - timer.startedAtMs - (timer.pausedAccumMs || 0));
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const target = Math.max(1, Number(timer.targetDurationSec || 3600));
  const remainingSec = Math.max(0, target - elapsedSec);
  const progressPct = Math.min(100, Math.round((elapsedSec / target) * 100));
  return {
    elapsedSec,
    remainingSec,
    progressPct,
    expired: remainingSec === 0 && timer.status === 'running',
  };
}

export function formatMMSS(totalSeconds = 0) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Spawns a tiny background Web Worker tick loop so background-tab timer checks avoid 1-min throttling.
 */
export function createBackgroundTickWorker(onTick) {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    const id = window.setInterval(onTick, 1000);
    return () => window.clearInterval(id);
  }
  try {
    const workerCode = `let iv=setInterval(()=>self.postMessage('tick'),1000);self.onmessage=(e)=>{if(e.data==='stop'){clearInterval(iv);}};`;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = onTick;
    return () => {
      worker.postMessage('stop');
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = window.setInterval(onTick, 1000);
    return () => window.clearInterval(id);
  }
}
