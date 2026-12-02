import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { safeFetch } from '../security/safeFetch.js';
import { IgboItem } from '../../models/IgboItem.js';
import { aiGateway } from '../../services/aiGateway.service.js';
import { z } from 'zod';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IGBO_TTS_CACHE_DIR = path.resolve(__dirname, '../../../private_storage/igbo_audio/tts_cache');
export const IGBO_NATIVE_AUDIO_DIR = path.resolve(__dirname, '../../../private_storage/igbo_audio/native');
const WORKER_SCRIPT_PATH = path.join(__dirname, 'igboSpeechWorker.py');

function resolvePythonBin() {
  if (process.env.IGBO_PYTHON_BIN?.trim()) {
    return process.env.IGBO_PYTHON_BIN.trim();
  }
  const venvWin = path.resolve(__dirname, '../../../.igbo-venv/Scripts/python.exe');
  if (existsSync(venvWin)) return venvWin;
  const venvPosix = path.resolve(__dirname, '../../../.igbo-venv/bin/python');
  if (existsSync(venvPosix)) return venvPosix;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function resolveFfmpegBin() {
  if (process.env.FFMPEG_PATH?.trim() && existsSync(process.env.FFMPEG_PATH.trim())) {
    return process.env.FFMPEG_PATH.trim();
  }
  const rootFfmpeg = path.resolve(
    __dirname,
    '../../../../node_modules/ffmpeg-static',
    process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  );
  if (existsSync(rootFfmpeg)) return rootFfmpeg;
  return 'ffmpeg';
}

/**
 * Normalizes Igbo text in NFC Unicode, preserving every tone mark and sub-dot (ọ, ụ, ị, ṅ, á, à...).
 */
export function normalizeIgboNFC(text = '') {
  return String(text || '')
    .normalize('NFC')
    .trim()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
}

/**
 * Strips combining diacritics and sub-dots for tolerant phonetic comparison ONLY.
 * Never send stripped text to TTS!
 */
export function stripIgboDiacritics(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ị/g, 'i')
    .replace(/ọ/g, 'o')
    .replace(/ụ/g, 'u')
    .replace(/ṅ/g, 'n')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeIgboCacheKey(text = '') {
  const clean = normalizeIgboNFC(text);
  return crypto.createHash('sha256').update(clean, 'utf8').digest('hex').slice(0, 40);
}

/**
 * Extracts spoken phrase from Wikimedia Commons Lingua Libre filename:
 * e.g. "File:LL-Q33578 (ibo)-Celetex-Ụlọ.wav" -> "Ụlọ"
 * Rejects multi-word compounds when the user only requested a single word!
 */
export function extractLinguaLibreUtterance(commonsTitle = '') {
  const raw = String(commonsTitle || '').trim();
  const m = raw.match(/LL-Q33578\s*\(ibo\)-[^-]+-(.+)\.(wav|ogg|mp3|webm|flac)$/i);
  if (!m) return '';
  return normalizeIgboNFC(m[1].replace(/_/g, ' '));
}

export function isExactLinguaLibreMatch(queryText, commonsTitle) {
  const utterance = extractLinguaLibreUtterance(commonsTitle);
  if (!utterance) return false;
  return stripIgboDiacritics(utterance) === stripIgboDiacritics(queryText);
}

// ---------- Persistent Non-Blocking Python Worker Queue ----------

let workerProc = null;
let workerReadyPromise = null;
let workerReqSeq = 0;
let exitHookRegistered = false;
const pendingWorkerReqs = new Map();
const inFlightTts = new Map();

function ensureExitHook() {
  if (exitHookRegistered) return;
  exitHookRegistered = true;
  process.once('exit', () => {
    if (workerProc && !workerProc.killed) {
      try {
        workerProc.kill();
      } catch {
        // ignore
      }
    }
  });
}

function rejectAllPending(err) {
  for (const [id, pending] of pendingWorkerReqs.entries()) {
    clearTimeout(pending.timer);
    pending.reject(err);
    pendingWorkerReqs.delete(id);
  }
}

function ensureSpeechWorker() {
  if (workerProc && !workerProc.killed && workerReadyPromise) {
    return workerReadyPromise;
  }

  const pyBin = resolvePythonBin();
  workerReadyPromise = new Promise((resolve, reject) => {
    let settled = false;
    const child = spawn(pyBin, [WORKER_SCRIPT_PATH], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env: { ...process.env },
    });
    child.unref();
    child.stdin?.unref?.();
    child.stdout?.unref?.();
    child.stderr?.unref?.();
    ensureExitHook();
    workerProc = child;

    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      const trimmed = String(line || '').trim();
      if (!trimmed) return;
      let msg;
      try {
        msg = JSON.parse(trimmed);
      } catch {
        return;
      }
      if (msg.ready) {
        if (!settled) {
          settled = true;
          resolve(child);
        }
        return;
      }
      const id = msg.id;
      if (id && pendingWorkerReqs.has(id)) {
        const pending = pendingWorkerReqs.get(id);
        clearTimeout(pending.timer);
        pendingWorkerReqs.delete(id);
        pending.resolve(msg);
      }
    });

    child.stderr.on('data', (chunk) => {
      const s = String(chunk || '').trim();
      if (s && process.env.DEBUG_IGBO_SPEECH === '1') {
        console.warn('[IgboSpeechWorker stderr]', s);
      }
    });

    child.on('error', (err) => {
      workerProc = null;
      workerReadyPromise = null;
      if (!settled) {
        settled = true;
        reject(err);
      }
      rejectAllPending(err);
    });

    child.on('exit', (code) => {
      workerProc = null;
      workerReadyPromise = null;
      const err = new Error(`IgboSpeechWorker exited (${code ?? 'unknown'})`);
      if (!settled) {
        settled = true;
        reject(err);
      }
      rejectAllPending(err);
    });

    setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('IgboSpeechWorker startup timed out'));
      }
    }, 25000).unref();
  });

  return workerReadyPromise;
}

async function callSpeechWorker(payload, timeoutMs = 120000) {
  const child = await ensureSpeechWorker();
  const id = `req_${++workerReqSeq}`;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingWorkerReqs.delete(id);
      reject(new Error(`Igbo speech worker timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    timer.unref?.();

    pendingWorkerReqs.set(id, { resolve, reject, timer });
    try {
      child.stdin.write(`${JSON.stringify({ id, ...payload })}\n`);
    } catch (err) {
      clearTimeout(timer);
      pendingWorkerReqs.delete(id);
      reject(err);
    }
  });
}

export async function shutdownIgboSpeechWorker() {
  const proc = workerProc;
  workerProc = null;
  workerReadyPromise = null;
  rejectAllPending(new Error('Worker shut down'));
  if (proc && !proc.killed) {
    try {
      proc.stdin.end();
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }
}

// ---------- External Dictionary / Human Audio Fetchers ----------

async function fetchIgboApiWordAudio(text, fetchImpl = safeFetch) {
  const apiKey = process.env.IGBO_API_KEY?.trim();
  if (!apiKey) return null;
  const wordCount = normalizeIgboNFC(text).split(/\s+/).filter(Boolean).length;
  if (wordCount > 2) return null;

  try {
    const cleanQ = stripIgboDiacritics(text);
    const url = `https://igboapi.com/api/v1/words?keyword=${encodeURIComponent(cleanQ)}&dialects=false&examples=false`;
    const resp = await fetchImpl(url, {
      allowHosts: ['igboapi.com'],
      timeoutMs: 4500,
      maxBytes: 512 * 1024,
      headers: { 'X-API-Key': apiKey },
    });
    if (!resp.ok) return null;
    const rows = resp.json();
    const list = Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : [];
    const targetNorm = stripIgboDiacritics(text);
    const match = list.find((w) => w?.pronunciation && stripIgboDiacritics(w.word || '') === targetNorm);
    if (!match?.pronunciation) return null;

    const audioResp = await fetchImpl(match.pronunciation, {
      timeoutMs: 6000,
      maxBytes: 2 * 1024 * 1024,
    });
    if (!audioResp.ok || !audioResp.buffer?.length) return null;
    const ext = match.pronunciation.toLowerCase().includes('.mp3') ? '.mp3' : '.wav';
    return {
      buffer: audioResp.buffer,
      ext,
      source: 'igbo_api_native',
    };
  } catch {
    return null;
  }
}

async function fetchLinguaLibreNativeAudio(text, fetchImpl = safeFetch) {
  const wordCount = normalizeIgboNFC(text).split(/\s+/).filter(Boolean).length;
  if (wordCount > 5) return null;

  try {
    const searchToken = stripIgboDiacritics(text);
    if (!searchToken || searchToken.length < 2) return null;
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      `intitle:"LL-Q33578 (ibo)" "${searchToken}"`
    )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime&format=json`;

    const resp = await fetchImpl(apiUrl, {
      allowHosts: ['commons.wikimedia.org'],
      timeoutMs: 3500,
      maxBytes: 512 * 1024,
      headers: { 'User-Agent': 'RoomZeroApp/1.0 (https://localhost; Igbo-language-learning)' },
    });
    if (!resp.ok) return null;
    const json = resp.json();
    const pages = Object.values(json?.query?.pages || {});
    const exactPage = pages.find((p) => isExactLinguaLibreMatch(text, p?.title || ''));
    const audioUrl = exactPage?.imageinfo?.[0]?.url;
    if (!audioUrl) return null;

    const audioResp = await fetchImpl(audioUrl, {
      allowHosts: ['upload.wikimedia.org', 'commons.wikimedia.org'],
      timeoutMs: 5000,
      maxBytes: 3 * 1024 * 1024,
    });
    if (!audioResp.ok || !audioResp.buffer?.length) return null;
    const ext = audioUrl.toLowerCase().includes('.ogg')
      ? '.ogg'
      : audioUrl.toLowerCase().includes('.mp3')
      ? '.mp3'
      : '.wav';
    return {
      buffer: audioResp.buffer,
      ext,
      source: 'lingua_libre_native',
    };
  } catch {
    return null;
  }
}

async function findCachedAudioFile(cacheKey) {
  await fs.mkdir(IGBO_TTS_CACHE_DIR, { recursive: true });
  for (const ext of ['.wav', '.mp3', '.ogg']) {
    const p = path.join(IGBO_TTS_CACHE_DIR, `${cacheKey}${ext}`);
    try {
      const st = await fs.stat(p);
      if (st.size > 128) {
        return { filePath: p, ext };
      }
    } catch {
      // miss
    }
  }
  return null;
}

export async function getCachedIgboAudioByKey(cacheKey) {
  const cleanKey = String(cacheKey || '').replace(/[^a-f0-9]/gi, '').slice(0, 48);
  if (!cleanKey) return null;
  return findCachedAudioFile(cleanKey);
}

/**
 * Shared server-side Igbo TTS resolver used everywhere audio plays.
 * Fallback chain:
 *   1. Native uploaded speaker recording (if itemId has audioUrl/native file)
 *   2. Disk cache (SHA-256 of diacritic-preserving NFC text)
 *   3. Igbo API native speaker word pronunciation (if IGBO_API_KEY configured)
 *   4. Lingua Libre CC-BY-SA-4.0 exact Igbo speaker recording on Wikimedia Commons
 *   5. Local non-blocking Neural Igbo VITS TTS (Shinzmann/soro-tts-ibo)
 */
export async function synthesizeOrResolveIgboSpeech({
  text = '',
  itemId = null,
  fetchImpl = safeFetch,
  disableRemoteLookup = false,
} = {}) {
  const cleanText = normalizeIgboNFC(text);
  if (!cleanText) {
    return { ok: false, reason: 'Empty Igbo text cannot be synthesized.' };
  }

  // 1. Check item native uploaded audio first if itemId supplied
  if (itemId) {
    try {
      const item = await IgboItem.findById(itemId).select('audioUrl').lean();
      if (item?.audioUrl && item.audioUrl.startsWith('/')) {
        return {
          ok: true,
          text: cleanText,
          audioUrl: item.audioUrl,
          source: 'native_item_audio',
          cached: true,
        };
      }
    } catch {
      // non-fatal
    }
  }

  const cacheKey = computeIgboCacheKey(cleanText);
  const existing = await findCachedAudioFile(cacheKey);
  if (existing) {
    return {
      ok: true,
      text: cleanText,
      cacheKey,
      audioUrl: `/api/v1/languages/igbo/audio/${cacheKey}`,
      source: 'disk_cache',
      cached: true,
    };
  }

  if (inFlightTts.has(cacheKey)) {
    return inFlightTts.get(cacheKey);
  }

  const task = (async () => {
    await fs.mkdir(IGBO_TTS_CACHE_DIR, { recursive: true });

    if (!disableRemoteLookup) {
      // 3. Igbo API native audio (if key configured)
      const igboApiHit = await fetchIgboApiWordAudio(cleanText, fetchImpl);
      if (igboApiHit?.buffer) {
        const dest = path.join(IGBO_TTS_CACHE_DIR, `${cacheKey}${igboApiHit.ext}`);
        await fs.writeFile(dest, igboApiHit.buffer);
        return {
          ok: true,
          text: cleanText,
          cacheKey,
          audioUrl: `/api/v1/languages/igbo/audio/${cacheKey}`,
          source: igboApiHit.source,
          cached: false,
        };
      }

      // 4. Lingua Libre human native speaker recording (exact utterance match only)
      const linguaHit = await fetchLinguaLibreNativeAudio(cleanText, fetchImpl);
      if (linguaHit?.buffer) {
        const dest = path.join(IGBO_TTS_CACHE_DIR, `${cacheKey}${linguaHit.ext}`);
        await fs.writeFile(dest, linguaHit.buffer);
        return {
          ok: true,
          text: cleanText,
          cacheKey,
          audioUrl: `/api/v1/languages/igbo/audio/${cacheKey}`,
          source: linguaHit.source,
          cached: false,
        };
      }
    }

    // 5. Local Neural Igbo VITS TTS (Shinzmann/soro-tts-ibo)
    const wavPath = path.join(IGBO_TTS_CACHE_DIR, `${cacheKey}.wav`);
    try {
      const workerRes = await callSpeechWorker(
        { op: 'tts', text: cleanText, outputPath: wavPath },
        120000
      );
      if (workerRes?.ok) {
        return {
          ok: true,
          text: cleanText,
          cacheKey,
          audioUrl: `/api/v1/languages/igbo/audio/${cacheKey}`,
          source: 'soro-tts-ibo',
          durationSec: workerRes.durationSec || null,
          cached: false,
        };
      }
      return {
        ok: false,
        text: cleanText,
        fallback: 'browser_if_igbo_voice',
        reason: workerRes?.error || 'Igbo TTS synthesis failed.',
      };
    } catch (err) {
      return {
        ok: false,
        text: cleanText,
        fallback: 'browser_if_igbo_voice',
        reason: err.message || 'Igbo TTS worker unavailable.',
      };
    }
  })();

  inFlightTts.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightTts.delete(cacheKey);
  }
}

// ---------- Audio Conversion + Igbo ASR & Pronunciation Grading ----------

async function convertAudioBufferToWav16k(audioBuffer, extHint = '.webm') {
  const tmpId = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const safeExt = /^\.[a-z0-9]{2,5}$/i.test(extHint) ? extHint.toLowerCase() : '.webm';
  const inPath = path.join(os.tmpdir(), `rz_igbo_in_${tmpId}${safeExt}`);
  const outPath = path.join(os.tmpdir(), `rz_igbo_out_${tmpId}.wav`);

  await fs.writeFile(inPath, audioBuffer);
  try {
    const ffmpegBin = resolveFfmpegBin();
    await execFileAsync(
      ffmpegBin,
      ['-y', '-i', inPath, '-ac', '1', '-ar', '16000', '-f', 'wav', '-acodec', 'pcm_s16le', outPath],
      { timeout: 15000, windowsHide: true }
    );
    const wavBuf = await fs.readFile(outPath);
    return { outPath, inPath, wavBuf };
  } catch (err) {
    await fs.unlink(inPath).catch(() => {});
    await fs.unlink(outPath).catch(() => {});
    throw new Error(`Audio conversion failed: ${err.message}`);
  }
}

function charSimilarity(a = '', b = '') {
  const s = stripIgboDiacritics(a);
  const t = stripIgboDiacritics(b);
  if (!s && !t) return 1;
  if (!s || !t) return 0;
  if (s === t) return 1;

  const dp = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const tmp = dp[j];
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  const dist = dp[t.length];
  return Math.max(0, 1 - dist / Math.max(s.length, t.length));
}

/**
 * Compares Igbo ASR transcript with target phrase forgivingly, honoring sub-dot & sound cues.
 */
export function compareIgboTranscriptToTarget(transcript = '', targetIgbo = '') {
  const cleanTarget = normalizeIgboNFC(targetIgbo);
  const cleanTranscript = normalizeIgboNFC(transcript);
  const targetTokens = cleanTarget.split(/\s+/).filter(Boolean);
  const heardTokens = cleanTranscript.split(/\s+/).filter(Boolean);

  if (!cleanTranscript) {
    return {
      approximateScore: 0,
      passed: false,
      wordResults: targetTokens.map((w) => ({
        target: w,
        heard: '',
        status: 'missing',
      })),
      offSounds: [],
      tips: ['No clear Igbo speech was detected. Try holding your mic closer and speaking slowly.'],
    };
  }

  const wordResults = targetTokens.map((tWord, idx) => {
    const tBase = stripIgboDiacritics(tWord);
    // Search small window around expected position to forgive ASR splitting/merging
    let bestToken = '';
    let bestSim = 0;
    const start = Math.max(0, idx - 1);
    const end = Math.min(heardTokens.length - 1, idx + 2);
    for (let j = start; j <= end; j += 1) {
      const sim = charSimilarity(tWord, heardTokens[j]);
      if (sim > bestSim) {
        bestSim = sim;
        bestToken = heardTokens[j];
      }
    }
    if (bestSim < 0.45) {
      for (const hw of heardTokens) {
        const sim = charSimilarity(tWord, hw);
        if (sim > bestSim) {
          bestSim = sim;
          bestToken = hw;
        }
      }
    }

    let status = 'off';
    if (bestSim >= 0.99 && normalizeIgboNFC(bestToken).toLowerCase() === normalizeIgboNFC(tWord).toLowerCase()) {
      status = 'exact';
    } else if (bestSim >= 0.85) {
      status = 'close';
    } else if (bestSim >= 0.52) {
      status = 'partial';
    }

    return {
      target: tWord,
      heard: bestToken,
      similarity: Math.round(bestSim * 100),
      status,
      hasSubDots: /[ịọụṅỊỌỤṄ]/.test(tWord),
      baseTarget: tBase,
    };
  });

  const wholeSim = charSimilarity(cleanTranscript, cleanTarget);
  const avgWordSim =
    wordResults.length > 0
      ? wordResults.reduce((acc, w) => acc + (w.similarity || 0) / 100, 0) / wordResults.length
      : wholeSim;

  // Generous blending: Igbo ASR (~42% WER on FLEURS) can drop diacritics or split "n'" contractions
  const rawScore = Math.round((avgWordSim * 0.65 + wholeSim * 0.35) * 100);
  const approximateScore = Math.min(100, Math.max(15, rawScore + (rawScore >= 55 ? 8 : 0)));

  const offWords = wordResults.filter((w) => w.status === 'off' || w.status === 'partial');
  const tips = [];

  if (/[kp|gb|kw|gw|nw|ny]/i.test(cleanTarget)) {
    tips.push('Articulate Igbo digraphs cleanly together (kp, gb, kw, gw, nw, ny — one single consonant release).');
  }
  if (/[ịọụ]/i.test(cleanTarget)) {
    tips.push('Keep sub-dotted vowels (ị, ọ, ụ) open and retracted compared to light i, o, u.');
  }
  if (offWords.length > 0) {
    tips.push(
      `Focus on: ${offWords.map((w) => `"${w.target}"${w.heard ? ` (heard "${w.heard}")` : ''}`).slice(0, 3).join(', ')}.`
    );
  }
  if (tips.length === 0) {
    tips.push('Rhythm and core syllables matched well — keep matching the high/low tone contour!');
  }

  return {
    approximateScore,
    passed: approximateScore >= 55,
    wordResults,
    offWords: offWords.map((w) => w.target),
    tips,
  };
}

const shadowingCoachSchema = z.object({
  feedback: z.string().min(8).max(320),
  tip: z.string().min(5).max(180).optional(),
});

/**
 * Full server-side Igbo ASR pipeline for Shadowing & Live Voice Conversation.
 */
export async function transcribeIgboSpeech({
  audioBuffer,
  mimeType = 'audio/webm',
  targetIgbo = '',
  targetEnglish = '',
} = {}) {
  if (!audioBuffer || audioBuffer.length < 100) {
    return {
      ok: false,
      silent: true,
      error: 'Recording was empty or too short. Hold the mic button and speak clearly.',
    };
  }

  const extHint = mimeType.includes('wav')
    ? '.wav'
    : mimeType.includes('mp4') || mimeType.includes('m4a')
    ? '.m4a'
    : mimeType.includes('ogg')
    ? '.ogg'
    : '.webm';

  let converted = null;
  try {
    converted = await convertAudioBufferToWav16k(audioBuffer, extHint);
    let transcript = '';
    let silent = false;
    let asrSource = 'whisper-small-igbo-25k-int8';
    let durationSec = 0;

    // Optional Tier 1: Remote HF Inference (NCAIR1/Igbo-ASR) if HF_TOKEN explicitly configured
    const hfToken = process.env.HF_TOKEN?.trim();
    if (hfToken && process.env.IGBO_ASR_PREFER_HF === '1') {
      try {
        const resp = await safeFetch('https://router.huggingface.co/hf-inference/models/NCAIR1/Igbo-ASR', {
          method: 'POST',
          allowHosts: ['router.huggingface.co'],
          timeoutMs: 12000,
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'audio/wav',
          },
          body: converted.wavBuf,
        });
        if (resp.ok) {
          const j = resp.json();
          if (typeof j?.text === 'string' && j.text.trim()) {
            transcript = normalizeIgboNFC(j.text);
            asrSource = 'NCAIR1/Igbo-ASR (HF Inference)';
          }
        }
      } catch {
        // Fall through cleanly to local ONNX worker
      }
    }

    // Default Tier: Local INT8 ONNX theelvace/whisper-small-igbo-25k
    if (!transcript) {
      const workerRes = await callSpeechWorker(
        { op: 'asr', wavPath: converted.outPath, maxTokens: 64 },
        120000
      );
      if (!workerRes?.ok) {
        return {
          ok: false,
          error: workerRes?.error || 'Local Igbo ASR worker failed to process audio.',
        };
      }
      silent = Boolean(workerRes.silent);
      transcript = normalizeIgboNFC(workerRes.transcript || '');
      durationSec = Number(workerRes.durationSec || 0);
    }

    if (silent || !transcript) {
      return {
        ok: true,
        silent: true,
        transcript: '',
        asrSource,
        durationSec,
        approximateScore: 0,
        passed: false,
        wordResults: [],
        feedback: 'Recording sounded too quiet or unclear to transcribe cleanly. Check mic permission and try again closer to the mic.',
        tips: ['Move closer to the microphone and speak at normal conversational volume.'],
        retryRecommended: true,
        disclaimer: 'Scoring uses open Igbo ASR (approximate — background noise and dialects can affect accuracy).',
      };
    }

    if (!targetIgbo) {
      return {
        ok: true,
        silent: false,
        transcript,
        asrSource,
        durationSec,
      };
    }

    const comparison = compareIgboTranscriptToTarget(transcript, targetIgbo);
    let feedback =
      comparison.approximateScore >= 80
        ? `Strong attempt! The Igbo speech model heard "${transcript}".`
        : comparison.approximateScore >= 55
        ? `Good effort — heard "${transcript}". A few syllables were slightly off, which can also come from ASR noise.`
        : `Heard "${transcript}" vs target "${targetIgbo}". Listen slowly at 0.75x and retry syllable by syllable.`;

    try {
      const coach = await aiGateway.chatJson({
        systemPrompt: 'You are a supportive Igbo pronunciation coach. Be concise, honest about ASR limits, and output strict JSON.',
        userPrompt: `Target Igbo: "${targetIgbo}" (${targetEnglish || 'phrase'}). Igbo ASR heard: "${transcript}". Score: ${comparison.approximateScore}/100. Off words: ${comparison.offWords.join(', ') || 'none'}. Give 1 short honest feedback sentence and 1 articulation/tone tip. JSON: {"feedback":"...","tip":"..."}`,
        schema: shadowingCoachSchema,
        timeoutMs: 6000,
      });
      if (coach?.feedback) feedback = coach.feedback;
      if (coach?.tip && !comparison.tips.includes(coach.tip)) comparison.tips.unshift(coach.tip);
    } catch {
      // keep deterministic feedback cleanly
    }

    return {
      ok: true,
      silent: false,
      transcript,
      targetIgbo: normalizeIgboNFC(targetIgbo),
      asrSource,
      durationSec,
      isApproximate: true,
      approximateScore: comparison.approximateScore,
      passed: comparison.passed,
      wordResults: comparison.wordResults,
      offWords: comparison.offWords,
      feedback,
      tips: comparison.tips.slice(0, 4),
      retryRecommended: !comparison.passed,
      disclaimer:
        'Approximate Igbo ASR check (~42% benchmark WER on fine-tuned Whisper Small Igbo). Small differences on tones or dotted vowels are forgiven — trust your ear alongside native/0.75x audio.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Could not evaluate Igbo speech recording.',
    };
  } finally {
    if (converted?.inPath) await fs.unlink(converted.inPath).catch(() => {});
    if (converted?.outPath) await fs.unlink(converted.outPath).catch(() => {});
  }
}
