import { Attempt } from '../models/Attempt.js';
import { TrackState } from '../models/TrackState.js';
import { ApiError } from '../utils/ApiError.js';
import {
  generateMathsDrill,
  generateWorkingMemoryDrill,
  generateLogicDrill,
  generateProcessingSpeedDrill,
} from './drillGenerator.js';
import { generateSpellingDrill, normalizeSpelling } from './frenchSpellingGenerator.js';
import { generateEnglishSpellingDrill, normalizeEnglishSpelling } from './englishSpellingGenerator.js';
import { generateDictationDrill } from './frenchDictationGenerator.js';
import { analyzeFrenchSpellingMistake } from '../utils/frenchErrorAnalyzer.js';
import { analyzeEnglishSpellingMistake } from '../utils/englishErrorAnalyzer.js';
import { evaluateSessionAdaptation, calculateTimePressure } from './adaptiveEngine.js';
import { createInstructorFeedback } from './instructorService.js';
import { recordMissedWord } from './missedWordSrs.service.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { ENGINE_CONFIG } from '../config/engine.config.js';

const COGNITIVE_DRILL_TRACKS = new Set(['maths', 'working_memory', 'logic', 'processing_speed']);
const LANGUAGE_DRILL_TRACKS = new Set(['french_spelling', 'english_spelling']);

/**
 * Ensures a TrackState document exists for the user and track.
 * French spelling starts at Level 2 per specification.
 */
export const getOrCreateTrackState = async (userId, track) => {
  const startingLevel =
    track === 'french_spelling'
      ? ENGINE_CONFIG.FRENCH_SPELLING.STARTING_LEVEL
      : ENGINE_CONFIG.ADAPTATION.INITIAL_LEVEL;

  try {
    const trackState = await TrackState.findOneAndUpdate(
      { userId, track },
      {
        $setOnInsert: {
          userId,
          track,
          level: startingLevel,
          timeScale: ENGINE_CONFIG.ADAPTATION.INITIAL_TIME_SCALE,
          unlocked: true,
        },
      },
      { upsert: true, new: true }
    );
    return trackState;
  } catch (err) {
    if (err?.code === 11000) {
      return TrackState.findOne({ userId, track });
    }
    throw err;
  }
};

/**
 * Generates and initiates a new drill session across cognitive tracks or language spelling tracks.
 * Supports mode='dictation' for French sentence dictation practice.
 */
export const startDrillSession = async ({ userId, track, mode = 'word' }) => {
  if (!COGNITIVE_DRILL_TRACKS.has(track) && !LANGUAGE_DRILL_TRACKS.has(track)) {
    throw ApiError.badRequest(
      `Unsupported drill track: ${track}. Supported: maths, working_memory, logic, processing_speed, french_spelling, english_spelling.`
    );
  }

  const trackState = await getOrCreateTrackState(userId, track);
  let drill;

  if (track === 'maths') {
    drill = generateMathsDrill(trackState.level, trackState.timeScale);
  } else if (track === 'working_memory') {
    drill = generateWorkingMemoryDrill(trackState.level, trackState.timeScale);
  } else if (track === 'logic') {
    drill = generateLogicDrill(trackState.level, trackState.timeScale);
  } else if (track === 'processing_speed') {
    drill = generateProcessingSpeedDrill(trackState.level, trackState.timeScale);
  } else if (track === 'french_spelling') {
    if (mode === 'dictation') {
      drill = await generateDictationDrill({
        level: trackState.level,
        timeScale: trackState.timeScale,
      });
    } else {
      drill = await generateSpellingDrill({
        userId,
        level: trackState.level,
        timeScale: trackState.timeScale,
      });
    }
  } else if (track === 'english_spelling') {
    drill = await generateEnglishSpellingDrill({
      userId,
      level: trackState.level,
      timeScale: trackState.timeScale,
    });
  }

  // Store attempt session with server-side answers and start timestamp
  const attempt = await Attempt.create({
    userId,
    track,
    level: trackState.level,
    timeScale: trackState.timeScale,
    questions: drill.questionsWithAnswers,
    dictationMode: Boolean(drill.dictationMode),
    startedAt: new Date(),
    status: 'in-progress',
  });

  return {
    sessionId: attempt._id,
    track,
    level: trackState.level,
    dictationMode: Boolean(drill.dictationMode),
    timeScale: trackState.timeScale,
    timePressurePct: calculateTimePressure(trackState.timeScale),
    timeLimitSeconds: drill.timeLimitSeconds || null,
    targetAvgSeconds: drill.targetAvgSeconds,
    questions: drill.clientQuestions,
    recycledCount: drill.recycledCount || 0,
    offlineFallback: Boolean(drill.offlineFallback),
  };
};

/**
 * Validates, grades, and computes adaptive progression for a submitted drill.
 * Enforces timing integrity against server clock, then triggers Instructor AI feedback.
 */
export const submitDrillSession = async ({
  userId,
  track,
  sessionId,
  submittedAnswers = [],
  userTimezone = 'Africa/Lagos',
}) => {
  const attempt = await Attempt.findOne({ _id: sessionId, userId, track });

  if (!attempt) {
    throw ApiError.notFound('Drill session not found');
  }

  if (attempt.status !== 'in-progress') {
    throw ApiError.badRequest('This drill session has already been completed or closed');
  }

  const now = Date.now();
  const serverElapsedMs = now - attempt.startedAt.getTime();

  // Timing Integrity Check
  const totalClientMs = submittedAnswers.reduce(
    (sum, a) => sum + (Math.max(0, Number(a.clientElapsedMs)) || 0),
    0
  );

  // 1. Inhuman speed check: all questions completed in under 500ms total
  if (totalClientMs < 500 && submittedAnswers.length >= attempt.questions.length) {
    throw ApiError.badRequest('Integrity violation: Inhuman response speed detected');
  }

  // 2. Time-warp check: Client reports taking longer than the server-measured duration (+ 3s leeway)
  if (totalClientMs > serverElapsedMs + 3000) {
    throw ApiError.badRequest('Integrity violation: Reported client duration exceeds server elapsed time');
  }

  // Grade each question
  let correctCount = 0;
  const breakdown = [];
  const errorPatterns = {
    accents: 0,
    agreement: 0,
    verb_forms: 0,
    spelling: 0,
    double_letter: 0,
    silent_letter: 0,
  };

  const submittedMap = new Map();
  submittedAnswers.forEach((ans) => {
    submittedMap.set(ans.id, ans);
  });

  const missedItemsToSave = [];

  attempt.questions.forEach((q) => {
    const userSubmission = submittedMap.get(q.id);
    const submittedVal = userSubmission ? userSubmission.answer : null;
    const clientElapsed = userSubmission ? Math.max(0, Number(userSubmission.clientElapsedMs) || 0) : 0;

    let isCorrect = false;
    let why = null;
    let errorCategory = null;

    if (track === 'maths') {
      isCorrect =
        submittedVal !== null &&
        submittedVal !== undefined &&
        String(submittedVal).trim() !== '' &&
        Number(submittedVal) === Number(q.expectedAnswer);
    } else if (track === 'working_memory') {
      const cleanSub = String(submittedVal ?? '').replace(/\s+/g, '').toUpperCase();
      const cleanExp = String(q.expectedAnswer ?? '').replace(/\s+/g, '').toUpperCase();
      isCorrect = cleanSub !== '' && cleanSub === cleanExp;
      if (!isCorrect) {
        why = `Expected "${cleanExp}", received "${cleanSub || '(blank)'}".`;
      }
    } else if (track === 'logic' || track === 'processing_speed') {
      const aliasMap = { YES: 'Y', NO: 'N', LEFT: 'L', RIGHT: 'R', EQUAL: 'E' };
      let cleanSub = String(submittedVal ?? '').trim().toUpperCase();
      if (track === 'processing_speed' && aliasMap[cleanSub]) {
        cleanSub = aliasMap[cleanSub];
      }
      const cleanExp = String(q.expectedAnswer ?? '').trim().toUpperCase();
      isCorrect = cleanSub !== '' && cleanSub === cleanExp;
      if (!isCorrect) {
        why = `Expected "${cleanExp}", received "${String(submittedVal ?? '(blank)')}".`;
      }
    } else if (track === 'french_spelling') {
      isCorrect =
        submittedVal !== null &&
        submittedVal !== undefined &&
        normalizeSpelling(submittedVal) === normalizeSpelling(q.expectedAnswer);

      if (!isCorrect) {
        const diag = analyzeFrenchSpellingMistake(submittedVal, q.expectedAnswer);
        if (diag) {
          why = diag.why;
          errorCategory = diag.category;
          if (errorPatterns[diag.category] !== undefined) {
            errorPatterns[diag.category]++;
          } else {
            errorPatterns.spelling++;
          }
        }
        if (!attempt.dictationMode && q.expectedAnswer) {
          missedItemsToSave.push({
            language: 'french',
            word: q.expectedAnswer,
            meaning: q.prompt || '',
            submittedAnswer: submittedVal || '',
            errorType: errorCategory || 'spelling',
          });
        }
      }
    } else if (track === 'english_spelling') {
      isCorrect =
        submittedVal !== null &&
        submittedVal !== undefined &&
        normalizeEnglishSpelling(submittedVal) === normalizeEnglishSpelling(q.expectedAnswer);

      if (!isCorrect) {
        const diag = analyzeEnglishSpellingMistake(submittedVal, q.expectedAnswer);
        if (diag) {
          why = diag.why;
          errorCategory = diag.category;
          if (errorPatterns[diag.category] !== undefined) {
            errorPatterns[diag.category]++;
          } else {
            errorPatterns.spelling++;
          }
        } else {
          why = `Expected "${q.expectedAnswer}", received "${submittedVal || '(blank)'}".`;
          errorCategory = 'spelling';
          errorPatterns.spelling++;
        }
        missedItemsToSave.push({
          language: 'english',
          word: q.expectedAnswer,
          meaning: q.prompt || '',
          submittedAnswer: submittedVal || '',
          errorType: errorCategory || 'spelling',
        });
      }
    }

    if (isCorrect) correctCount++;

    q.submittedAnswer = submittedVal;
    q.isCorrect = isCorrect;
    q.clientElapsedMs = clientElapsed;
    q.why = why;
    q.errorCategory = errorCategory;

    breakdown.push({
      id: q.id,
      prompt: q.prompt,
      expectedAnswer: q.expectedAnswer,
      submittedAnswer: submittedVal,
      isCorrect,
      why,
      errorCategory,
      clientElapsedMs: clientElapsed,
    });
  });

  attempt.errorPatterns = errorPatterns;

  const totalQuestions = attempt.questions.length;
  const accuracy = Number((correctCount / totalQuestions).toFixed(4));
  const avgSeconds = totalQuestions > 0 ? Number(((totalClientMs / totalQuestions) / 1000).toFixed(2)) : 0;

  // Average time limit per question across all questions
  const totalLimitMs = attempt.questions.reduce((sum, q) => sum + q.questionTimeLimitMs, 0);
  const avgLimitSeconds = totalQuestions > 0 ? (totalLimitMs / totalQuestions) / 1000 : 6;
  const targetSeconds = Number((avgLimitSeconds * 0.6).toFixed(2));

  // Run pure adaptive engine
  const adaptation = evaluateSessionAdaptation({
    currentLevel: attempt.level,
    currentTimeScale: attempt.timeScale,
    accuracy,
    avgSeconds,
    targetSeconds,
  });

  // Update track state
  const trackState = await getOrCreateTrackState(userId, track);
  trackState.level = adaptation.newLevel;
  trackState.timeScale = adaptation.newTimeScale;
  await trackState.save();

  // Finalize attempt document
  attempt.submittedAt = new Date();
  attempt.serverElapsedMs = serverElapsedMs;
  attempt.accuracy = accuracy;
  attempt.avgSeconds = avgSeconds;
  attempt.targetSeconds = targetSeconds;
  attempt.outcome = adaptation.outcome;
  attempt.newLevel = adaptation.newLevel;
  attempt.newTimeScale = adaptation.newTimeScale;
  attempt.status = 'completed';
  await attempt.save();

  // Persist missed spelling words into the personal SM-2 SRS deck
  const savedMissedWords = [];
  for (const item of missedItemsToSave) {
    try {
      const saved = await recordMissedWord({
        userId,
        language: item.language,
        word: item.word,
        meaning: item.meaning,
        submittedAnswer: item.submittedAnswer,
        errorType: item.errorType,
        source: 'drill',
        enrichOnline: false,
      });
      if (saved) savedMissedWords.push(saved);
    } catch {
      // non-fatal
    }
  }

  // Emit TG0 ProgressEvent (drills vs languages)
  const eventModule = LANGUAGE_DRILL_TRACKS.has(track) ? 'languages' : 'drills';
  const eventPage = LANGUAGE_DRILL_TRACKS.has(track) ? '/languages' : '/drills';
  const accuracyPct = Math.round(accuracy * 100);
  await safeRecordProgressEvent(
    userId,
    {
      module: eventModule,
      page: eventPage,
      kind: 'session_completed',
      date: attempt.submittedAt.toISOString(),
      durationSec: Math.max(1, Math.round(totalClientMs / 1000)),
      passed: accuracy >= 0.7,
      score: accuracyPct,
      metrics: {
        accuracyPct,
        avgSeconds,
        wordsMissed: missedItemsToSave.length,
      },
      meta: {
        track,
        previousLevel: adaptation.previousLevel,
        newLevel: adaptation.newLevel,
        outcome: adaptation.outcome,
      },
      dedupeKey: `drill-${String(attempt._id)}`,
    },
    userTimezone
  );

  if (adaptation.newLevel !== adaptation.previousLevel) {
    await safeRecordProgressEvent(
      userId,
      {
        module: eventModule,
        page: eventPage,
        kind: 'level_change',
        date: attempt.submittedAt.toISOString(),
        score: adaptation.newLevel,
        meta: {
          track,
          previousLevel: adaptation.previousLevel,
          newLevel: adaptation.newLevel,
        },
        dedupeKey: `drill-lvl-${String(attempt._id)}`,
      },
      userTimezone
    );
  }

  // Automatically generate AI / Fallback Instructor Feedback
  let instructors = null;
  try {
    const feedbackDoc = await createInstructorFeedback({
      userId,
      trigger: 'drill',
      track,
      facts: {
        track,
        outcome: adaptation.outcome,
        level: adaptation.newLevel,
        accuracy,
        avgSeconds,
        targetSeconds,
        previousLevel: adaptation.previousLevel,
        newLevel: adaptation.newLevel,
        timePressurePct: adaptation.timePressurePct,
      },
    });

    instructors = {
      mentor: feedbackDoc.mentor,
      drill: feedbackDoc.drill,
      isFallback: feedbackDoc.isFallback,
    };
  } catch (err) {
    console.warn('Failed to generate instructor feedback on drill submit:', err);
  }

  return {
    sessionId: attempt._id,
    track,
    accuracy,
    correctCount,
    totalQuestions,
    avgSeconds,
    targetSeconds,
    outcome: adaptation.outcome,
    previousLevel: adaptation.previousLevel,
    newLevel: adaptation.newLevel,
    previousTimeScale: adaptation.previousTimeScale,
    newTimeScale: adaptation.newTimeScale,
    timePressurePct: adaptation.timePressurePct,
    breakdown,
    errorPatterns,
    savedMissedCount: savedMissedWords.length,
    instructors,
  };
};
