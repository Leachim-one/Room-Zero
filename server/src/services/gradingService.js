import { ENGINE_CONFIG } from '../config/engine.config.js';
import { requestWritingGrade } from './groqService.js';
import { getOrCreateTrackState } from './drill.service.js';
import { evaluateSessionAdaptation, calculateTimePressure } from './adaptiveEngine.js';
import { createInstructorFeedback } from './instructorService.js';
import { WritingPrompt } from '../models/WritingPrompt.js';
import { Word } from '../models/Word.js';
import { DictionaryWord } from '../models/DictionaryWord.js';
import { Attempt } from '../models/Attempt.js';
import { ApiError } from '../utils/ApiError.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { getMissedWordsQueue, recordMissedWord } from './missedWordSrs.service.js';
import {
  buildTargetWordHint,
  detectTargetWordInText,
  generateAcceptedFrenchForms,
  getAcceptedFormsBannerText,
  normalizeFrenchApostrophes,
  normalizeFrenchPartOfSpeech,
  stripFrenchDiacritics,
} from '../utils/frenchMatching.js';

const PROMPT_CATEGORY_TO_THEMES = Object.freeze({
  daily_narration: ['daily_life', 'work_and_study', 'reflection', 'nature', 'society', 'technology', 'abstract'],
  identity: ['daily_life', 'society', 'work_and_study'],
  daily_life: ['daily_life', 'nature', 'work_and_study'],
  preferences: ['daily_life', 'nature', 'abstract'],
  environment: ['work_and_study', 'technology', 'daily_life'],
  career: ['work_and_study', 'technology', 'society'],
  reflection: ['reflection', 'work_and_study', 'abstract', 'daily_life'],
  discipline: ['work_and_study', 'abstract', 'reflection'],
  internship: ['work_and_study', 'technology', 'society'],
  mindset: ['abstract', 'reflection', 'work_and_study'],
  analysis: ['technology', 'society', 'work_and_study'],
  lifestyle: ['daily_life', 'nature', 'abstract'],
  engineering: ['technology', 'work_and_study', 'abstract'],
  philosophy: ['abstract', 'reflection', 'society'],
  vision: ['technology', 'society', 'abstract'],
  epistemology: ['work_and_study', 'abstract', 'technology'],
});

export function resolveWritingMinWords(prompt = {}) {
  const levelMin = prompt?.level
    ? ENGINE_CONFIG.FRENCH_WRITING.LEVELS[Number(prompt.level)]?.minWords
    : null;
  if (levelMin) return levelMin;
  return prompt?.minWords || 15;
}

export function resolveWritingTenseRequirement(level = 1) {
  const lvlNum = Math.min(5, Math.max(1, Number(level) || 1));
  const cfg = ENGINE_CONFIG.FRENCH_WRITING.LEVELS[lvlNum] || ENGINE_CONFIG.FRENCH_WRITING.LEVELS[1];
  return {
    tenseKey: cfg.tenseKey || 'present',
    tenseLabel: cfg.tenseLabel || 'Présent de l’indicatif',
    tenseHintEn: cfg.tenseHintEn || 'Narrate naturally using French tense conventions.',
  };
}

function buildHydratedTargetWord({
  word,
  english = '',
  partOfSpeech = 'noun',
  gender = 'n/a',
  theme = 'daily_life',
  irregularPlural = '',
  acceptedForms = [],
  source = 'catalogue',
  dictEntry = null,
}) {
  const cleanWord = normalizeFrenchApostrophes(word).toLowerCase();
  const dictPos = dictEntry?.partOfSpeech;
  const resolvedPos = normalizeFrenchPartOfSpeech(cleanWord, dictPos || partOfSpeech);
  const resolvedEnglish =
    english || dictEntry?.translationEn || dictEntry?.definitions?.[0]?.definition || '';

  const entryForMorph = {
    word: cleanWord,
    partOfSpeech: resolvedPos,
    gender: gender || 'n/a',
    irregularPlural: irregularPlural || '',
    acceptedForms,
  };

  return {
    word: cleanWord,
    english: resolvedEnglish,
    partOfSpeech: resolvedPos,
    gender: resolvedPos === 'noun' ? gender || 'n/a' : 'n/a',
    theme: theme || dictEntry?.theme || 'daily_life',
    irregularPlural: irregularPlural || '',
    acceptedForms: generateAcceptedFrenchForms(entryForMorph),
    targetFormHint: buildTargetWordHint(entryForMorph),
    source,
  };
}

function shuffleInPlace(arr = []) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Tallies French orthographic and grammatical error patterns from corrections.
 */
export function extractWritingErrorPatterns(corrections = [], targetWordsAnalysis = []) {
  const patterns = {
    accents: 0,
    agreement: 0,
    verb_forms: 0,
    spelling: 0,
    double_letter: 0,
    silent_letter: 0,
  };

  for (const tw of targetWordsAnalysis || []) {
    if (tw.status === 'missing_accent' || tw.missingAccent) {
      patterns.accents += 1;
    }
  }

  for (const c of corrections || []) {
    const blob = `${c.reason || ''} ${c.original || ''} ${c.fixed || ''}`.toLowerCase();
    if (/accent|cédille|tréma|circonflexe|aigu|grave|diacrit/.test(blob)) {
      patterns.accents += 1;
    } else if (/accord|agreement|genre|gender|feminine|masculine|plural|pluriel|féminin/.test(blob)) {
      patterns.agreement += 1;
    } else if (/conjug|tense|temps|passé|imparfait|futur|subjonctif|conditionnel|verb|participe|auxiliary/.test(blob)) {
      patterns.verb_forms += 1;
    } else if (/double|doubl/.test(blob)) {
      patterns.double_letter += 1;
    } else if (/silent|muet/.test(blob)) {
      patterns.silent_letter += 1;
    } else {
      patterns.spelling += 1;
    }
  }

  return patterns;
}

/**
 * Evaluates deterministic criteria for French writing:
 * 1. Word Count vs level/prompt minWords (25 pts)
 * 2. Vocabulary Inclusion (requiredWords + targetCatalogueWords, 25 pts)
 * 3. Sentence Capitalization (25 pts)
 * 4. Terminal Punctuation (25 pts)
 * Plus accent-insensitive detection that flags missing diacritics accurately.
 */
export const calculateDeterministicScore = (text = '', prompt = {}) => {
  const trimmed = String(text || '').trim();
  const minWords = resolveWritingMinWords(prompt);
  const requiredWords = prompt.requiredWords || [];

  // 1. Word count analysis
  const words = trimmed.length > 0 ? trimmed.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const wordCountScore =
    wordCount >= minWords ? 25 : Math.max(0, (wordCount / minWords) * 25);

  // 2. Required expressions (accent-aware & elision-aware)
  const requiredWordsFound = [];
  const requiredWordsMissing = [];
  const accentCorrections = [];

  for (const reqWord of requiredWords) {
    const res = detectTargetWordInText(trimmed, { word: reqWord, partOfSpeech: 'expression' });
    if (res.detected) {
      requiredWordsFound.push(reqWord);
      if (res.missingAccent && res.matchedText && res.expectedForm) {
        accentCorrections.push({
          original: res.matchedText,
          fixed: res.expectedForm,
          reason: `Missing French accent on required expression "${reqWord}": write "${res.expectedForm}" instead of "${res.matchedText}".`,
        });
      }
    } else {
      requiredWordsMissing.push(reqWord);
    }
  }

  // 3. Target catalogue vocabulary analysis (3-word "Raconte ta journée" targets)
  const targetCatalogueWords = prompt.targetCatalogueWords || [];
  const targetWordsAnalysis = [];

  for (const rawTarget of targetCatalogueWords) {
    const target = {
      ...rawTarget,
      partOfSpeech: normalizeFrenchPartOfSpeech(rawTarget.word, rawTarget.partOfSpeech),
      acceptedForms: generateAcceptedFrenchForms(rawTarget),
    };
    const det = detectTargetWordInText(trimmed, target);

    if (det.detected) {
      let status = det.isInflected ? 'form_correct' : 'lemma_used';
      let grammarNote = det.isInflected
        ? `Used conjugated/inflected form "${det.matchedText}" (${target.partOfSpeech}).`
        : `Used base form "${det.matchedText}" (${target.partOfSpeech}).`;

      if (det.missingAccent) {
        status = 'missing_accent';
        grammarNote = `Detected "${det.matchedText}", but missing French accent — spell as "${det.expectedForm}".`;
        accentCorrections.push({
          original: det.matchedText,
          fixed: det.expectedForm,
          reason: `Missing French accent on target word "${target.word}": write "${det.expectedForm}" instead of "${det.matchedText}".`,
        });
      }

      targetWordsAnalysis.push({
        word: target.word,
        english: target.english || '',
        partOfSpeech: target.partOfSpeech,
        gender: target.gender || 'n/a',
        source: target.source || 'catalogue',
        matchedForm: det.matchedText || det.matchedForm,
        expectedForm: det.expectedForm,
        missingAccent: Boolean(det.missingAccent),
        status,
        grammarNote,
      });
    } else {
      targetWordsAnalysis.push({
        word: target.word,
        english: target.english || '',
        partOfSpeech: target.partOfSpeech,
        gender: target.gender || 'n/a',
        source: target.source || 'catalogue',
        matchedForm: null,
        expectedForm: target.word,
        missingAccent: false,
        status: 'missing',
        grammarNote: `Target word "${target.word}" was not detected in your text.`,
      });
    }
  }

  const catalogueFoundCount = targetWordsAnalysis.filter((w) => w.status !== 'missing').length;
  const catalogueMissingAccentCount = targetWordsAnalysis.filter((w) => w.missingAccent).length;

  let vocabScore = 25;
  if (requiredWords.length > 0 && targetCatalogueWords.length > 0) {
    const reqPart = (requiredWordsFound.length / requiredWords.length) * 15;
    const tgtPart = (catalogueFoundCount / targetCatalogueWords.length) * 10;
    vocabScore = reqPart + tgtPart;
  } else if (requiredWords.length > 0) {
    vocabScore = (requiredWordsFound.length / requiredWords.length) * 25;
  } else if (targetCatalogueWords.length > 0) {
    vocabScore = (catalogueFoundCount / targetCatalogueWords.length) * 25;
  }

  // 4. Sentence capitalization analysis
  const rawSentences = trimmed
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let capitalizedCount = 0;
  for (const sentence of rawSentences) {
    const cleanSentence = sentence.replace(/^[«"'\-\s]+/, '');
    if (cleanSentence.length > 0) {
      const firstChar = cleanSentence.charAt(0);
      if (/^[A-ZÀ-ÖØ-Þ]/.test(firstChar)) {
        capitalizedCount += 1;
      }
    }
  }

  const sentenceTotal = rawSentences.length;
  const capitalizedScore =
    sentenceTotal === 0 ? 0 : (capitalizedCount / sentenceTotal) * 25;

  // 5. Final punctuation check
  const hasFinalPunctuation = /[.!?…]["'»]?\s*$/.test(trimmed);
  const punctuationScore = hasFinalPunctuation ? 25 : 0;

  const totalDeterministicScore = Math.round(
    wordCountScore + vocabScore + capitalizedScore + punctuationScore
  );

  return {
    score: Math.max(0, Math.min(100, totalDeterministicScore)),
    breakdown: {
      wordCount,
      minWords,
      wordCountScore: Number(wordCountScore.toFixed(1)),
      requiredWordsFound,
      requiredWordsMissing,
      requiredWordsScore: Number(vocabScore.toFixed(1)),
      sentenceCount: sentenceTotal,
      capitalizedCount,
      hasCapitalization: capitalizedCount === sentenceTotal && sentenceTotal > 0,
      capitalizedScore: Number(capitalizedScore.toFixed(1)),
      hasFinalPunctuation,
      punctuationScore,
      targetCatalogueWords: targetWordsAnalysis,
      catalogueWordsFound: catalogueFoundCount,
      catalogueWordsTotal: targetWordsAnalysis.length,
      catalogueMissingAccentCount,
      accentCorrections,
    },
  };
};

/**
 * Deterministic fallback generator when Groq is unavailable, offline, or times out.
 */
export const generateWritingFallback = (text, prompt, deterministic) => {
  const corrections = [...(deterministic.breakdown.accentCorrections || [])];

  if (!deterministic.breakdown.hasFinalPunctuation) {
    corrections.push({
      original: text.slice(-10) || text,
      fixed: `${text.slice(-10) || text}.`,
      reason: 'Every complete thought in written French must conclude with final terminal punctuation.',
    });
  }

  if (deterministic.breakdown.requiredWordsMissing.length > 0) {
    for (const missing of deterministic.breakdown.requiredWordsMissing) {
      corrections.push({
        original: '[Missing required expression]',
        fixed: missing,
        reason: `The prompt required incorporating the expression "${missing}" into your writing.`,
      });
    }
  }

  const missingTargets = (deterministic.breakdown.targetCatalogueWords || []).filter(
    (w) => w.status === 'missing'
  );
  for (const missing of missingTargets) {
    corrections.push({
      original: `[Missing "${missing.word}"]`,
      fixed: missing.word,
      reason: `Integrate "${missing.word}" (${missing.english || 'target vocabulary'}) naturally into your narration.`,
    });
  }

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
  if (
    deterministic.breakdown.catalogueWordsTotal > 0 &&
    deterministic.breakdown.catalogueWordsFound === deterministic.breakdown.catalogueWordsTotal
  ) {
    strengths.push('Included all 3 target narration words.');
  }
  if (deterministic.breakdown.requiredWordsMissing.length === 0 && (prompt.requiredWords || []).length > 0) {
    strengths.push('Included all mandatory expressions.');
  }
  if (deterministic.breakdown.hasCapitalization) {
    strengths.push('Consistent initial sentence capitalization.');
  }
  if (strengths.length === 0) {
    strengths.push('Submission recorded and evaluated with deterministic French orthography checks.');
  }

  const wordUsage = (deterministic.breakdown.targetCatalogueWords || []).map((w) => {
    if (w.status === 'missing') {
      return {
        word: w.word,
        usedCorrectly: false,
        note: `Missing from text — weave "${w.word}" (${w.english}) naturally into your narration.`,
      };
    }
    if (w.missingAccent) {
      return {
        word: w.word,
        usedCorrectly: false,
        note: `Found as "${w.matchedForm}", but requires exact French accent: "${w.expectedForm}".`,
      };
    }
    return {
      word: w.word,
      usedCorrectly: true,
      note: `Detected as "${w.matchedForm}". Verified present by deterministic French morphology checks (offline mode).`,
    };
  });

  return {
    score: deterministic.score,
    wordUsage,
    corrections,
    strengths,
    rewrite: text,
    model: 'deterministic-fallback',
    isFallback: true,
  };
};

/**
 * Merges Groq's contextual wordUsage with deterministic presence & accent checks.
 */
function mergeWordUsageEvaluations(aiWordUsage = [], detTargetWords = []) {
  const aiMap = new Map();
  for (const item of aiWordUsage || []) {
    const key = stripFrenchDiacritics(String(item.word || '').toLowerCase().trim());
    if (key) aiMap.set(key, item);
  }

  return detTargetWords.map((det) => {
    const key = stripFrenchDiacritics(String(det.word || '').toLowerCase().trim());
    const ai = aiMap.get(key);

    if (det.status === 'missing') {
      return {
        word: det.word,
        usedCorrectly: false,
        note: `Target word "${det.word}" was not detected in your text.`,
      };
    }
    if (det.missingAccent) {
      return {
        word: det.word,
        usedCorrectly: false,
        note: ai?.note
          ? `Accent error ("${det.matchedForm}" -> "${det.expectedForm}"). ${ai.note}`
          : `Detected "${det.matchedForm}", but missing French accent — spell as "${det.expectedForm}".`,
      };
    }
    if (ai) {
      return {
        word: det.word,
        usedCorrectly: Boolean(ai.usedCorrectly),
        note: ai.note,
      };
    }
    return {
      word: det.word,
      usedCorrectly: true,
      note: `Used as "${det.matchedForm}".`,
    };
  });
}

function deduplicateCorrections(accentCorrections = [], aiCorrections = []) {
  const seen = new Set();
  const merged = [];

  for (const item of [...accentCorrections, ...aiCorrections]) {
    const key = `${String(item.original || '').toLowerCase()}->${String(item.fixed || '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/**
 * Orchestrates complete French writing grading:
 * - Deterministic checks (50% weight) including target word inflection/elision/accent analysis
 * - Groq AI rubric evaluation (50% weight) with offline deterministic fallback
 */
export const gradeWritingSubmission = async ({ text, prompt }) => {
  const resolvedMinWords = resolveWritingMinWords(prompt);
  const effectivePrompt = { ...prompt, minWords: resolvedMinWords };
  const deterministic = calculateDeterministicScore(text, effectivePrompt);
  const tenseReq = resolveWritingTenseRequirement(prompt.level || 1);

  let aiGrading;
  try {
    aiGrading = await requestWritingGrade({
      promptText: prompt.promptText,
      requiredWords: prompt.requiredWords || [],
      targetWords: prompt.targetCatalogueWords || [],
      tenseLabel: tenseReq.tenseLabel,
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
  const meetsTargetWords =
    detB.catalogueWordsTotal === 0 || detB.catalogueWordsFound === detB.catalogueWordsTotal;

  if (!meetsWordCount) {
    compositeScore = Math.min(compositeScore, 59);
  }

  const finalScore = Math.max(0, Math.min(100, compositeScore));
  const passed = finalScore >= 70 && meetsWordCount && meetsRequiredWords && meetsTargetWords;

  const correctionsList = aiGrading.isFallback
    ? aiGrading.corrections || []
    : deduplicateCorrections(detB.accentCorrections || [], aiGrading.corrections || []);

  const wordUsage = mergeWordUsageEvaluations(
    aiGrading.wordUsage || [],
    detB.targetCatalogueWords || []
  );

  const errorPatterns = extractWritingErrorPatterns(
    correctionsList,
    detB.targetCatalogueWords || []
  );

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
    targetWords: {
      label: '3-Word Target Vocabulary',
      passed:
        detB.catalogueWordsTotal === 0 ||
        (meetsTargetWords && detB.catalogueMissingAccentCount === 0),
      found: detB.catalogueWordsFound,
      total: detB.catalogueWordsTotal,
      score: Math.round(detB.requiredWordsScore),
      maxScore: 25,
      reason:
        detB.catalogueWordsTotal === 0
          ? 'No extra target catalogue words on this prompt.'
          : meetsTargetWords && detB.catalogueMissingAccentCount === 0
          ? `Incorporated all ${detB.catalogueWordsTotal} target words cleanly.`
          : !meetsTargetWords
          ? `Used ${detB.catalogueWordsFound} of ${detB.catalogueWordsTotal} target words.`
          : `All ${detB.catalogueWordsTotal} words detected, with ${detB.catalogueMissingAccentCount} accent fix(es) noted.`,
    },
    requiredWords: {
      label: 'Mandatory Expressions',
      passed: meetsRequiredWords,
      found: detB.requiredWordsFound,
      missing: detB.requiredWordsMissing,
      score: meetsRequiredWords ? 25 : 0,
      maxScore: 25,
      reason: meetsRequiredWords
        ? prompt.requiredWords?.length
          ? `Included all ${prompt.requiredWords.length} mandatory expressions.`
          : 'No separate mandatory keyword list on this level.'
        : `Missing mandatory terms: ${detB.requiredWordsMissing.join(', ')}.`,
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
      label: `Grammar & Tense (${tenseReq.tenseLabel})`,
      passed,
      score: aiGrading.score,
      maxScore: 100,
      reason: !meetsWordCount
        ? `Automatically capped below pass mark until ${resolvedMinWords} words are written.`
        : aiGrading.score >= 70
        ? 'Grammatical structure, tense usage, and register meet pass criteria.'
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
    wordUsage,
    corrections: correctionsList,
    strengths: aiGrading.strengths || [],
    rewrite: aiGrading.rewrite,
    errorPatterns,
    isFallback: aiGrading.isFallback,
    model: aiGrading.model || 'groq',
  };
};

/**
 * Pulls 3 coherent target vocabulary words for a prompt:
 * 1) Prioritize recently missed/due French SRS words matching the prompt theme (daily_narration allows everyday vocabulary)
 * 2) Fill from Word catalogue filtered by level and theme coherence, ensuring at least 1 verb when narrating
 * 3) Validate POS and generate linguistically valid hints via frenchMatching + DictionaryWord
 */
export const fetchTargetCatalogueWordsForPrompt = async (
  prompt,
  { userId = null, targetWordsOverride = null } = {}
) => {
  try {
    const levelMatch = Math.max(1, Math.min(6, Number(prompt?.level) || 1));
    const category = String(prompt?.category || 'daily_narration').toLowerCase();
    const allowedThemes =
      PROMPT_CATEGORY_TO_THEMES[category] || PROMPT_CATEGORY_TO_THEMES.daily_narration;

    const [allCatalogueWords, dictEntries] = await Promise.all([
      Word.find({ level: { $lte: Math.min(6, levelMatch + 2) } }).lean(),
      DictionaryWord.find({ language: 'fr' })
        .select('word partOfSpeech translationEn definitions theme')
        .limit(400)
        .lean(),
    ]);

    const wordMap = new Map(allCatalogueWords.map((w) => [String(w.french || '').toLowerCase(), w]));
    const dictMap = new Map(dictEntries.map((d) => [String(d.word || '').toLowerCase(), d]));

    // Exact replay when client submits displayed 3 words
    if (Array.isArray(targetWordsOverride) && targetWordsOverride.length > 0) {
      return targetWordsOverride.slice(0, 3).map((item) => {
        const wordStr = normalizeFrenchApostrophes(
          typeof item === 'string' ? item : item?.word || ''
        ).toLowerCase();
        const cat = wordMap.get(wordStr);
        const dict = dictMap.get(wordStr);
        return buildHydratedTargetWord({
          word: wordStr,
          english: (typeof item === 'object' ? item.english : '') || cat?.english || '',
          partOfSpeech:
            (typeof item === 'object' ? item.partOfSpeech : '') || cat?.partOfSpeech || 'noun',
          gender: (typeof item === 'object' ? item.gender : '') || cat?.gender || 'n/a',
          theme: (typeof item === 'object' ? item.theme : '') || cat?.theme || 'daily_life',
          irregularPlural:
            (typeof item === 'object' ? item.irregularPlural : '') || cat?.irregularPlural || '',
          acceptedForms:
            (typeof item === 'object' && Array.isArray(item.acceptedForms) ? item.acceptedForms : null) ||
            cat?.acceptedForms ||
            [],
          source: (typeof item === 'object' ? item.source : '') || 'catalogue',
          dictEntry: dict,
        });
      });
    }

    const chosen = [];
    const seenWords = new Set();

    // 1. Prioritize MissedWord SRS queue (up to 2 SRS words so there is also fresh catalogue variety)
    if (userId) {
      try {
        const srs = await getMissedWordsQueue(userId, 'french');
        const srsCandidates = [...(srs.due || []), ...(srs.all || [])];
        for (const item of srsCandidates) {
          if (chosen.length >= 2) break;
          const clean = normalizeFrenchApostrophes(item.word || '').toLowerCase();
          if (!clean || seenWords.has(clean)) continue;
          if (!/^[a-zà-öø-ÿœæ'-]{3,18}$/i.test(clean)) continue;

          const cat = wordMap.get(clean);
          const dict = dictMap.get(clean);
          const itemTheme = cat?.theme || dict?.theme || 'daily_life';
          if (category !== 'daily_narration' && !allowedThemes.includes(itemTheme)) {
            continue;
          }

          seenWords.add(clean);
          chosen.push(
            buildHydratedTargetWord({
              word: clean,
              english: item.translation || item.meaning || cat?.english || '',
              partOfSpeech: cat?.partOfSpeech || dict?.partOfSpeech || 'noun',
              gender: cat?.gender || 'n/a',
              theme: itemTheme,
              irregularPlural: cat?.irregularPlural || '',
              acceptedForms: cat?.acceptedForms || [],
              source: 'srs',
              dictEntry: dict,
            })
          );
        }
      } catch {
        // Non-fatal if SRS unavailable
      }
    }

    // 2. Mandatory prompt requiredWords if specified
    const requiredReq = (prompt?.requiredWords || []).map((w) => w.toLowerCase());
    if (requiredReq.length > 0) {
      for (const req of requiredReq) {
        if (chosen.length >= 3) break;
        const cat = wordMap.get(req);
        if (cat && !seenWords.has(cat.french)) {
          seenWords.add(cat.french);
          chosen.push(
            buildHydratedTargetWord({
              word: cat.french,
              english: cat.english,
              partOfSpeech: cat.partOfSpeech,
              gender: cat.gender,
              theme: cat.theme,
              irregularPlural: cat.irregularPlural,
              acceptedForms: cat.acceptedForms,
              source: 'catalogue',
              dictEntry: dictMap.get(cat.french),
            })
          );
        }
      }
    }

    // 3. Theme-coherent & level-matched Word catalogue selection
    let pool = allCatalogueWords.filter((w) => {
      if (seenWords.has(w.french)) return false;
      if (w.level > Math.min(6, levelMatch + 1)) return false;
      return allowedThemes.includes(w.theme || 'daily_life');
    });

    if (pool.length < 3 - chosen.length) {
      pool = allCatalogueWords.filter((w) => !seenWords.has(w.french));
    }

    // Include at least 1 verb for daily_narration when possible so conjugation shines cleanly
    const alreadyHasVerb = chosen.some(
      (w) => normalizeFrenchPartOfSpeech(w.word, w.partOfSpeech) === 'verb'
    );
    if (category === 'daily_narration' && !alreadyHasVerb && chosen.length < 3) {
      const verbCandidates = shuffleInPlace(
        pool.filter((w) => normalizeFrenchPartOfSpeech(w.french, w.partOfSpeech) === 'verb')
      );
      if (verbCandidates.length > 0) {
        const pickedVerb = verbCandidates[0];
        seenWords.add(pickedVerb.french);
        chosen.push(
          buildHydratedTargetWord({
            word: pickedVerb.french,
            english: pickedVerb.english,
            partOfSpeech: pickedVerb.partOfSpeech,
            gender: pickedVerb.gender,
            theme: pickedVerb.theme,
            irregularPlural: pickedVerb.irregularPlural,
            acceptedForms: pickedVerb.acceptedForms,
            source: 'catalogue',
            dictEntry: dictMap.get(pickedVerb.french),
          })
        );
      }
    }

    // Prefer everyday daily_life / work_and_study themes first for daily_narration, shuffled per band
    const prioritizedPool =
      category === 'daily_narration'
        ? [
            ...shuffleInPlace(
              pool.filter(
                (w) =>
                  !seenWords.has(w.french) &&
                  ['daily_life', 'work_and_study', 'reflection'].includes(w.theme)
              )
            ),
            ...shuffleInPlace(
              pool.filter(
                (w) =>
                  !seenWords.has(w.french) &&
                  !['daily_life', 'work_and_study', 'reflection'].includes(w.theme)
              )
            ),
          ]
        : shuffleInPlace(pool.filter((w) => !seenWords.has(w.french)));

    for (const candidate of prioritizedPool) {
      if (chosen.length >= 3) break;
      seenWords.add(candidate.french);
      chosen.push(
        buildHydratedTargetWord({
          word: candidate.french,
          english: candidate.english,
          partOfSpeech: candidate.partOfSpeech,
          gender: candidate.gender,
          theme: candidate.theme,
          irregularPlural: candidate.irregularPlural,
          acceptedForms: candidate.acceptedForms,
          source: 'catalogue',
          dictEntry: dictMap.get(candidate.french),
        })
      );
    }

    return chosen.slice(0, 3);
  } catch (err) {
    console.warn('⚠️ Could not pull target catalogue words for writing prompt:', err.message);
  }
  return [];
};

/**
 * Fetches an active writing prompt calibrated to user level.
 * Defaults to "Raconte ta journée" (daily_narration) unless a category/mode is explicitly selected.
 */
export const getActiveWritingPrompt = async ({
  userId,
  promptId = null,
  mode = 'narration',
  category = null,
  excludePromptId = null,
}) => {
  const trackState = await getOrCreateTrackState(userId, 'french_writing');

  let prompt = null;
  if (promptId) {
    prompt = await WritingPrompt.findOne({ _id: promptId, isActive: true });
  }

  if (!prompt && category && category !== 'daily_narration') {
    let catPrompts = await WritingPrompt.find({
      category,
      level: trackState.level,
      isActive: true,
    });
    if (catPrompts.length === 0) {
      catPrompts = await WritingPrompt.find({ category, isActive: true });
    }
    if (catPrompts.length > 0) {
      const filtered =
        catPrompts.length > 1 && excludePromptId
          ? catPrompts.filter((p) => String(p._id) !== String(excludePromptId))
          : catPrompts;
      prompt = filtered[Math.floor(Math.random() * filtered.length)];
    }
  }

  if (!prompt && mode === 'category') {
    let catPrompts = await WritingPrompt.find({
      level: trackState.level,
      category: { $ne: 'daily_narration' },
      isActive: true,
    });
    if (catPrompts.length === 0) {
      catPrompts = await WritingPrompt.find({
        category: { $ne: 'daily_narration' },
        isActive: true,
      });
    }
    if (catPrompts.length > 0) {
      const filtered =
        catPrompts.length > 1 && excludePromptId
          ? catPrompts.filter((p) => String(p._id) !== String(excludePromptId))
          : catPrompts;
      prompt = filtered[Math.floor(Math.random() * filtered.length)];
    }
  }

  // Default: "Raconte ta journée" (daily_narration) at current user level
  if (!prompt) {
    prompt = await WritingPrompt.findOne({
      level: trackState.level,
      category: 'daily_narration',
      isActive: true,
    });
    if (!prompt) {
      prompt = await WritingPrompt.findOne({ category: 'daily_narration', isActive: true }).sort({
        level: 1,
      });
    }
  }

  if (!prompt) {
    const fallbackPrompts = await WritingPrompt.find({ level: trackState.level, isActive: true });
    if (fallbackPrompts.length > 0) {
      prompt = fallbackPrompts[Math.floor(Math.random() * fallbackPrompts.length)];
    } else {
      const anyPrompt = await WritingPrompt.findOne({ isActive: true });
      if (!anyPrompt) {
        throw ApiError.notFound('No writing prompts available in database. Please seed prompts.');
      }
      prompt = anyPrompt;
    }
  }

  const allCategories = await WritingPrompt.distinct('category', { isActive: true });
  const resolvedMinWords = resolveWritingMinWords(prompt);
  const targetSeconds = Math.round(
    resolvedMinWords *
      (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6) *
      trackState.timeScale
  );

  const targetCatalogueWords = await fetchTargetCatalogueWordsForPrompt(prompt, { userId });
  const tenseRequirement = resolveWritingTenseRequirement(trackState.level);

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
    mode: prompt.category === 'daily_narration' ? 'narration' : 'category',
    availableCategories: (allCategories || []).sort(),
    tenseRequirement,
    acceptedFormsNote: getAcceptedFormsBannerText(targetCatalogueWords),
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
 * - Evaluates against the exact 3 target words shown to the user
 * - Adapts level/pressure via adaptiveEngine
 * - Records Attempt (including errorPatterns) & ProgressEvent
 * - Feeds missed, misused, or accent-errored target words into MissedWord SRS queue
 */
export const gradeAndRecordWritingSession = async ({
  userId,
  promptId,
  text,
  clientElapsedMs = 0,
  targetWords = null,
}) => {
  const prompt = await WritingPrompt.findById(promptId);
  if (!prompt) {
    throw ApiError.notFound('Writing prompt not found');
  }

  const trackState = await getOrCreateTrackState(userId, 'french_writing');

  const promptObj = prompt.toObject ? prompt.toObject() : { ...prompt };
  promptObj.targetCatalogueWords = await fetchTargetCatalogueWordsForPrompt(promptObj, {
    userId,
    targetWordsOverride: targetWords,
  });

  const resolvedMinWords = resolveWritingMinWords(promptObj);
  promptObj.minWords = resolvedMinWords;
  const gradeResult = await gradeWritingSubmission({ text, prompt: promptObj });

  const targetSeconds = Math.round(
    resolvedMinWords *
      (ENGINE_CONFIG.FRENCH_WRITING.TARGET_SECONDS_PER_WORD || 6) *
      trackState.timeScale
  );
  const elapsedSeconds = clientElapsedMs ? Math.max(0, Math.round(clientElapsedMs / 1000)) : 0;
  const accuracy = Number((gradeResult.score / 100).toFixed(4));

  const adaptation = evaluateSessionAdaptation({
    currentLevel: trackState.level,
    currentTimeScale: trackState.timeScale,
    accuracy,
    avgSeconds: elapsedSeconds,
    targetSeconds,
  });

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

  const attempt = await Attempt.create({
    userId,
    track: 'french_writing',
    level: previousLevel,
    timeScale: previousTimeScale,
    questions: [
      {
        id: prompt._id.toString(),
        prompt: prompt.promptText,
        expectedAnswer:
          promptObj.targetCatalogueWords.map((w) => w.word).join(', ') ||
          (prompt.requiredWords || []).join(', ') ||
          'Free composition',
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
    errorPatterns: gradeResult.errorPatterns,
  });

  // Feed missed, accent-errored, or contextually misused target words into French SM-2 SRS queue
  const srsQueuedWords = [];
  const usageByWord = new Map(
    (gradeResult.wordUsage || []).map((u) => [
      stripFrenchDiacritics(String(u.word || '').toLowerCase()),
      u,
    ])
  );
  for (const target of promptObj.targetCatalogueWords || []) {
    const detMatch = (gradeResult.deterministicBreakdown?.targetCatalogueWords || []).find(
      (d) => stripFrenchDiacritics(d.word) === stripFrenchDiacritics(target.word)
    );
    const usage = usageByWord.get(stripFrenchDiacritics(target.word));

    const needsSrs =
      detMatch?.status === 'missing' ||
      detMatch?.status === 'missing_accent' ||
      usage?.usedCorrectly === false;

    if (needsSrs) {
      const errorType =
        detMatch?.status === 'missing_accent' ? 'accent_error' : 'vocab_usage';
      try {
        await recordMissedWord({
          userId,
          language: 'french',
          word: target.word,
          translation: target.english || '',
          meaning: target.english || '',
          exampleSentence: usage?.note || detMatch?.grammarNote || '',
          submittedAnswer: detMatch?.matchedForm || '',
          errorType,
          source: 'french_writing',
          enrichOnline: false,
        });
        srsQueuedWords.push(target.word);
      } catch {
        // Non-fatal SRS record failure
      }
    }
  }

  await safeRecordProgressEvent(userId, {
    module: 'writing',
    page: '/languages?lang=fr&mode=write',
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
      targetWords: (promptObj.targetCatalogueWords || []).map((w) => w.word),
    },
    dedupeKey: `writing:${attempt._id}`,
  });

  if (cappedLevel !== previousLevel) {
    await safeRecordProgressEvent(userId, {
      module: 'writing',
      page: '/languages?lang=fr&mode=write',
      kind: 'level_change',
      metrics: {
        fromLevel: previousLevel,
        toLevel: cappedLevel,
      },
      meta: { reason: effectiveOutcome },
      dedupeKey: `writing_lvl:${attempt._id}`,
    });
  }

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
    wordUsage: gradeResult.wordUsage,
    corrections: gradeResult.corrections,
    strengths: gradeResult.strengths,
    rewrite: gradeResult.rewrite,
    errorPatterns: gradeResult.errorPatterns,
    srsQueuedWords,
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
