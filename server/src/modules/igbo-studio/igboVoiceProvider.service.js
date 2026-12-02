import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { safeFetch } from '../security/safeFetch.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_ROOT = path.resolve(__dirname, '../../../private_storage/igbo_audio');
const CACHE_DIR = path.join(STORAGE_ROOT, 'cache');
const NATIVE_DIR = path.join(STORAGE_ROOT, 'native');

const GEMINI_ALLOW_HOSTS = ['generativelanguage.googleapis.com'];

let lastGeminiCallAt = 0;
const MIN_GEMINI_INTERVAL_MS = 1000;

async function ensureDirs() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(NATIVE_DIR, { recursive: true });
}

export function getIgboAudioStoragePaths() {
  return { STORAGE_ROOT, CACHE_DIR, NATIVE_DIR };
}

export function getVoiceProviderStatus() {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
  return {
    activeProvider: hasGemini ? 'gemini_speech' : 'native_and_client_fallback',
    geminiConfigured: hasGemini,
    nativeOverrideSupported: true,
    diskCacheEnabled: true,
    speedsSupported: [0.75, 1.0],
    honestNote: hasGemini
      ? 'Gemini Speech active with permanent per-item disk cache. Native speaker uploads always take priority.'
      : 'GEMINI_API_KEY is not set. Native speaker uploads play directly; items without native audio fall back cleanly to client playback & pitch-contour practice (browser TTS cannot reproduce Igbo tones accurately).',
  };
}

function buildCacheFilename(fingerprint, speed) {
  const safeSpeed = speed <= 0.85 ? 'slow' : 'normal';
  const cleanHash = String(fingerprint).replace(/[^a-f0-9]/gi, '').slice(0, 32);
  return `${cleanHash}_${safeSpeed}.wav`;
}

/**
 * Wrap raw 16-bit PCM (24kHz mono, Gemini TTS default) into a playable WAV buffer.
 */
function pcm16ToWavBuffer(pcmBuffer, sampleRate = 24000, channels = 1) {
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Swappable VoiceProvider interface:
 * Priority 1: Native speaker uploaded audio override (always wins!)
 * Priority 2: Disk-cached Gemini Speech audio (zero repeated API cost)
 * Priority 3: Live Gemini Speech call via SSRF-safe safeFetch (if GEMINI_API_KEY configured)
 * Priority 4: Honest client fallback (no fake synthesis claim)
 */
export async function resolveIgboVoice({
  text,
  fingerprint,
  speed = 1.0,
  nativeAudioFile = null,
  fetchImpl = safeFetch,
}) {
  await ensureDirs();

  // 1. Native speaker override ALWAYS takes priority
  if (nativeAudioFile) {
    const safeName = path.basename(nativeAudioFile);
    const fullPath = path.join(NATIVE_DIR, safeName);
    try {
      await fs.access(fullPath);
      return {
        status: 'ready',
        provider: 'native_speaker_upload',
        cached: true,
        audioUrl: `/api/v1/igbo-studio/voice/audio/native/${encodeURIComponent(safeName)}`,
        playbackRate: speed <= 0.85 ? 0.75 : 1.0,
        honestNote: 'Native speaker recording.',
      };
    } catch {
      // File missing; fall through cleanly
    }
  }

  // 2. Permanent per-item disk cache check
  const cacheFile = buildCacheFilename(fingerprint, speed);
  const cachePath = path.join(CACHE_DIR, cacheFile);
  try {
    await fs.access(cachePath);
    return {
      status: 'ready',
      provider: 'gemini_speech_cache',
      cached: true,
      audioUrl: `/api/v1/igbo-studio/voice/audio/cache/${encodeURIComponent(cacheFile)}`,
      playbackRate: 1.0,
      honestNote: 'Cached AI Igbo speech. Upload a native recording anytime to override.',
    };
  } catch {
    // Not cached yet
  }

  // 3. Gemini Speech API (if GEMINI_API_KEY is configured), otherwise open Igbo TTS chain (Lingua Libre / soro-tts-ibo)
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey.length < 10) {
    try {
      const { synthesizeOrResolveIgboSpeech } = await import('../igbo-speech/igboSpeech.service.js');
      const openRes = await synthesizeOrResolveIgboSpeech({ text });
      if (openRes?.ok && openRes.audioUrl) {
        return {
          status: 'ready',
          provider: openRes.source || 'soro-tts-ibo',
          cached: Boolean(openRes.cached),
          audioUrl: openRes.audioUrl,
          playbackRate: speed <= 0.85 ? 0.75 : 1.0,
          honestNote:
            openRes.source === 'lingua_libre_native' || openRes.source === 'igbo_api_native'
              ? 'Native Igbo speaker audio recording.'
              : 'Open neural Igbo TTS (Shinzmann/soro-tts-ibo, cached locally). Verify nuanced tones with a native speaker.',
        };
      }
    } catch {
      // Fall through cleanly to honest client fallback
    }
    return {
      status: 'fallback',
      provider: 'client_fallback',
      cached: false,
      audioUrl: null,
      playbackRate: speed <= 0.85 ? 0.75 : 1.0,
      reason: 'Open Igbo TTS temporarily unavailable',
      honestNote:
        'Upload Native Audio for real Igbo tones, or check browser speech support.',
    };
  }

  // Rate-limit guard
  const now = Date.now();
  const waitMs = MIN_GEMINI_INTERVAL_MS - (now - lastGeminiCallAt);
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  lastGeminiCallAt = Date.now();

  const model = process.env.GEMINI_SPEECH_MODEL || 'gemini-2.5-flash-preview-tts';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const speedInstruction =
    speed <= 0.85
      ? 'Speak slowly and clearly in Standard Igbo, carefully articulating every vowel and tone mark:'
      : 'Speak naturally and clearly in Standard Igbo, respecting the tone marks:';

  try {
    const resp = await fetchImpl(url, {
      method: 'POST',
      allowHosts: GEMINI_ALLOW_HOSTS,
      timeoutMs: 15000,
      maxBytes: 4 * 1024 * 1024,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${speedInstruction} ${text}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
        },
      }),
    });

    const parsed = JSON.parse(resp.body.toString('utf8'));
    const part = parsed?.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
    if (!part?.inlineData?.data) {
      throw new Error('Gemini response did not include audio inlineData');
    }

    const rawBytes = Buffer.from(part.inlineData.data, 'base64');
    const mime = String(part.inlineData.mimeType || '').toLowerCase();
    const audioBuffer = mime.includes('pcm') || mime.includes('l16') ? pcm16ToWavBuffer(rawBytes) : rawBytes;

    await fs.writeFile(cachePath, audioBuffer);
    return {
      status: 'ready',
      provider: 'gemini_speech',
      cached: false,
      cacheFile,
      audioUrl: `/api/v1/igbo-studio/voice/audio/cache/${encodeURIComponent(cacheFile)}`,
      playbackRate: 1.0,
      honestNote: 'AI-synthesized Igbo audio (cached permanently). Verify nuanced tones with a native speaker.',
    };
  } catch (err) {
    return {
      status: 'fallback',
      provider: 'client_fallback',
      cached: false,
      audioUrl: null,
      playbackRate: speed <= 0.85 ? 0.75 : 1.0,
      reason: `Gemini speech unavailable: ${err.message}`,
      honestNote: 'Fell back cleanly to client practice mode. You can also upload native speaker audio.',
    };
  }
}

export async function saveNativeIgboAudio({ buffer, originalExtension = '.webm', prefix = 'igbo' }) {
  await ensureDirs();
  const cleanExt = ['.webm', '.mp3', '.wav', '.ogg', '.m4a'].includes(originalExtension.toLowerCase())
    ? originalExtension.toLowerCase()
    : '.webm';
  const fileName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${cleanExt}`;
  const fullPath = path.join(NATIVE_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  return fileName;
}

/**
 * "Did I say it right?" pronunciation check.
 * Uses Gemini multimodal audio understanding if GEMINI_API_KEY is configured and audioBase64 is supplied;
 * otherwise returns an honest structured fallback guiding the user through pitch-contour + self-rating.
 */
export async function evaluateIgboPronunciation({
  targetIgbo,
  targetEnglish,
  audioBase64 = null,
  mimeType = 'audio/webm',
  fetchImpl = safeFetch,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const honestDisclaimer =
    'Tone evaluation on Igbo by AI is approximate — always trust a native speaker ear for subtle high/low/downstep tones.';

  if (!apiKey || apiKey.length < 10 || !audioBase64) {
    return {
      mode: 'self_compare_pitch',
      evaluatedByAi: false,
      score: null,
      feedback: !apiKey
        ? 'Gemini audio evaluation is not configured (GEMINI_API_KEY unset). Compare your recording with the reference audio and Pitch Contour chart below, then rate yourself 1–5 honestly.'
        : 'Record your attempt first to compare against the target phrase.',
      tips: [
        'Listen once at 0.75x slow speed and notice where pitch rises (acute á) and drops (grave à).',
        'Pay special attention to dotted vowels (ị, ọ, ụ) — they sit slightly lower/retracted than i, o, u.',
        'Compare your recorded Pitch Contour line against the target syllable pattern.',
      ],
      disclaimer: honestDisclaimer,
    };
  }

  const model = process.env.GEMINI_AUDIO_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const resp = await fetchImpl(url, {
      method: 'POST',
      allowHosts: GEMINI_ALLOW_HOSTS,
      timeoutMs: 18000,
      maxBytes: 2 * 1024 * 1024,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `The learner is practicing Standard Igbo. Target phrase: "${targetIgbo}" (meaning: "${targetEnglish}"). Listen to the attached audio and return strict JSON: {"clarity":"good|fair|needs_work","toneNotes":"short honest observation on high/low tone movement","vowelNotes":"short tip on dotted vowels ị/ọ/ụ","encouragement":"brief calm encouragement"}. Never claim 100% native precision.`,
              },
              {
                inlineData: {
                  mimeType: mimeType || 'audio/webm',
                  data: audioBase64,
                },
              },
            ],
          },
        ],
      }),
    });

    const parsed = JSON.parse(resp.body.toString('utf8'));
    const rawText = parsed?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const feedbackObj = jsonMatch ? JSON.parse(jsonMatch[0]) : null;

    return {
      mode: 'gemini_audio',
      evaluatedByAi: true,
      clarity: feedbackObj?.clarity || 'fair',
      feedback: feedbackObj?.toneNotes || rawText.slice(0, 280) || 'Attempt received.',
      tips: [feedbackObj?.vowelNotes, feedbackObj?.encouragement].filter(Boolean),
      disclaimer: honestDisclaimer,
    };
  } catch (err) {
    return {
      mode: 'self_compare_pitch',
      evaluatedByAi: false,
      score: null,
      feedback: `AI pronunciation check unavailable (${err.message}). Use the Listen-Record-Compare player and Pitch Contour chart below to self-rate.`,
      tips: ['Play reference at 0.75x slow speed, replay your voice immediately after, and rate 1–5.'],
      disclaimer: honestDisclaimer,
    };
  }
}
