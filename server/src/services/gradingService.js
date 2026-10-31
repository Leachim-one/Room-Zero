import { ENGINE_CONFIG } from '../config/engine.config.js';
import { requestWritingGrade } from './groqService.js';
import { normalizeSpelling } from './frenchSpellingGenerator.js';
import { getOrCreateTrackState } from './drill.service.js';
import { evaluateSessionAdaptation, calculateTimePressure } from './adaptiveEngine.js';
import { createInstructorFeedback } from './instructorService.js';
import { WritingPrompt } from '../models/WritingPrompt.js';
import { Attempt } from '../models/Attempt.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Evaluates the 4 deterministic criteria for French writing:
 * 1. Word Count: vs prompt minWords (25 pts)
 * 2. Required Words: presence of specified vocabulary (25 pts)
 * 3. Sentence Capitalization: every sentence begins with an uppercase letter (25 pts)
 * 4. Final Punctuation: text terminates with valid punctuation [. ! ? …] (25 pts)
 */
export const calculateDeterministicScore = (text = '', prompt = {}) => {
  const trimmed = text.trim();
  const minWords = prompt.minWords || 15;
  const requiredWords = prompt.requiredWords || [];

  // 1. Word count analysis
  const words = trimmed.length > 0 ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const wordCountScore =
    wordCount >= minWords ? 25 : Math.max(0, (wordCount / minWords) * 25);

  // 2. Required words analysis (case-insensitive & apostrophe-normalized)
  const normalizedText = normalizeSpelling(trimmed.toLowerCase());
  const requiredWordsFound = [];
  const requiredWordsMissing = [];

  if (requiredWords.length === 0) {
    // If no specific required words, award full marks for this criterion
  } else {
    for (const reqWord of requiredWords) {
      const normalizedReq = normalizeSpelling(reqWord.toLowerCase().trim());
      // Match phrase in normalized text
      if (normalizedText.includes(normalizedReq)) {
        requiredWordsFound.push(reqWord);
      } else {
        requiredWordsMissing.push(reqWord);
      }
    }
  }

  const requiredWordsScore =
    requiredWords.length === 0
      ? 25
      : (requiredWordsFound.length / requiredWords.length) * 25;

  // 3. Sentence capitalization analysis
  // Split on sentence boundaries: periods, exclamation marks, question marks, or newlines
  const rawSentences = trimmed
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let capitalizedCount = 0;
  for (const sentence of rawSentences) {
    // Strip leading quotation marks, dashes, or whitespace
    const cleanSentence = sentence.replace(/^[«"'\-\s]+/, '');
    if (cleanSentence.length > 0) {
      // Matches standard ASCII uppercase as well as accented French uppercase (À, É, È, Ê, Ô, Ç, etc.)
      const firstChar = cleanSentence.charAt(0);
      if (/^[A-ZÀ-ÖØ-Þ]/.test(firstChar)) {
        capitalizedCount++;
      }
    }
  }

  const sentenceTotal = rawSentences.length;
  const capitalizedScore =
    sentenceTotal === 0 ? 0 : (capitalizedCount / sentenceTotal) * 25;

  // 4. Final punctuation check
  const hasFinalPunctuation = /[.!?…]["'»]?\s*$/.test(trimmed);
  const punctuationScore = hasFinalPunctuation ? 25 : 0;

  const totalDeterministicScore = Math.round(
    wordCountScore + requiredWordsScore + capitalizedScore + punctuationScore
  );

  return {
    score: Math.max(0, Math.min(100, totalDeterministicScore)),
    breakdown: {
      wordCount,
      minWords,
      wordCountScore: Number(wordCountScore.toFixed(1)),
      requiredWordsFound,
      requiredWordsMissing,
      requiredWordsScore: Number(requiredWordsScore.toFixed(1)),
      sentenceCount: sentenceTotal,
      capitalizedCount,
      hasCapitalization: capitalizedCount === sentenceTotal && sentenceTotal > 0,
      capitalizedScore: Number(capitalizedScore.toFixed(1)),
      hasFinalPunctuation,
      punctuationScore,
    },
  };
};

/**
 * Deterministic fallback generator when Groq is unavailable, offline, or times out.
 */
export const generateWritingFallback = (text, prompt, deterministic) => {
  const corrections = [];

  // Suggest punctuation if missing
  if (!deterministic.breakdown.hasFinalPunctuation) {
    corrections.push({
      original: text.slice(-10) || text,
      fixed: (text.slice(-10) || text) + '.',
      reason: 'Every complete thought in written French must conclude with final terminal punctuation.',
    });
  }

  // Suggest missing required words
  if (deterministic.breakdown.requiredWordsMissing.length > 0) {
    for (const missing of deterministic.breakdown.requiredWordsMissing) {
      corrections.push({
        original: '[Missing required expression]',
        fixed: missing,
        reason: `The prompt explicitly required incorporating the term "${missing}" into your composition.`,
      });
    }
  }

  // Suggest word count if deficient
  if (deterministic.breakdown.wordCount < prompt.minWords) {
    corrections.push({
      original: `${deterministic.breakdown.wordCount} words submitted`,
      fixed: `At least ${prompt.minWords} words required`,
      reason: `Your submission fell short of the minimum word threshold (${deterministic.breakdown.wordCount}/${prompt.minWords} words).`,
    });
  }

  const strengths = [];
  if (deterministic.breakdown.wordCount >= prompt.minWords) {
    strengths.push(`Met the length requirement with ${deterministic.breakdown.wordCount} words.`);
  }
  if (deterministic.breakdown.requiredWordsMissing.length === 0 && (prompt.requiredWords || []).length > 0) {
    strengths.push('Successfully incorporated all mandatory vocabulary.');
  }
  if (deterministic.breakdown.hasCapitalization) {
    strengths.push('Consistent initial sentence capitalization.');
  }
  if (strengths.length === 0) {
    strengths.push('Submission recorded and processed by Room Zero deterministic grading rules.');
  }

  return {
    score: deterministic.score,
    corrections,
    strengths,
    rewrite: text,
    model: 'deterministic-fallback',
    isFallback: true,
  };
};

/**
 * Orchestrates complete French writing grading:
 * - Computes deterministic checks (50% weight)
 * - Requests Groq AI linguistic evaluation (50% weight) with seamless fallback
 * - Returns composite score, detailed corrections, and full telemetry
 */
export const gradeWritingSubmission = async ({ text, prompt }) => {
  const deterministic = calculateDeterministicScore(text, prompt);

  let aiGrading;
  try {
    aiGrading = await requestWritingGrade({
      promptText: prompt.promptText,
      requiredWords: prompt.requiredWords || [],
      minWords: prompt.minWords || 15,
      studentText: text,
    });
  } catch (error) {
    console.warn(`⚠️ Groq AI writing evaluation failed (${error.message}). Activating deterministic fallback.`);
    aiGrading = generateWritingFallback(text, prompt, deterministic);
  }

  const { DETERMINISTIC_WEIGHT, AI_WEIGHT } = ENGINE_CONFIG.FRENCH_WRITING;

  const compositeScore = Math.round(
    deterministic.score * DETERMINISTIC_WEIGHT + aiGrading.score * AI_WEIGHT
  );

  return {
    score: Math.max(0, Math.min(100, compositeScore)),
    deterministicScore: deterministic.score,
    aiScore: aiGrading.score,
    deterministicBreakdown: deterministic.breakdown,
    corrections: aiGrading.corrections,
    strengths: aiGrading.strengths,
    rewrite: aiGrading.rewrite,
    isFallback: aiGrading.isFallback,
    model: aiGrading.model || 'groq',
  };
};

/**
 * Fetches an active writing prompt for the user's current writing level.
 */
export const getActiveWritingPrompt = async ({ userId, promptId = null }) => {
  const trackState = await getOrCreateTrackState(userId, 'french_writing');

  let prompt = null;

  if (promptId) {
    prompt = await WritingPrompt.findOne({ _id: promptId, isActive: true });
  }

  if (!prompt) {
    // Find prompts for current level; fallback to highest available if user out-leveled prompts
    let availablePrompts = await WritingPrompt.find({
      level: trackState.level,
      isActive: true,
    });

    if (availablePrompts.length === 0) {
      availablePrompts = await WritingPrompt.find({ level: 5, isActive: true });
    }

    if (availablePrompts.length === 0) {
      throw ApiError.notFound('No writing prompts available in database. Please seed prompts.');
    }

    // Pick a random prompt from the available set
    const randomIndex = Math.floor(Math.random() * availablePrompts.length);
    prompt = availablePrompts[randomIndex];
  }

  const targetSeconds = Math.round(
    (prompt.minWords * (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6)) *
      trackState.timeScale
  );

  return {
    prompt: {
      id: prompt._id,
      promptKey: prompt.promptKey,
      level: prompt.level,
      title: prompt.title,
      promptText: prompt.promptText,
      promptEn: prompt.promptEn,
      minWords: prompt.minWords,
      requiredWords: prompt.requiredWords,
      category: prompt.category,
    },
    userLevel: trackState.level,
    timeScale: trackState.timeScale,
    timePressurePct: calculateTimePressure(trackState.timeScale),
    targetSeconds,
    levelConfig:
      ENGINE_CONFIG.FRENCH_WRITING.LEVELS[trackState.level] ||
      ENGINE_CONFIG.FRENCH_WRITING.LEVELS[5],
  };
};

/**
 * Handles end-to-end writing submission:
 * Grades text, calculates adaptation, persists attempt, and triggers dual-instructor AI feedback.
 */
export const gradeAndRecordWritingSession = async ({
  userId,
  promptId,
  text,
  clientElapsedMs = 0,
}) => {
  const prompt = await WritingPrompt.findById(promptId);
  if (!prompt) {
    throw ApiError.notFound('Writing prompt not found');
  }

  const trackState = await getOrCreateTrackState(userId, 'french_writing');

  // Perform full composite grading
  const gradeResult = await gradeWritingSubmission({ text, prompt });

  const targetSeconds = Math.round(
    (prompt.minWords * (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6)) *
      trackState.timeScale
  );
  const elapsedSeconds = clientElapsedMs ? Math.max(0, Math.round(clientElapsedMs / 1000)) : 0;
  const accuracy = Number((gradeResult.score / 100).toFixed(4));

  // Compute adaptive engine progression
  const adaptation = evaluateSessionAdaptation({
    currentLevel: trackState.level,
    currentTimeScale: trackState.timeScale,
    accuracy,
    avgSeconds: elapsedSeconds,
    targetSeconds,
  });

  // Cap writing levels at 5
  const cappedLevel = Math.min(5, Math.max(1, adaptation.newLevel));

  const previousLevel = trackState.level;
  const previousTimeScale = trackState.timeScale;

  trackState.level = cappedLevel;
  trackState.timeScale = adaptation.newTimeScale;
  await trackState.save();

  // Record Attempt
  const attempt = await Attempt.create({
    userId,
    track: 'french_writing',
    level: previousLevel,
    timeScale: previousTimeScale,
    questions: [
      {
        id: prompt._id.toString(),
        prompt: prompt.promptText,
        expectedAnswer: (prompt.requiredWords || []).join(', ') || 'Free composition',
        submittedAnswer: text,
        isCorrect: gradeResult.score >= 70,
        clientElapsedMs: clientElapsedMs || 0,
        questionTimeLimitMs: targetSeconds * 1000,
      },
    ],
    startedAt: new Date(Date.now() - (clientElapsedMs || 0)),
    submittedAt: new Date(),
    serverElapsedMs: clientElapsedMs || 0,
    accuracy,
    avgSeconds: elapsedSeconds,
    targetSeconds,
    outcome: adaptation.outcome,
    newLevel: cappedLevel,
    newTimeScale: adaptation.newTimeScale,
    status: 'completed',
  });

  // Generate dual-instructor feedback
  const instructorFeedback = await createInstructorFeedback({
    userId,
    trigger: 'drill',
    track: 'french_writing',
    facts: {
      outcome: adaptation.outcome,
      level: previousLevel,
      newLevel: cappedLevel,
      score: gradeResult.score,
      accuracy,
      correctionsCount: gradeResult.corrections.length,
      wordCount: gradeResult.deterministicBreakdown.wordCount,
      minWords: prompt.minWords,
    },
  });

  return {
    sessionId: attempt._id,
    score: gradeResult.score,
    deterministicScore: gradeResult.deterministicScore,
    aiScore: gradeResult.aiScore,
    deterministicBreakdown: gradeResult.deterministicBreakdown,
    corrections: gradeResult.corrections,
    strengths: gradeResult.strengths,
    rewrite: gradeResult.rewrite,
    isFallback: gradeResult.isFallback,
    model: gradeResult.model,
    adaptation: {
      outcome: adaptation.outcome,
      previousLevel,
      newLevel: cappedLevel,
      previousTimeScale,
      newTimeScale: adaptation.newTimeScale,
      timePressurePct: calculateTimePressure(adaptation.newTimeScale),
    },
    instructors: instructorFeedback,
  };
};
