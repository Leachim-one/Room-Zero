import { CS_CONFIG } from '../config/csConfig.js';

/**
 * Counts readable words in lesson prose cleanly.
 */
export function countWords(text = '') {
  const matches = String(text || '').match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g);
  return matches ? matches.length : 0;
}

/**
 * Standard English vowel-group syllable estimator for Flesch-Kincaid checks.
 */
export function countSyllablesInWord(rawWord = '') {
  const word = String(rawWord || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (!word) return 0;
  if (word.length <= 3) return 1;

  const trimmed = word
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '')
    .replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Counts sentences while preserving decimal numbers such as 8.0 or 2.5.
 */
export function countSentences(text = '') {
  const safe = String(text || '').replace(/(\d)\.(\d)/g, '$1_DOT_$2');
  const segments = safe
    .split(/[.!?\n]+/)
    .map((s) => s.trim())
    .filter((s) => /[A-Za-z0-9]/.test(s));
  return Math.max(1, segments.length);
}

/**
 * Deterministic Flesch-Kincaid Grade Level calculation.
 */
export function computeFleschKincaidGrade(text = '') {
  const tokens = String(text || '').match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g) || [];
  const wordsCount = Math.max(1, tokens.length);
  const sentencesCount = countSentences(text);

  let syllablesCount = 0;
  for (const token of tokens) {
    const cleanAlpha = token.replace(/[^A-Za-z]/g, '');
    syllablesCount += cleanAlpha ? countSyllablesInWord(cleanAlpha) : 1;
  }

  const raw =
    0.39 * (wordsCount / sentencesCount) +
    11.8 * (syllablesCount / wordsCount) -
    15.59;
  return Math.max(0, Math.round(raw * 100) / 100);
}

function ensureEndsWithPeriod(str = '') {
  const clean = String(str || '').trim();
  if (!clean) return '';
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

/**
 * Extracts prose sentences across all narrative parts of a structured 10-part lesson.
 */
export function extractLessonProse(sections = {}) {
  const chunks = [];
  if (sections.whatItIs) chunks.push(ensureEndsWithPeriod(sections.whatItIs));
  if (sections.whyItMatters) chunks.push(ensureEndsWithPeriod(sections.whyItMatters));
  if (sections.analogy) chunks.push(ensureEndsWithPeriod(sections.analogy));

  for (const step of sections.walkthroughSteps || []) {
    if (step?.heading) chunks.push(ensureEndsWithPeriod(step.heading));
    if (step?.explanation) chunks.push(ensureEndsWithPeriod(step.explanation));
  }

  for (const errItem of sections.commonMistakes || []) {
    if (errItem?.mistake) chunks.push(ensureEndsWithPeriod(errItem.mistake));
    if (errItem?.whyItHappens) chunks.push(ensureEndsWithPeriod(errItem.whyItHappens));
    if (errItem?.fix) chunks.push(ensureEndsWithPeriod(errItem.fix));
  }

  for (const ex of sections.exercises || []) {
    if (ex?.title) chunks.push(ensureEndsWithPeriod(ex.title));
    if (ex?.prompt) chunks.push(ensureEndsWithPeriod(ex.prompt));
    if (ex?.hint) chunks.push(ensureEndsWithPeriod(ex.hint));
  }

  for (const item of sections.glossary || []) {
    if (item?.term && item?.plainMeaning) {
      chunks.push(`${item.term}. ${ensureEndsWithPeriod(item.plainMeaning)}`);
    }
  }

  return chunks.join('\n').trim();
}

/**
 * Evaluates a structured lesson against word bounds and Flesch-Kincaid grade targets.
 */
export function evaluateLessonReadability(sections = {}, depthLevel = 'standard') {
  const prose = extractLessonProse(sections);
  const tokens = prose.match(/[A-Za-z0-9]+(?:'[A-Za-z0-9]+)?/g) || [];
  const wordCount = tokens.length;
  const sentencesCount = countSentences(prose);
  let syllablesCount = 0;
  for (const t of tokens) {
    const cleanAlpha = t.replace(/[^A-Za-z]/g, '');
    syllablesCount += cleanAlpha ? countSyllablesInWord(cleanAlpha) : 1;
  }
  const fleschKincaidGrade = computeFleschKincaidGrade(prose);

  const std = CS_CONFIG.LESSON_STANDARDS || {};
  let minWords = std.MIN_WORDS_STANDARD ?? 700;
  let maxWords = std.MAX_WORDS_STANDARD ?? 1200;
  let maxGrade = std.MAX_FK_GRADE_STANDARD ?? 8.0;

  if (depthLevel === 'simpler') {
    minWords = std.MIN_WORDS_SIMPLER ?? 320;
    maxWords = std.MAX_WORDS_SIMPLER ?? 750;
    maxGrade = std.MAX_FK_GRADE_SIMPLER ?? 6.5;
  } else if (depthLevel === 'deeper') {
    minWords = std.MIN_WORDS_DEEPER ?? 750;
    maxWords = std.MAX_WORDS_DEEPER ?? 1500;
    maxGrade = 12.5;
  }

  const withinWordBounds = wordCount >= minWords && wordCount <= maxWords;
  const passesGradeTarget = fleschKincaidGrade <= maxGrade;

  return {
    wordCount,
    sentencesCount,
    syllablesCount,
    fleschKincaidGrade,
    withinWordBounds,
    passesGradeTarget,
    passesAll: withinWordBounds && passesGradeTarget,
  };
}
