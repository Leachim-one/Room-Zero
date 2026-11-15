import { EnglishWord } from '../models/EnglishWord.js';
import { Attempt } from '../models/Attempt.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { getDynamicWords, buildSpellingBreakdown } from './dictionary.service.js';
import { getMissedWordsQueue } from './missedWordSrs.service.js';

const WORDS_PER_SESSION = 8;
const MAX_RECYCLED_MISSES = 3;
const BASE_TIME_OFFSET = 12;
const TIME_PER_LETTER = 1.0;

/**
 * Normalizes user and expected spellings for English:
 * - Trims leading/trailing whitespace
 * - Standardizes apostrophes and lowercase
 */
export const normalizeEnglishSpelling = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
};

/**
 * Counts alphabetic letters in English word.
 */
export const countEnglishLetters = (word) => {
  if (!word) return 0;
  const lettersOnly = word.replace(/[^a-zA-Z]/g, '');
  return lettersOnly.length || word.length;
};

/**
 * Dynamic time limit per word: (12 + 1.0 * letters) * ts
 */
export const calculateEnglishSpellingTimeLimit = (word, timeScale = 1.0) => {
  const letters = countEnglishLetters(word);
  const seconds = (BASE_TIME_OFFSET + TIME_PER_LETTER * letters) * timeScale;
  return Number(seconds.toFixed(2));
};

/**
 * Retrieves up to 3 recent misses from past completed English spelling attempts.
 */
export const getRecentEnglishSpellingMisses = async (userId, limit = MAX_RECYCLED_MISSES) => {
  const pastAttempts = await Attempt.find({
    userId,
    track: 'english_spelling',
    status: 'completed',
  })
    .sort({ createdAt: -1 })
    .limit(5);

  const missedWords = new Set();

  for (const attempt of pastAttempts) {
    for (const q of attempt.questions) {
      if (q.isCorrect === false && q.expectedAnswer) {
        missedWords.add(q.expectedAnswer.toLowerCase());
        if (missedWords.size >= limit) break;
      }
    }
    if (missedWords.size >= limit) break;
  }

  return Array.from(missedWords);
};

/**
 * Normalizes heterogeneous word records (MissedWord, DictionaryWord, or EnglishWord) into a common drill shape.
 */
function normalizeEnglishCandidate(item) {
  if (!item) return null;
  const word = String(item.word || '').trim().toLowerCase();
  if (!word) return null;
  const definition =
    item.meaning ||
    item.definition ||
    item.definitions?.[0]?.definition ||
    `Spell the ${word.length}-letter English word you hear`;
  return {
    word,
    definition: String(definition).trim(),
    phonetic: item.ipa || item.phonetic || '',
    audioUrl: item.audioUrl || '',
    exampleSentence: item.exampleSentence || item.definitions?.[0]?.example || '',
    spellingBreakdown: item.spellingBreakdown || buildSpellingBreakdown(word, 'en'),
    source: item.source || 'datamuse',
  };
}

/**
 * Generates an 8-word English spelling session using SM-2 missed words + online dictionary word engine.
 * Zero hard-coded static word lists.
 */
export const generateEnglishSpellingDrill = async ({ userId, level = 1, timeScale = 1.0 }) => {
  const effectiveLevel = Math.min(Math.max(1, level), 6);
  const selectedWords = [];
  const selectedWordSet = new Set();

  const pushUnique = (doc) => {
    const norm = normalizeEnglishCandidate(doc);
    if (!norm || selectedWordSet.has(norm.word)) return false;
    selectedWordSet.add(norm.word);
    selectedWords.push(norm);
    return true;
  };

  // 1. Prioritize SM-2 due MissedWord items first
  let recycledCount = 0;
  try {
    const srsQueue = await getMissedWordsQueue(userId, 'english');
    for (const dueItem of (srsQueue?.due || []).slice(0, MAX_RECYCLED_MISSES)) {
      if (pushUnique(dueItem)) recycledCount += 1;
    }
  } catch {
    // non-fatal
  }

  if (recycledCount < MAX_RECYCLED_MISSES) {
    const recentMissStrings = await getRecentEnglishSpellingMisses(userId, MAX_RECYCLED_MISSES - recycledCount);
    if (recentMissStrings.length > 0) {
      const legacyRecycled = await EnglishWord.find({ word: { $in: recentMissStrings } }).lean();
      for (const w of legacyRecycled) {
        if (pushUnique(w)) recycledCount += 1;
      }
    }
  }

  // 2. Fetch fresh words online via dictionary engine (Datamuse + DictionaryAPI -> MongoDB cache fallback)
  const needed = Math.max(0, WORDS_PER_SESSION - selectedWords.length);
  let offlineFallback = false;
  if (needed > 0) {
    try {
      const dyn = await getDynamicWords({
        language: 'en',
        level: effectiveLevel,
        count: Math.max(12, WORDS_PER_SESSION * 2),
        forceOnline: true,
      });
      offlineFallback = Boolean(dyn?.offlineFallback);
      const shuffledDyn = [...(dyn?.words || [])].sort(() => 0.5 - Math.random());
      for (const dw of shuffledDyn) {
        if (selectedWords.length >= WORDS_PER_SESSION) break;
        pushUnique(dw);
      }
    } catch {
      offlineFallback = true;
    }
  }

  // 3. Final MongoDB EnglishWord fallback if still below session count
  if (selectedWords.length < WORDS_PER_SESSION) {
    const fallbackWords = await EnglishWord.find({
      level: { $lte: Math.min(6, effectiveLevel + 1) },
      word: { $nin: Array.from(selectedWordSet) },
    })
      .limit(24)
      .lean();
    for (const w of fallbackWords.sort(() => 0.5 - Math.random())) {
      if (selectedWords.length >= WORDS_PER_SESSION) break;
      pushUnique(w);
    }
  }

  // Shuffle the final session set
  const sessionWords = selectedWords.sort(() => 0.5 - Math.random());

  // 4. Construct internal question records (with answer for server evaluation)
  const internalQuestions = sessionWords.map((w, index) => {
    const timeLimitSeconds = calculateEnglishSpellingTimeLimit(w.word, timeScale);
    const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
    return {
      id: `q_${index + 1}_${Date.now()}`,
      prompt: w.definition,
      definition: w.definition,
      phonetic: w.phonetic,
      audioUrl: w.audioUrl,
      exampleSentence: w.exampleSentence,
      spellingBreakdown: w.spellingBreakdown,
      source: w.source,
      spokenWord: w.word,
      timeLimitSeconds,
      questionTimeLimitMs,
      expectedAnswer: w.word.toLowerCase(),
      userAnswer: null,
      isCorrect: null,
      clientElapsedMs: null,
      serverElapsedMs: null,
    };
  });

  // 5. Construct sanitized client questions
  const clientQuestions = internalQuestions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    definition: q.definition,
    phonetic: q.phonetic,
    audioUrl: q.audioUrl,
    exampleSentence: q.exampleSentence,
    spellingBreakdown: q.spellingBreakdown,
    source: q.source,
    spokenWord: q.spokenWord,
    timeLimitSeconds: q.timeLimitSeconds,
    questionTimeLimitMs: q.questionTimeLimitMs,
  }));

  const totalTimeSeconds = internalQuestions.reduce((s, q) => s + q.timeLimitSeconds, 0);
  const avgTimeLimitSeconds = totalTimeSeconds / (sessionWords.length || 1);
  const targetAvgSeconds = Number((avgTimeLimitSeconds * 0.6).toFixed(2));

  return {
    questionsWithAnswers: internalQuestions,
    internalQuestions,
    clientQuestions,
    targetAvgSeconds,
    totalQuestions: internalQuestions.length,
    effectiveLevel,
    timeScale,
    recycledCount,
    offlineFallback,
  };
};
