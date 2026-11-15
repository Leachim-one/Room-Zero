import { Word } from '../models/Word.js';
import { Attempt } from '../models/Attempt.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';
import { getDynamicWords, buildSpellingBreakdown } from './dictionary.service.js';
import { getMissedWordsQueue } from './missedWordSrs.service.js';

const {
  WORDS_PER_SESSION,
  MAX_RECYCLED_MISSES,
  BASE_TIME_OFFSET,
  TIME_PER_LETTER,
} = ENGINE_CONFIG.FRENCH_SPELLING;

/**
 * Normalizes user and expected spellings:
 * - Trims leading/trailing whitespace
 * - Normalizes curly apostrophes (’ , ‘) and backticks to standard straight apostrophe (')
 * - Preserves ALL accents (accent-sensitive: é !== e, ç !== c, etc.)
 */
export const normalizeSpelling = (str) => {
  if (!str) return '';
  return String(str)
    .trim()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
};

/**
 * Counts pure alphabetic letters (including all French accented characters),
 * excluding punctuation and spaces.
 */
export const countFrenchLetters = (word) => {
  if (!word) return 0;
  const lettersOnly = word.replace(/[^a-zA-ZàâäéèêëîïôöùûüÿçœæÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇŒÆ]/g, '');
  return lettersOnly.length || word.length;
};

/**
 * Dynamic time limit per word: (12 + 1.2 * letters) * ts
 */
export const calculateSpellingTimeLimit = (word, timeScale = 1.0) => {
  const letters = countFrenchLetters(word);
  const seconds = (BASE_TIME_OFFSET + TIME_PER_LETTER * letters) * timeScale;
  return Number(seconds.toFixed(2));
};

/**
 * Retrieves up to 3 recent misses from past completed spelling attempts.
 */
export const getRecentSpellingMisses = async (userId, limit = MAX_RECYCLED_MISSES) => {
  const pastAttempts = await Attempt.find({
    userId,
    track: 'french_spelling',
    status: 'completed',
  })
    .sort({ createdAt: -1 })
    .limit(5);

  const missedWords = new Set();

  for (const attempt of pastAttempts) {
    for (const q of attempt.questions) {
      if (q.isCorrect === false && q.expectedAnswer) {
        missedWords.add(q.expectedAnswer);
        if (missedWords.size >= limit) break;
      }
    }
    if (missedWords.size >= limit) break;
  }

  return Array.from(missedWords);
};

/**
 * Normalizes heterogeneous word records (MissedWord, DictionaryWord, or Word) into a common drill shape.
 */
function normalizeFrenchCandidate(item) {
  if (!item) return null;
  const french = String(item.word || item.french || '').trim().toLowerCase();
  if (!french) return null;
  const english =
    item.translationEn ||
    item.translation ||
    item.meaning ||
    item.english ||
    item.definitions?.[0]?.definition ||
    `French term (${french.length} letters)`;
  return {
    french,
    english: String(english).trim(),
    phonetic: item.ipa || item.phonetic || '',
    audioUrl: item.audioUrl || '',
    exampleSentence: item.exampleSentence || item.definitions?.[0]?.example || '',
    spellingBreakdown: item.spellingBreakdown || buildSpellingBreakdown(french, 'fr'),
    source: item.source || 'wiktionary',
  };
}

/**
 * Generates an 8-word French spelling session:
 * - Recycles up to 3 SM-2 due missed words (plus recent attempt misses if SRS empty)
 * - Fills remainder from dynamic online word engine (cached in MongoDB; graceful offline cache fallback)
 * - ZERO hard-coded static word lists
 */
export const generateSpellingDrill = async ({ userId, level = 2, timeScale = 1.0 }) => {
  const effectiveLevel = Math.min(Math.max(1, level), 6);
  const selectedWords = [];
  const selectedFrenchSet = new Set();

  const pushUnique = (doc) => {
    const norm = normalizeFrenchCandidate(doc);
    if (!norm || selectedFrenchSet.has(norm.french)) return false;
    selectedFrenchSet.add(norm.french);
    selectedWords.push(norm);
    return true;
  };

  // 1. Prioritize SM-2 due MissedWord items first
  let recycledCount = 0;
  try {
    const srsQueue = await getMissedWordsQueue(userId, 'french');
    for (const dueItem of (srsQueue?.due || []).slice(0, MAX_RECYCLED_MISSES)) {
      if (pushUnique(dueItem)) recycledCount += 1;
    }
  } catch {
    // non-fatal
  }

  // Fallback: recent attempt misses if SRS due deck had fewer than cap
  if (recycledCount < MAX_RECYCLED_MISSES) {
    const recentMissStrings = await getRecentSpellingMisses(userId, MAX_RECYCLED_MISSES - recycledCount);
    if (recentMissStrings.length > 0) {
      const legacyRecycled = await Word.find({ french: { $in: recentMissStrings } }).lean();
      for (const w of legacyRecycled) {
        if (pushUnique(w)) recycledCount += 1;
      }
    }
  }

  // 2. Fetch fresh words online via dictionary engine (caches into MongoDB; offline cache fallback inside getDynamicWords)
  const needed = Math.max(0, WORDS_PER_SESSION - selectedWords.length);
  let offlineFallback = false;
  if (needed > 0) {
    try {
      const dyn = await getDynamicWords({
        language: 'fr',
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

  // 3. Final MongoDB Word fallback if still below session count
  if (selectedWords.length < WORDS_PER_SESSION) {
    const levelWords = await Word.find({
      level: { $lte: Math.min(6, effectiveLevel + 1) },
      french: { $nin: Array.from(selectedFrenchSet) },
    })
      .limit(24)
      .lean();
    for (const w of levelWords.sort(() => 0.5 - Math.random())) {
      if (selectedWords.length >= WORDS_PER_SESSION) break;
      pushUnique(w);
    }
  }

  // 4. Shuffle full session list
  const sessionWords = selectedWords.sort(() => 0.5 - Math.random());

  // 5. Structure questions
  const questionsWithAnswers = [];
  const clientQuestions = [];
  let totalTimeSeconds = 0;

  sessionWords.forEach((w, idx) => {
    const qId = `sp_${idx + 1}`;
    const timeLimitSeconds = calculateSpellingTimeLimit(w.french, timeScale);
    const questionTimeLimitMs = Math.round(timeLimitSeconds * 1000);
    totalTimeSeconds += timeLimitSeconds;

    questionsWithAnswers.push({
      id: qId,
      prompt: w.english,
      expectedAnswer: w.french,
      questionTimeLimitMs,
    });

    clientQuestions.push({
      id: qId,
      spokenWord: w.french,
      englishMeaning: w.english,
      phonetic: w.phonetic,
      exampleSentence: w.exampleSentence,
      spellingBreakdown: w.spellingBreakdown,
      audioUrl: w.audioUrl,
      source: w.source,
      letterCount: countFrenchLetters(w.french),
      timeLimitSeconds,
      questionTimeLimitMs,
    });
  });

  const avgTimeLimitSeconds = sessionWords.length > 0 ? totalTimeSeconds / sessionWords.length : 18;
  const targetAvgSeconds = Number((avgTimeLimitSeconds * 0.6).toFixed(2));

  return {
    questionsWithAnswers,
    clientQuestions,
    targetAvgSeconds,
    questionCount: sessionWords.length,
    recycledCount,
    offlineFallback,
  };
};
