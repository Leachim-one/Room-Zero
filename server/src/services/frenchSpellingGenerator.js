import { Word } from '../models/Word.js';
import { Attempt } from '../models/Attempt.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';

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
 * Generates an 8-word French spelling session:
 * - Recycles up to 3 recent misses
 * - Fills remainder from Word bank at user's current level
 * - Computes dynamic time limits per word
 */
export const generateSpellingDrill = async ({ userId, level = 2, timeScale = 1.0 }) => {
  const effectiveLevel = Math.min(Math.max(1, level), 6);

  // 1. Fetch recent misses
  const recentMissStrings = await getRecentSpellingMisses(userId, MAX_RECYCLED_MISSES);

  // 2. Lookup Word documents for misses if available
  const recycledWordDocs = await Word.find({
    french: { $in: recentMissStrings },
  });

  const selectedWords = [...recycledWordDocs];
  const selectedFrenchSet = new Set(selectedWords.map((w) => w.french));

  // 3. Fill the remainder up to 8 words from the level bank
  const needed = WORDS_PER_SESSION - selectedWords.length;
  if (needed > 0) {
    const levelWords = await Word.find({
      level: effectiveLevel,
      french: { $nin: Array.from(selectedFrenchSet) },
    });

    // Shuffle and pick
    const shuffled = levelWords.sort(() => 0.5 - Math.random());
    const fillers = shuffled.slice(0, needed);
    selectedWords.push(...fillers);
  }

  // Fallback if word bank is small: duplicate or pick any level words
  if (selectedWords.length < WORDS_PER_SESSION) {
    const anyWords = await Word.find({
      french: { $nin: Array.from(selectedFrenchSet) },
    }).limit(WORDS_PER_SESSION - selectedWords.length);
    selectedWords.push(...anyWords);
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

    // Client receives spokenWord for SpeechSynthesis, English meaning, and timing
    clientQuestions.push({
      id: qId,
      spokenWord: w.french, // Audio prompt for browser SpeechSynthesis
      englishMeaning: w.english,
      letterCount: countFrenchLetters(w.french),
      timeLimitSeconds,
      questionTimeLimitMs,
    });
  });

  const avgTimeLimitSeconds = totalTimeSeconds / sessionWords.length;
  const targetAvgSeconds = Number((avgTimeLimitSeconds * 0.6).toFixed(2));

  return {
    questionsWithAnswers,
    clientQuestions,
    targetAvgSeconds,
    questionCount: sessionWords.length,
    recycledCount: recycledWordDocs.length,
  };
};
