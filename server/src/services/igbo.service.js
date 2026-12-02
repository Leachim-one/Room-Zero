import { IgboItem } from '../models/IgboItem.js';
import { IgboProgress } from '../models/IgboProgress.js';
import { MissedWord } from '../models/MissedWord.js';
import { Attempt } from '../models/Attempt.js';
import { ApiError } from '../utils/ApiError.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { recordMissedWord } from './missedWordSrs.service.js';

/**
 * Strips tone marks and sub-dots from Igbo words for base phonetic comparison.
 * e.g., 'Daalụ́' -> 'daalu', 'Kèdụ̀' -> 'kedu', 'Ákwá' -> 'akwa'
 */
export const stripIgboTones = (str = '') => {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove combining diacritics (accents)
    .replace(/ị/g, 'i')
    .replace(/ọ/g, 'o')
    .replace(/ụ/g, 'u')
    .replace(/ṅ/g, 'n')
    .trim()
    .replace(/\s+/g, ' ');
};

/**
 * Normalizes Igbo text preserving diacritics
 */
export const normalizeIgbo = (str = '') => {
  return String(str || '')
    .trim()
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035\u0060\u00B4]/g, "'")
    .replace(/\s+/g, ' ');
};

/**
 * Computes orthographic cues for Igbo words/phrases (sub-dotted letters and tone marks).
 */
export const buildIgboSpellingBreakdown = (igbo = '') => {
  const clean = normalizeIgbo(igbo);
  if (!clean) return '';

  const cues = [];
  const subDots = clean.match(/[ịọụṅỊỌỤṄ]/g);
  if (subDots?.length) {
    cues.push(`Sub-dots: ${Array.from(new Set(subDots)).join(', ')}`);
  }
  const tonedChars = clean.normalize('NFC').match(/[áàéèíìóòúùēōā]/gi);
  if (tonedChars?.length) {
    cues.push(`Tones: ${Array.from(new Set(tonedChars)).join(', ')}`);
  }

  const tokens = clean.split(/\s+/).filter(Boolean);
  return `${tokens.join(' · ')}${cues.length ? ` (${cues.join(' | ')})` : ''}`;
};

/**
 * List Igbo items with level filtering, search, and pagination.
 */
export const getIgboItems = async ({ level, type, verified, search, userId = null, page = 1, limit = 50 }) => {
  try {
    const { ensureGradedIgboLadderSeed } = await import('../modules/igbo-speech/igboLearning.service.js');
    await ensureGradedIgboLadderSeed();
  } catch {
    // non-fatal
  }

  const query = {};
  if (userId) {
    query.$or = [{ userId: null }, { userId }];
  }
  if (level) query.level = Number(level);
  if (type) query.type = type;
  if (verified !== undefined && verified !== null && verified !== '') {
    query.verified = String(verified) === 'true';
  }
  if (search) {
    const rx = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    query.$and = [
      ...(query.$and || []),
      {
        $or: [
          { igbo: rx },
          { english: rx },
          { notes: rx },
          { exampleIgbo: rx },
          { exampleEnglish: rx },
        ],
      },
    ];
  }

  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const skip = (Math.max(1, Number(page) || 1) - 1) * lim;
  const items = await IgboItem.find(query)
    .sort({ level: 1, createdAt: -1 })
    .skip(skip)
    .limit(lim);

  const total = await IgboItem.countDocuments(query);

  return { items, total, page: Number(page), limit: lim };
};

/**
 * Create a new Igbo item (by user, dictionary lookup, or AI suggestion).
 * Prevents duplicates and optionally enrolls user vocabulary entries into SM-2 daily SRS.
 */
export const createIgboItem = async ({
  igbo,
  english,
  level = 1,
  type = 'phrase',
  partOfSpeech = '',
  exampleIgbo = '',
  exampleEnglish = '',
  alternatives = [],
  uncertaintyNote = '',
  confidence = 'curated',
  pack = 'general',
  notes = '',
  audioUrl = null,
  verified = false,
  source = 'user',
  userId = null,
  addToSrs = true,
}) => {
  if (!igbo || !english) {
    throw ApiError.badRequest('Igbo text and English translation are required');
  }

  const cleanIgbo = normalizeIgbo(igbo).normalize('NFC');
  const baseTarget = stripIgboTones(cleanIgbo);

  // Duplicate detection against user items and shared bank
  const candidates = await IgboItem.find({
    $or: [{ userId: null }, ...(userId ? [{ userId }] : [])],
    type: { $in: ['word', 'phrase', 'sentence'] },
  })
    .select('igbo english level userId')
    .lean();

  const dup = candidates.find((c) => stripIgboTones(c.igbo) === baseTarget);
  if (dup) {
    throw ApiError.conflict(`"${dup.igbo}" (${dup.english}) is already in the vocabulary bank (Level ${dup.level}).`);
  }

  const inferredLevel =
    level !== undefined && level !== null && level !== ''
      ? Math.min(Math.max(1, Number(level)), 5)
      : cleanIgbo.split(/\s+/).length === 1
      ? 1
      : cleanIgbo.split(/\s+/).length <= 3
      ? 2
      : 3;

  const item = await IgboItem.create({
    igbo: cleanIgbo,
    english: english.trim(),
    level: inferredLevel,
    type,
    partOfSpeech: String(partOfSpeech || '').trim(),
    exampleIgbo: normalizeIgbo(exampleIgbo || '').normalize('NFC'),
    exampleEnglish: String(exampleEnglish || '').trim(),
    alternatives: Array.isArray(alternatives) ? alternatives.filter(Boolean).slice(0, 5) : [],
    uncertaintyNote: String(uncertaintyNote || '').trim(),
    confidence: ['curated', 'verified_dictionary', 'user_edited', 'ai_estimated'].includes(confidence)
      ? confidence
      : source === 'ai'
      ? 'ai_estimated'
      : 'curated',
    pack: String(pack || 'general').trim(),
    notes: notes ? notes.trim() : '',
    audioUrl,
    verified: Boolean(verified),
    source,
    userId,
  });

  if (userId && addToSrs !== false) {
    try {
      await recordMissedWord({
        userId,
        language: 'igbo',
        word: item.igbo,
        translation: item.english,
        meaning: item.english,
        exampleSentence: item.exampleIgbo ? `${item.exampleIgbo} — ${item.exampleEnglish}` : item.notes || '',
        spellingBreakdown: buildIgboSpellingBreakdown(item.igbo),
        submittedAnswer: '',
        errorType: 'vocab_bank',
        source: 'vocab_bank',
        enrichOnline: false,
      });
    } catch {
      // non-fatal
    }
  }

  return item;
};

/**
 * Updates an Igbo item (edit text, notes, POS, example sentence, audio, or toggle verified).
 */
export const updateIgboItem = async (id, updateData, actorUserId = null, actorRole = 'trainee') => {
  const item = await IgboItem.findById(id);
  if (!item) {
    throw ApiError.notFound('Igbo item not found');
  }
  if (actorUserId && item.userId && String(item.userId) !== String(actorUserId) && actorRole !== 'admin') {
    throw ApiError.forbidden('Cannot edit items created by another user');
  }

  if (updateData.igbo) item.igbo = normalizeIgbo(updateData.igbo).normalize('NFC');
  if (updateData.english) item.english = updateData.english.trim();
  if (updateData.level) item.level = Math.min(Math.max(1, Number(updateData.level)), 5);
  if (updateData.type) item.type = updateData.type;
  if (updateData.partOfSpeech !== undefined) item.partOfSpeech = String(updateData.partOfSpeech || '').trim();
  if (updateData.exampleIgbo !== undefined) item.exampleIgbo = normalizeIgbo(updateData.exampleIgbo || '').normalize('NFC');
  if (updateData.exampleEnglish !== undefined) item.exampleEnglish = String(updateData.exampleEnglish || '').trim();
  if (updateData.uncertaintyNote !== undefined) item.uncertaintyNote = String(updateData.uncertaintyNote || '').trim();
  if (updateData.confidence !== undefined) item.confidence = updateData.confidence;
  if (updateData.notes !== undefined) item.notes = updateData.notes.trim();
  if (updateData.audioUrl !== undefined) item.audioUrl = updateData.audioUrl;
  if (updateData.verified !== undefined) item.verified = Boolean(updateData.verified);

  await item.save();
  return item;
};

/**
 * SuperMemo-2 Spaced Repetition calculation
 * Rating: 1 (blackout/worst) to 5 (perfect recall/tones)
 */
export const computeSM2 = ({ repetition = 0, interval = 1, efactor = 2.5, rating = 3 }) => {
  let nextRepetition = repetition;
  let nextInterval = interval;
  let nextEfactor = efactor;

  if (rating >= 3) {
    if (repetition === 0) {
      nextInterval = 1;
    } else if (repetition === 1) {
      nextInterval = 6;
    } else {
      nextInterval = Math.round(interval * efactor);
    }
    nextRepetition = repetition + 1;
  } else {
    nextRepetition = 0;
    nextInterval = 1;
  }

  // EF calculation: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  nextEfactor = Math.max(1.3, efactor + (0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02)));

  const nextReviewDate = new Date(Date.now() + nextInterval * 24 * 60 * 60 * 1000);
  const mastered = nextRepetition >= 4 && rating >= 4;

  return {
    repetition: nextRepetition,
    interval: nextInterval,
    efactor: Number(nextEfactor.toFixed(2)),
    nextReviewDate,
    mastered,
  };
};

/**
 * Records a shadowing self-rated attempt:
 * - Trainee plays reference audio
 * - Records their attempt
 * - Self-rates 1-5
 * - Feeds SM-2 adaptive spaced repetition
 */
export const recordShadowingAttempt = async ({
  userId,
  itemId,
  rating,
  secondsSpoken = 5,
  audioUrl = null,
}) => {
  const item = await IgboItem.findById(itemId);
  if (!item) {
    throw ApiError.notFound('Igbo item not found for shadowing');
  }

  const validRating = Math.min(Math.max(1, Number(rating)), 5);
  const cleanSeconds = Math.max(1, Number(secondsSpoken) || 5);

  let progress = await IgboProgress.findOne({ userId, itemId });
  if (!progress) {
    progress = new IgboProgress({
      userId,
      itemId,
      level: item.level,
      repetition: 0,
      interval: 1,
      efactor: 2.5,
      ratingsHistory: [],
    });
  }

  // Calculate next SM-2 interval
  const sm2 = computeSM2({
    repetition: progress.repetition,
    interval: progress.interval,
    efactor: progress.efactor,
    rating: validRating,
  });

  progress.repetition = sm2.repetition;
  progress.interval = sm2.interval;
  progress.efactor = sm2.efactor;
  progress.nextReviewDate = sm2.nextReviewDate;
  progress.mastered = sm2.mastered;
  progress.lastRating = validRating;
  if (audioUrl) progress.userAudioUrl = audioUrl;

  progress.ratingsHistory.push({
    rating: validRating,
    ratedAt: new Date(),
    type: 'shadowing',
    secondsSpoken: cleanSeconds,
  });

  await progress.save();

  // Also log into global Attempt model for unified stats tracking
  await Attempt.create({
    userId,
    track: 'igbo_shadowing',
    level: item.level,
    timeScale: 1.0,
    questions: [
      {
        id: String(item._id),
        prompt: item.igbo,
        expectedAnswer: item.english,
        submittedAnswer: `Self-rating: ${validRating}/5`,
        isCorrect: validRating >= 3,
        clientElapsedMs: cleanSeconds * 1000,
        questionTimeLimitMs: 30000,
      },
    ],
    accuracy: validRating / 5,
    serverElapsedMs: cleanSeconds * 1000,
    submittedAt: new Date(),
    status: 'completed',
    shadowingData: {
      itemId: item._id,
      selfRating: validRating,
      audioUrl,
      secondsSpoken: cleanSeconds,
    },
  });

  await safeRecordProgressEvent(userId, {
    module: 'igbo',
    page: '/languages',
    kind: 'session_completed',
    durationSec: cleanSeconds,
    passed: validRating >= 3,
    score: validRating * 20,
    metrics: {
      selfRating: validRating,
      itemId: String(item._id),
    },
    meta: {
      mode: 'shadowing',
      igbo: item.igbo,
      english: item.english,
    },
  });

  if (validRating < 3) {
    try {
      await recordMissedWord({
        userId,
        language: 'igbo',
        word: item.igbo,
        translation: item.english,
        meaning: item.english,
        exampleSentence: item.notes || '',
        spellingBreakdown: buildIgboSpellingBreakdown(item.igbo),
        submittedAnswer: `Shadowing rating ${validRating}/5`,
        errorType: 'shadowing',
        source: 'shadowing',
        enrichOnline: false,
      });
    } catch {
      // non-fatal
    }
  }

  return {
    progress,
    sm2,
    message: `Shadowing recorded (Rating ${validRating}/5). Next spaced review in ${sm2.interval} day(s).`,
  };
};

async function findDrillableIgboItemsForLevel(effectiveLevel, types = ['word', 'phrase', 'sentence']) {
  let items = await IgboItem.find({ level: effectiveLevel, type: { $in: types } }).lean();
  if (items.length < 4 && effectiveLevel >= 4) {
    // Expand Level 4 dialogues & Level 5 stories into their constituent sentences so Drills remain rich at L4-L5
    const rich = await IgboItem.find({
      level: effectiveLevel,
      type: { $in: ['dialogue', 'story'] },
    }).lean();
    const expanded = rich.flatMap((doc) =>
      (doc.dialogueTurns || []).map((t, idx) => ({
        _id: doc._id,
        igbo: t.igbo,
        english: t.english,
        audioUrl: doc.audioUrl || null,
        notes: `${doc.igbo} (${t.speaker || `Line ${idx + 1}`})`,
        verified: Boolean(doc.verified),
        type: 'sentence',
        level: effectiveLevel,
      }))
    );
    items = [...items, ...expanded];
  }
  return items;
}

/**
 * Generates an audio-first "Listen and Pick Meaning" drill:
 * - Returns 5 items at the target level
 * - Each item includes 4 English meaning choices (1 correct, 3 distractors)
 */
export const generateListenPickDrill = async ({ level = 1 }) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level)), 5);

  // Fetch items at level
  let items = await findDrillableIgboItemsForLevel(effectiveLevel);
  if (items.length < 4) {
    const fallback = await IgboItem.find({ type: { $in: ['word', 'phrase', 'sentence'] } }).limit(12).lean();
    items = [...items, ...fallback];
  }

  // Shuffle and pick 5
  const selected = items.sort(() => 0.5 - Math.random()).slice(0, 5);

  const questions = selected.map((item, idx) => {
    // Generate 3 distractors from other items
    const otherOptions = items
      .filter((i) => String(i._id) !== String(item._id) || i.english !== item.english)
      .map((i) => i.english)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3);

    const allChoices = [...otherOptions, item.english].sort(() => 0.5 - Math.random());

    return {
      id: `lp_${idx + 1}`,
      itemId: item._id,
      igboText: item.igbo,
      audioUrl: item.audioUrl,
      hasAudio: Boolean(item.audioUrl),
      choices: allChoices,
      correctEnglish: item.english,
      notes: item.notes,
      verified: Boolean(item.verified),
    };
  });

  return {
    drillType: 'listen_pick',
    level: effectiveLevel,
    questions,
  };
};

/**
 * Generates an English prompt to Typed Igbo drill:
 * Trainee must type the Igbo phrase using the diacritics bar.
 */
export const generateTypedIgboDrill = async ({ level = 1 }) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level)), 5);

  let items = await findDrillableIgboItemsForLevel(effectiveLevel);
  if (items.length < 4) {
    const fallback = await IgboItem.find({ type: { $in: ['word', 'phrase', 'sentence'] } }).limit(10).lean();
    items = [...items, ...fallback];
  }
  const selected = items.sort(() => 0.5 - Math.random()).slice(0, 5);

  const questions = selected.map((item, idx) => ({
    id: `ti_${idx + 1}`,
    itemId: item._id,
    promptEnglish: item.english,
    expectedIgbo: item.igbo,
    audioUrl: item.audioUrl,
    notes: item.notes,
    verified: Boolean(item.verified),
  }));

  return {
    drillType: 'typed_igbo',
    level: effectiveLevel,
    questions,
  };
};

/**
 * Evaluates a typed Igbo answer:
 * - Exact match: full score
 * - Missing tones but correct letters: accepted as close, with "tones missing" flag
 * - Mismatch: incorrect
 */
export const evaluateTypedIgboAnswer = (submitted = '', expected = '') => {
  const normSub = normalizeIgbo(submitted).toLowerCase();
  const normExp = normalizeIgbo(expected).toLowerCase();

  if (!normSub) {
    return {
      isCorrect: false,
      tonesMissing: false,
      feedback: 'No input was submitted.',
    };
  }

  // 1. Exact match including all tones
  if (normSub === normExp) {
    return {
      isCorrect: true,
      tonesMissing: false,
      feedback: 'Flawless! All tones and diacritics exact.',
    };
  }

  // 2. Base match without tone marks
  const strippedSub = stripIgboTones(normSub);
  const strippedExp = stripIgboTones(normExp);

  if (strippedSub === strippedExp) {
    return {
      isCorrect: true, // Accepted per spec: "typing without tones is accepted but flagged as 'tones missing'"
      tonesMissing: true,
      feedback: `Accepted! Base letters correct, but tone marks were missing: "${expected}".`,
    };
  }

  // 3. Mismatch
  return {
    isCorrect: false,
    tonesMissing: false,
    feedback: `Incorrect. Expected "${expected}".`,
  };
};

/**
 * Generates a Phrase Builder drill:
 * Scrambles words of an Igbo sentence into clickable tokens.
 */
export const generatePhraseBuilderDrill = async ({ level = 1 }) => {
  const effectiveLevel = Math.min(Math.max(1, Number(level)), 5);

  // Find phrases and sentences with at least 2 words
  let items = await findDrillableIgboItemsForLevel(effectiveLevel, ['phrase', 'sentence']);

  if (items.length === 0) {
    items = await IgboItem.find({ type: { $in: ['phrase', 'sentence'] } }).lean();
  }

  const selected = items.sort(() => 0.5 - Math.random()).slice(0, 5);

  const questions = selected.map((item, idx) => {
    // Split into words and punctuation
    const words = item.igbo
      .replace(/[.,?!]/g, '')
      .split(/\s+/)
      .filter(Boolean);

    // Scramble tokens
    const scrambledTokens = [...words].sort(() => 0.5 - Math.random());

    return {
      id: `pb_${idx + 1}`,
      itemId: item._id,
      english: item.english,
      expectedSentence: item.igbo,
      scrambledTokens,
      expectedTokens: words,
      notes: item.notes,
      verified: Boolean(item.verified),
    };
  });

  return {
    drillType: 'phrase_builder',
    level: effectiveLevel,
    questions,
  };
};

/**
 * Aggregates Igbo speaking metrics and streak for the user.
 */
export const getIgboTelemetry = async (userId) => {
  // Aggregate total seconds spoken
  const progressDocs = await IgboProgress.find({ userId });
  let totalSecondsSpoken = 0;
  let masteredCount = 0;

  for (const doc of progressDocs) {
    if (doc.mastered) masteredCount++;
    for (const h of doc.ratingsHistory || []) {
      totalSecondsSpoken += h.secondsSpoken || 0;
    }
  }

  const minutesSpoken = Number((totalSecondsSpoken / 60).toFixed(1));

  // Compute Igbo streak from attempts across drills, shadowing, listening, stories, and conversation
  const igboAttempts = await Attempt.find({
    userId,
    track: { $in: ['igbo_drill', 'igbo_shadowing', 'igbo_listening', 'igbo_story', 'igbo_conversation'] },
    status: 'completed',
  }).sort({ submittedAt: -1 });

  let streak = 0;
  if (igboAttempts.length > 0) {
    const dates = new Set(
      igboAttempts.map((a) => (a.submittedAt || a.createdAt).toISOString().slice(0, 10))
    );

    let checkDate = new Date();
    while (true) {
      const dateStr = checkDate.toISOString().slice(0, 10);
      if (dates.has(dateStr)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        // If today hasn't been practiced yet, allow streak to continue from yesterday
        if (streak === 0) {
          checkDate.setDate(checkDate.getDate() - 1);
          const yesterdayStr = checkDate.toISOString().slice(0, 10);
          if (dates.has(yesterdayStr)) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
            continue;
          }
        }
        break;
      }
    }
  }

  const now = new Date();
  const [shadowDueCount, vocabSrsDueCount, vocabSrsTotal] = await Promise.all([
    IgboProgress.countDocuments({ userId, nextReviewDate: { $lte: now } }),
    MissedWord.countDocuments({ userId, language: 'igbo', nextReviewAt: { $lte: now }, mastered: false }),
    MissedWord.countDocuments({ userId, language: 'igbo' }),
  ]);

  return {
    minutesSpoken,
    phrasesMastered: masteredCount,
    streak,
    itemsDueForReview: vocabSrsDueCount + shadowDueCount,
    vocabSrsDueCount,
    vocabSrsTotal,
    shadowDueCount,
    totalPracticedItems: progressDocs.length,
  };
};
