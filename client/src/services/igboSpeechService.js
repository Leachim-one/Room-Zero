import api from '../api/axios';

const audioCache = new Map(); // cacheKey -> { blobUrl, source }
const inFlightRequests = new Map(); // cacheKey -> Promise<{ ok, blobUrl, source }>

let currentAudio = null;
let currentStateCb = null;

export function normalizeIgboText(text = '') {
  return String(text || '')
    .normalize('NFC')
    .trim()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
}

function getCacheKey(text, itemId) {
  return `${normalizeIgboText(text)}::${itemId || ''}`;
}

export function stopSpeaking() {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  if (currentStateCb) {
    currentStateCb({ status: 'idle' });
    currentStateCb = null;
  }
}

function findTrueIgboSpeechVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  return (
    voices.find((v) => {
      const lang = String(v.lang || '').toLowerCase();
      const name = String(v.name || '').toLowerCase();
      return (
        lang === 'ig' ||
        lang.startsWith('ig-') ||
        lang.startsWith('ig_') ||
        lang === 'ibo' ||
        name.includes('igbo')
      );
    }) || null
  );
}

function normalizeAudioEndpointUrl(rawAudioUrl = '') {
  const s = String(rawAudioUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('/api/v1/')) {
    return s.replace(/^\/api\/v1/, '');
  }
  return s;
}

async function resolveAudioBlob(text, { itemId = null } = {}) {
  const cleanText = normalizeIgboText(text);
  if (!cleanText) {
    return { ok: false, unavailable: true, error: 'Empty text' };
  }

  const key = getCacheKey(cleanText, itemId);
  if (audioCache.has(key)) {
    const cached = audioCache.get(key);
    return { ok: true, blobUrl: cached.blobUrl, source: cached.source, cached: true };
  }

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }

  const reqPromise = (async () => {
    try {
      const res = await api.post('/languages/igbo/speak', { text: cleanText, itemId });
      const data = res?.data?.data || {};
      if (data.ok && data.audioUrl) {
        const endpoint = normalizeAudioEndpointUrl(data.audioUrl);
        let blobResp;
        if (endpoint.startsWith('/uploads/')) {
          const baseOrigin = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/api\/v1\/?$/, '');
          const fetched = await fetch(`${baseOrigin}${endpoint}`, { credentials: 'include' });
          if (!fetched.ok) throw new Error('Audio stream fetch failed');
          blobResp = await fetched.blob();
        } else {
          const ax = await api.get(endpoint, { responseType: 'blob' });
          blobResp = ax.data;
        }
        const blobUrl = URL.createObjectURL(blobResp);
        const entry = { blobUrl, source: data.source || 'soro-tts-ibo' };
        audioCache.set(key, entry);
        return { ok: true, ...entry, cached: Boolean(data.cached) };
      }
      return {
        ok: false,
        unavailable: true,
        error: data.reason || 'Server Igbo TTS unavailable',
      };
    } catch (err) {
      return {
        ok: false,
        unavailable: true,
        error: err.message || 'Igbo audio unavailable',
      };
    }
  })();

  inFlightRequests.set(key, reqPromise);
  try {
    return await reqPromise;
  } finally {
    inFlightRequests.delete(key);
  }
}

/**
 * Shared Igbo speech service (`speak(text, lang, options)`).
 * Fallback chain:
 *   1. Client memory cache -> Server native/dictionary/Lingua Libre/soro-tts-ibo
 *   2. Browser speechSynthesis ONLY if a true Igbo (`ig` / `ibo`) voice is installed
 *   3. Honest `{ ok: false, unavailable: true }` status for visible "Audio unavailable" UI
 */
export async function speak(text, lang = 'ig', options = {}) {
  const { speed = 1.0, itemId = null, onStateChange = null } = options || {};
  const cleanText = normalizeIgboText(text);
  if (!cleanText) {
    return { ok: false, unavailable: true, error: 'Nothing to pronounce' };
  }

  stopSpeaking();
  currentStateCb = typeof onStateChange === 'function' ? onStateChange : null;
  currentStateCb?.({ status: 'loading', speed });

  if (lang === 'ig' || lang === 'ibo' || lang === 'igbo') {
    const resolved = await resolveAudioBlob(cleanText, { itemId });
    if (resolved.ok && resolved.blobUrl) {
      return new Promise((resolve) => {
        const audio = new Audio(resolved.blobUrl);
        const safeRate = Number(speed) <= 0.85 ? 0.75 : Number(speed) || 1.0;
        audio.playbackRate = safeRate;
        // Crucial for tonal languages like Igbo: slow speed without shifting pitch downward!
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;

        currentAudio = audio;
        let finished = false;
        const finish = (payload) => {
          if (finished) return;
          finished = true;
          if (currentAudio === audio) currentAudio = null;
          currentStateCb?.(payload.ok ? { status: 'idle', source: resolved.source } : { status: 'error', error: payload.error });
          resolve(payload);
        };

        audio.onplaying = () => currentStateCb?.({ status: 'playing', speed: safeRate, source: resolved.source });
        audio.onended = () => finish({ ok: true, source: resolved.source, duration: audio.duration || 0 });
        audio.onerror = () => finish({ ok: false, unavailable: true, error: 'Audio playback failed' });

        audio
          .play()
          .then(() => {
            currentStateCb?.({ status: 'playing', speed: safeRate, source: resolved.source });
          })
          .catch((err) => {
            finish({ ok: false, unavailable: true, error: err?.message || 'Browser blocked playback' });
          });
      });
    }

    // Strict browser fallback ONLY if an actual Igbo voice exists
    const igboVoice = findTrueIgboSpeechVoice();
    if (igboVoice && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      return new Promise((resolve) => {
        const utt = new SpeechSynthesisUtterance(cleanText);
        utt.lang = igboVoice.lang || 'ig-NG';
        utt.voice = igboVoice;
        utt.rate = Number(speed) <= 0.85 ? 0.75 : 1.0;
        currentStateCb?.({ status: 'playing', speed: utt.rate, source: 'browser_igbo_voice' });
        utt.onend = () => {
          currentStateCb?.({ status: 'idle', source: 'browser_igbo_voice' });
          resolve({ ok: true, source: 'browser_igbo_voice' });
        };
        utt.onerror = () => {
          currentStateCb?.({ status: 'error', error: 'Audio unavailable' });
          resolve({ ok: false, unavailable: true, error: 'Audio unavailable' });
        };
        window.speechSynthesis.speak(utt);
      });
    }

    const errMsg = resolved.error || 'Audio unavailable';
    currentStateCb?.({ status: 'error', error: errMsg });
    return { ok: false, unavailable: true, error: errMsg };
  }

  return { ok: false, unavailable: true, error: `Unsupported language: ${lang}` };
}

export default {
  speak,
  stopSpeaking,
  normalizeIgboText,
};
