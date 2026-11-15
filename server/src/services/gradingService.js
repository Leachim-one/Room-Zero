import { ENGINE_CONFIG } from '../config/engine.config.js';
import { requestWritingGrade } from './groqService.js';
import { normalizeSpelling } from './frenchSpellingGenerator.js';
import { getOrCreateTrackState } from './drill.service.js';
import { evaluateSessionAdaptation, calculateTimePressure } from './adaptiveEngine.js';
import { createInstructorFeedback } from './instructorService.js';
import { WritingPrompt } from '../models/WritingPrompt.js';
import { Word } from '../models/Word.js';
import { Attempt } from '../models/Attempt.js';
import { ApiError } from '../utils/ApiError.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';

export function resolveWritingMinWords(prompt = {}) {
  const levelMin = prompt?.level ? ENGINE_CONFIG.FRENCH_WRITING.LEVELS[Number(prompt.level)]?.minWords : null;
  if (levelMin) return levelMin;
  return prompt?.minWords || 15;
}

/**
 * Evaluates the 4 deterministic criteria for French writing:
 * 1. Word Count: vs prompt minWords (25 pts)
 * 2. Required Words: presence of specified vocabulary (25 pts)
 * 3. Sentence Capitalization: every sentence begins with an uppercase letter (25 pts)
 * 4. Final Punctuation: text terminates with valid punctuation [. ! ? …] (25 pts)
 */
export const calculateDeterministicScore = (text = '', prompt = {}) => {
  const trimmed = text.trim();
  const minWords = resolveWritingMinWords(prompt);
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

  // 5. Target catalogue words inflection/conjugation analysis
  const targetCatalogueWords = prompt.targetCatalogueWords || [];
  const targetWordsAnalysis = [];

  if (targetCatalogueWords.length > 0) {
    for (const target of targetCatalogueWords) {
      const accepted = (target.acceptedForms && target.acceptedForms.length > 0
        ? target.acceptedForms
        : [target.word]
      ).map((f) => normalizeSpelling(f.toLowerCase().trim()));
      const normLemma = normalizeSpelling((target.word || '').toLowerCase().trim());

      let matchedForm = null;
      let isInflected = false;

      for (const form of accepted) {
        // Test word boundary match or inclusion
        const regex = new RegExp(`(^|\\s|[.,!?;:«»"'’])${form}($|\\s|[.,!?;:«»"'’])`, 'i');
        if (regex.test(normalizedText) || normalizedText.includes(form)) {
          matchedForm = form;
          if (form !== normLemma) {
            isInflected = true;
          }
          break;
        }
      }

      if (matchedForm) {
        targetWordsAnalysis.push({
          word: target.word,
          english: target.english || '',
          partOfSpeech: target.partOfSpeech || 'noun',
          gender: target.gender || 'n/a',
          matchedForm,
          status: isInflected ? 'form_correct' : 'lemma_used',
          grammarNote: isInflected
            ? `Correctly conjugated / inflected form "${matchedForm}" (${target.partOfSpeech || 'word'}).`
            : `Base dictionary lemma "${matchedForm}" used.`,
        });
      } else {
        targetWordsAnalysis.push({
          word: target.word,
          english: target.english || '',
          partOfSpeech: target.partOfSpeech || 'noun',
          gender: target.gender || 'n/a',
          matchedForm: null,
          status: 'missing',
          grammarNote: `Target catalogue word "${target.word}" not found in composition.`,
        });
      }
    }
  }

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
      targetCatalogueWords: targetWordsAnalysis,
      catalogueWordsFound: targetWordsAnalysis.filter((w) => w.status !== 'missing').length,
      catalogueWordsTotal: targetWordsAnalysis.length,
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
  const resolvedMin = resolveWritingMinWords(prompt);
  if (deterministic.breakdown.wordCount < resolvedMin) {
    corrections.push({
      original: `${deterministic.breakdown.wordCount} words submitted`,
      fixed: `At least ${resolvedMin} words required`,
      reason: `Your submission fell short of the minimum word threshold (${deterministic.breakdown.wordCount}/${resolvedMin} words).`,
    });
  }

  const strengths = [];
  if (deterministic.breakdown.wordCount >= resolvedMin) {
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

  if (deterministic.breakdown?.targetCatalogueWords?.length > 0) {
    const correctForms = deterministic.breakdown.targetCatalogueWords.filter(
      (w) => w.status === 'form_correct'
    );
    if (correctForms.length > 0) {
      strengths.push(
        `Applied appropriate grammatical inflections for catalogue target words: ${correctForms
          .map((w) => `"${w.matchedForm}"`)
          .join(', ')}.`
      );
    }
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
  const resolvedMinWords = resolveWritingMinWords(prompt);
  const effectivePrompt = { ...prompt, minWords: resolvedMinWords };
  const deterministic = calculateDeterministicScore(text, effectivePrompt);

  let aiGrading;
  try {
    aiGrading = await requestWritingGrade({
      promptText: prompt.promptText,
      requiredWords: prompt.requiredWords || [],
      minWords: resolvedMinWords,
      studentText: text,
    });
  } catch (error) {
    console.warn(`⚠️ Groq AI writing evaluation failed (${error.message}). Activating deterministic fallback.`);
    aiGrading = generateWritingFallback(text, effectivePrompt, deterministic);
  }

  const { DETERMINISTIC_WEIGHT, AI_WEIGHT } = ENGINE_CONFIG.FRENCH_WRITING;

  let compositeScore = Math.round(
    deterministic.score * DETERMINISTIC_WEIGHT + aiGrading.score * AI_WEIGHT
  );

  const detB = deterministic.breakdown;
  const meetsWordCount = detB.wordCount >= resolvedMinWords;
  const meetsRequiredWords = detB.requiredWordsMissing.length === 0;

  // Enforce minWords threshold strictly: below-length essays cannot pass
  if (!meetsWordCount) {
    compositeScore = Math.min(compositeScore, 59);
  }

  const finalScore = Math.max(0, Math.min(100, compositeScore));
  const passed = finalScore >= 70 && meetsWordCount && meetsRequiredWords;

  const correctionsList = aiGrading.corrections || [];
  const accentIssuesCount = correctionsList.filter((c) =>
    /accent|orthograph|diacrit|cédille|tréma|cedilla|spelling/i.test(
      `${c.reason || ''} ${c.original || ''} ${c.fixed || ''}`
    )
  ).length;

  const criteriaBreakdown = {
    wordCount: {
      label: 'Minimum Word Count',
      passed: meetsWordCount,
      actual: detB.wordCount,
      required: resolvedMinWords,
      score: Math.round(detB.wordCountScore),
      maxScore: 25,
      reason: meetsWordCount
        ? `Met minimum length requirement (${detB.wordCount}/${resolvedMinWords} words).`
        : `Failed minimum length: wrote ${detB.wordCount} of ${resolvedMinWords} required words.`,
    },
    requiredWords: {
      label: 'Required Expressions',
      passed: meetsRequiredWords,
      found: detB.requiredWordsFound,
      missing: detB.requiredWordsMissing,
      score: Math.round(detB.requiredWordsScore),
      maxScore: 25,
      reason: meetsRequiredWords
        ? (prompt.requiredWords?.length
            ? `Included all ${prompt.requiredWords.length} required expressions.`
            : 'No mandatory expression list on this level.')
        : `Missing required terms: ${detB.requiredWordsMissing.join(', ')}.`,
    },
    capitalization: {
      label: 'Sentence Capitalization',
      passed: detB.hasCapitalization,
      actual: detB.capitalizedCount,
      totalSentences: detB.sentenceCount,
      score: Math.round(detB.capitalizedScore),
      maxScore: 25,
      reason: detB.hasCapitalization
        ? `All ${detB.sentenceCount} sentences start with an uppercase letter.`
        : `${Math.max(0, detB.sentenceCount - detB.capitalizedCount)} of ${detB.sentenceCount} sentences lack initial uppercase capitalization.`,
    },
    punctuation: {
      label: 'Terminal Punctuation',
      passed: detB.hasFinalPunctuation,
      score: Math.round(detB.punctuationScore),
      maxScore: 25,
      reason: detB.hasFinalPunctuation
        ? 'Properly ends with valid French terminal punctuation (. ! ? …).'
        : 'Missing valid terminal punctuation (. ! ? …) at the end of the text.',
    },
    orthographyAndAccents: {
      label: 'Orthography & Accents',
      passed: accentIssuesCount === 0 && correctionsList.length <= 1,
      issueCount: correctionsList.length,
      accentIssues: accentIssuesCount,
      score: Math.max(0, 100 - correctionsList.length * 12),
      maxScore: 100,
      reason:
        correctionsList.length === 0
          ? 'No orthographic or French accent errors flagged.'
          : `${correctionsList.length} spelling/grammar correction(s) flagged (${accentIssuesCount} accent/orthography).`,
    },
    grammarAndRegister: {
      label: 'Grammar, Syntax & Register',
      passed: passed,
      score: aiGrading.score,
      maxScore: 100,
      reason: !meetsWordCount
        ? `Automatically capped below pass mark until ${resolvedMinWords} words are written.`
        : aiGrading.score >= 70
        ? 'Grammatical structure and register meet pass criteria.'
        : `Linguistic evaluation scored ${aiGrading.score}/100 (requires >= 70).`,
    },
  };

  return {
    score: finalScore,
    passed,
    deterministicScore: deterministic.score,
    aiScore: aiGrading.score,
    deterministicBreakdown: deterministic.breakdown,
    criteriaBreakdown,
    corrections: correctionsList,
    strengths: aiGrading.strengths || [],
    rewrite: aiGrading.rewrite,
    isFallback: aiGrading.isFallback,
    model: aiGrading.model || 'groq',
  };
};

/**
 * Pulls 3 target vocabulary words from the rich dictionary catalogue matching
 * the prompt's level and category/theme, with full inflection and grammatical form guidance.
 */
export const fetchTargetCatalogueWordsForPrompt = async (prompt) => {
  try {
    const requiredReq = (prompt.requiredWords || []).map((w) => w.toLowerCase());
    const levelMatch = Math.max(1, Math.min(6, prompt.level || 1));

    // Look for catalogue entries matching required words or matching level
    let words = await Word.find({
      $or: [
        { french: { $in: requiredReq } },
        { level: { $lte: levelMatch } },
      ],
    }).limit(20);

    if (!words || words.length === 0) {
      words = await Word.find().limit(10);
    }

    if (words && words.length > 0) {
      // Prioritize explicit matches with prompt requiredWords, then level
      const sorted = [...words].sort((a, b) => {
        const aReq = requiredReq.includes(a.french) ? 1 : 0;
        const bReq = requiredReq.includes(b.french) ? 1 : 0;
        return bReq - aReq;
      });

      return sorted.slice(0, 3).map((w) => {
        let hint = 'Use accurately in sentence structure';
        if (w.partOfSpeech === 'verb') {
          hint = 'Conjugate in appropriate tense (present, passé composé, etc.)';
        } else if (w.partOfSpeech === 'noun') {
          hint = `Use in appropriate number (singular or plural: ${w.irregularPlural || w.french + 's'})`;
        } else if (w.partOfSpeech === 'adjective') {
          hint = 'Ensure gender and number agreement with qualified noun';
        }

        return {
          word: w.french,
          english: w.english,
          partOfSpeech: w.partOfSpeech || 'noun',
          gender: w.gender || 'n/a',
          theme: w.theme || 'daily_life',
          acceptedForms:
            Array.isArray(w.acceptedForms) && w.acceptedForms.length > 0
              ? w.acceptedForms
              : [w.french],
          targetFormHint: hint,
        };
      });
    }
  } catch (err) {
    console.warn('⚠️ Could not pull target catalogue words for writing prompt:', err.message);
  }
  return [];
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

  const resolvedMinWords = resolveWritingMinWords(prompt);
  const targetSeconds = Math.round(
    (resolvedMinWords * (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6)) *
      trackState.timeScale
  );

  const targetCatalogueWords = await fetchTargetCatalogueWordsForPrompt(prompt);

  return {
    prompt: {
      id: prompt._id,
      promptKey: prompt.promptKey,
      level: prompt.level,
      title: prompt.title,
      promptText: prompt.promptText,
      promptEn: prompt.promptEn,
      minWords: resolvedMinWords,
      requiredWords: prompt.requiredWords,
      category: prompt.category,
      targetCatalogueWords,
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

  const promptObj = prompt.toObject ? prompt.toObject() : { ...prompt };
  promptObj.targetCatalogueWords = await fetchTargetCatalogueWordsForPrompt(prompt);

  // Perform full composite grading
  const resolvedMinWords = resolveWritingMinWords(promptObj);
  promptObj.minWords = resolvedMinWords;
  const gradeResult = await gradeWritingSubmission({ text, prompt: promptObj });

  const targetSeconds = Math.round(
    (resolvedMinWords * (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6)) *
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

  // Cap writing levels at 5 and never promote if minWords or passed criterion failed
  let cappedLevel = Math.min(5, Math.max(1, adaptation.newLevel));
  let effectiveOutcome = adaptation.outcome;
  if (!gradeResult.passed && cappedLevel > trackState.level) {
    cappedLevel = trackState.level;
    effectiveOutcome = 'hold';
  }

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
        isCorrect: Boolean(gradeResult.passed),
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
    outcome: effectiveOutcome,
    newLevel: cappedLevel,
    newTimeScale: adaptation.newTimeScale,
    status: 'completed',
  });

  await safeRecordProgressEvent(userId, {
    module: 'writing',
    page: '/writing',
    kind: 'session_completed',
    durationSec: elapsedSeconds || undefined,
    passed: Boolean(gradeResult.passed),
    score: gradeResult.score,
    metrics: {
      wordCount: gradeResult.deterministicBreakdown.wordCount,
      minWords: resolvedMinWords,
      level: previousLevel,
    },
    meta: {
      promptTitle: prompt.title || prompt.promptKey,
      outcome: effectiveOutcome,
    },
    dedupeKey: `writing:${attempt._id}`,
  });

  if (cappedLevel !== previousLevel) {
    await safeRecordProgressEvent(userId, {
      module: 'writing',
      page: '/writing',
      kind: 'level_change',
      metrics: {
        fromLevel: previousLevel,
        toLevel: cappedLevel,
      },
      meta: { reason: effectiveOutcome },
      dedupeKey: `writing_lvl:${attempt._id}`,
    });
  }

  // Generate dual-instructor feedback
  const instructorFeedback = await createInstructorFeedback({
    userId,
    trigger: 'drill',
    track: 'french_writing',
    facts: {
      outcome: effectiveOutcome,
      level: previousLevel,
      newLevel: cappedLevel,
      score: gradeResult.score,
      accuracy,
      correctionsCount: gradeResult.corrections.length,
      wordCount: gradeResult.deterministicBreakdown.wordCount,
      minWords: resolvedMinWords,
    },
  });

  return {
    sessionId: attempt._id,
    score: gradeResult.score,
    passed: gradeResult.passed,
    deterministicScore: gradeResult.deterministicScore,
    aiScore: gradeResult.aiScore,
    deterministicBreakdown: gradeResult.deterministicBreakdown,
    criteriaBreakdown: gradeResult.criteriaBreakdown,
    corrections: gradeResult.corrections,
    strengths: gradeResult.strengths,
    rewrite: gradeResult.rewrite,
    isFallback: gradeResult.isFallback,
    model: gradeResult.model,
    adaptation: {
      outcome: effectiveOutcome,
      previousLevel,
      newLevel: cappedLevel,
      previousTimeScale,
      newTimeScale: adaptation.newTimeScale,
      timePressurePct: calculateTimePressure(adaptation.newTimeScale),
    },
    instructors: instructorFeedback,
  };
};
