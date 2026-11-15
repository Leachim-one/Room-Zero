import { MissedWord } from '../models/MissedWord.js';
import { lookupMeaningAndUseCase, buildSpellingBreakdown } from './dictionary.service.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';

/**
 * Pure SuperMemo SM-2 Spaced Repetition Step Calculator
 *
 * @param {object} params
 * @param {number} params.repetitions - Consecutive successful recalls
 * @param {number} params.intervalDays - Current review interval in days
 * @param {number} params.easeFactor - Easiness factor (>= 1.3)
 * @param {number} params.quality - Grade 0..5 (0-2 = fail/reset; 3 = hard pass; 4 = good; 5 = easy)
 */
export function computeSm2Next({
  repetitions = 0,
  intervalDays = 1,
  easeFactor = 2.5,
  quality = 4,
} = {}) {
  const q = Math.max(0, Math.min(5, Math.round(Number(quality) || 0)));
  let nextReps = repetitions;
  let nextInterval = intervalDays;
  let nextEf = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  nextEf = Math.max(1.3, Number(nextEf.toFixed(2)));

  if (q < 3) {
    nextReps = 0;
    nextInterval = 1;
  } else {
    nextReps = repetitions + 1;
    if (nextReps === 1) nextInterval = 1;
    else if (nextReps === 2) nextInterval = 6;
    else nextInterval = Math.max(1, Math.round(intervalDays * nextEf));
  }

  const nextReviewAt = new Date(Date.now() + nextInterval * 24 * 60 * 60 * 1000);
  return {
    repetitions: nextReps,
    intervalDays: nextInterval,
    easeFactor: nextEf,
    nextReviewAt,
    mastered: nextReps >= 4 && nextInterval >= 21,
  };
}

/**
 * Save a missed word (from drill, dictation, or manual study), automatically
 * hydrating its meaning, example, spelling breakdown, and audio/IPA if missing.
 */
export async function recordMissedWord({
  userId,
  language = 'english',
  word,
  translation = '',
  meaning = '',
  exampleSentence = '',
  spellingBreakdown = '',
  submittedAnswer = '',
  errorType = 'spelling',
  source = 'drill',
  enrichOnline = true,
}) {
  const cleanWord = String(word || '').trim();
  if (!cleanWord) return null;

  const normLang = language === 'fr' ? 'french' : language === 'en' ? 'english' : language;
  const normalizedWord = cleanWord.toLowerCase();

  let enriched = null;
  if (enrichOnline && (normLang === 'french' || normLang === 'english') && (!meaning || !spellingBreakdown)) {
    try {
      enriched = await lookupMeaningAndUseCase(cleanWord, normLang);
    } catch {
      enriched = null;
    }
  }

  const resolvedMeaning = meaning || enriched?.meaning || translation || '';
  const resolvedExample = exampleSentence || enriched?.exampleSentence || '';
  const resolvedBreakdown = spellingBreakdown || enriched?.spellingBreakdown || buildSpellingBreakdown(cleanWord, normLang);
  const resolvedIpa = enriched?.ipa || '';
  const resolvedAudio = enriched?.audioUrl || '';

  const doc = await MissedWord.findOneAndUpdate(
    { userId, language: normLang, normalizedWord },
    {
      $set: {
        word: cleanWord,
        normalizedWord,
        translation: translation || enriched?.translationEn || '',
        meaning: resolvedMeaning,
        exampleSentence: resolvedExample,
        spellingBreakdown: resolvedBreakdown,
        ipa: resolvedIpa,
        audioUrl: resolvedAudio,
        lastSubmittedAnswer: String(submittedAnswer || ''),
        errorType,
        repetitions: 0,
        intervalDays: 1,
        nextReviewAt: new Date(), // Due immediately so user can learn & re-test right away
        lastReviewedAt: new Date(),
        mastered: false,
        source,
      },
      $inc: {
        attemptsCount: 1,
        lapses: 1,
      },
      $setOnInsert: {
        userId,
        language: normLang,
        easeFactor: 2.5,
      },
    },
    { upsert: true, new: true }
  );

  return doc;
}

/**
 * Fetch missed words due for SRS review (plus full personal missed deck).
 */
export async function getMissedWordsQueue(userId, language = null) {
  const filter = { userId };
  if (language) {
    filter.language = language === 'fr' ? 'french' : language === 'en' ? 'english' : language;
  }

  const now = new Date();
  const [due, all] = await Promise.all([
    MissedWord.find({ ...filter, nextReviewAt: { $lte: now }, mastered: false })
      .sort({ nextReviewAt: 1 })
      .limit(50)
      .lean(),
    MissedWord.find(filter).sort({ updatedAt: -1 }).limit(100).lean(),
  ]);

  return {
    due,
    dueCount: due.length,
    totalSaved: all.length,
    all,
  };
}

/**
 * Grade an SRS review for a MissedWord and schedule the next SM-2 interval.
 */
export async function reviewMissedWord({ userId, missedWordId, passed, quality, userTz = 'Africa/Lagos' }) {
  const doc = await MissedWord.findOne({ _id: missedWordId, userId });
  if (!doc) return null;

  const grade = typeof quality === 'number' ? quality : passed ? 4 : 1;
  const sm2 = computeSm2Next({
    repetitions: doc.repetitions,
    intervalDays: doc.intervalDays,
    easeFactor: doc.easeFactor,
    quality: grade,
  });

  doc.repetitions = sm2.repetitions;
  doc.intervalDays = sm2.intervalDays;
  doc.easeFactor = sm2.easeFactor;
  doc.nextReviewAt = sm2.nextReviewAt;
  doc.lastReviewedAt = new Date();
  doc.mastered = sm2.mastered;
  doc.attemptsCount += 1;
  if (grade < 3) doc.lapses += 1;
  await doc.save();

  await safeRecordProgressEvent(
    userId,
    {
      module: doc.language === 'igbo' ? 'igbo' : 'languages',
      page: '/languages',
      kind: 'attempt',
      date: new Date().toISOString(),
      passed: grade >= 3,
      score: grade >= 3 ? 100 : 0,
      metrics: {
        wordsMissed: grade < 3 ? 1 : 0,
        intervalDays: sm2.intervalDays,
      },
      meta: {
        language: doc.language,
        word: doc.word,
        srsReview: true,
      },
      dedupeKey: `srs-${String(doc._id)}-${Math.floor(Date.now() / 1000)}`,
    },
    userTz
  );

  return doc;
}
