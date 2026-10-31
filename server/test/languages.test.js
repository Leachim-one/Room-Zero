import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeFrenchSpellingMistake,
  stripFrenchAccents,
} from '../src/utils/frenchErrorAnalyzer.js';
import {
  stripIgboTones,
  evaluateTypedIgboAnswer,
  computeSM2,
} from '../src/services/igbo.service.js';
import { calculateDictationTimeLimit } from '../src/services/frenchDictationGenerator.js';

describe('French Orthography Error Diagnostics (frenchErrorAnalyzer)', () => {
  test('strips French accents cleanly for base phonetic comparison', () => {
    assert.equal(stripFrenchAccents('déjà'), 'deja');
    assert.equal(stripFrenchAccents('bibliothèque'), 'bibliotheque');
    assert.equal(stripFrenchAccents('français'), 'francais');
  });

  test('diagnoses missing or incorrect French accents', () => {
    const result = analyzeFrenchSpellingMistake('deja', 'déjà');
    assert.ok(result);
    assert.equal(result.category, 'accents');
    assert.match(result.why, /Accent missing or incorrect/i);
  });

  test('diagnoses double consonant omission', () => {
    const result = analyzeFrenchSpellingMistake('dévelopement', 'développement');
    assert.ok(result);
    assert.equal(result.category, 'double_letter');
    assert.match(result.why, /Double consonant error/i);
  });

  test('diagnoses spurious double consonants', () => {
    const result = analyzeFrenchSpellingMistake('maisson', 'maison');
    assert.ok(result);
    assert.equal(result.category, 'double_letter');
    assert.match(result.why, /Spurious double consonant/i);
  });

  test('diagnoses silent final consonant omissions', () => {
    const result = analyzeFrenchSpellingMistake('doig', 'doigt');
    assert.ok(result);
    assert.equal(result.category, 'silent_letter');
    assert.match(result.why, /Silent final letter dropped/i);
  });

  test('diagnoses feminine and plural grammatical agreement errors', () => {
    const result = analyzeFrenchSpellingMistake('ouvert', 'ouverte');
    assert.ok(result);
    assert.equal(result.category, 'agreement');
    assert.match(result.why, /agreement/i);
  });

  test('returns null for exact matching submissions', () => {
    const result = analyzeFrenchSpellingMistake('déjà', 'déjà');
    assert.equal(result, null);
  });

  test('handles empty or timeout submissions gracefully', () => {
    const result = analyzeFrenchSpellingMistake('', 'développement');
    assert.ok(result);
    assert.equal(result.category, 'timeout_or_empty');
  });
});

describe('Asụsụ Ịgbò Normalization & Evaluation', () => {
  test('strips Igbo tone marks and sub-dots accurately', () => {
    assert.equal(stripIgboTones('Ndēwō'), 'ndewo');
    assert.equal(stripIgboTones('Kèdụ̀'), 'kedu');
    assert.equal(stripIgboTones('Ákwá'), 'akwa');
    assert.equal(stripIgboTones('Daalụ́'), 'daalu');
    assert.equal(stripIgboTones('Ụ̀tụ́tụ́ ọ́mā'), 'ututu oma');
  });

  test('evaluates exact match as correct without missing tones', () => {
    const evalRes = evaluateTypedIgboAnswer('Ndēwō', 'Ndēwō');
    assert.equal(evalRes.isCorrect, true);
    assert.equal(evalRes.tonesMissing, false);
  });

  test('accepts typed Igbo without tones but flags tonesMissing: true', () => {
    const evalRes = evaluateTypedIgboAnswer('ndewo', 'Ndēwō');
    assert.equal(evalRes.isCorrect, true);
    assert.equal(evalRes.tonesMissing, true);
    assert.match(evalRes.feedback, /Accepted! Base letters correct, but tone marks were missing/i);
  });

  test('rejects incorrect Igbo translation with feedback', () => {
    const evalRes = evaluateTypedIgboAnswer('nri', 'Ndēwō');
    assert.equal(evalRes.isCorrect, false);
    assert.equal(evalRes.tonesMissing, false);
    assert.match(evalRes.feedback, /Incorrect/i);
  });
});

describe('SuperMemo-2 (SM-2) Spaced Repetition Engine', () => {
  test('advances interval and repetition on high self-rating (4-5)', () => {
    const step1 = computeSM2({ repetition: 0, interval: 1, efactor: 2.5, rating: 5 });
    assert.equal(step1.repetition, 1);
    assert.equal(step1.interval, 1);
    assert.ok(step1.efactor >= 2.5);

    const step2 = computeSM2({ repetition: 1, interval: 1, efactor: step1.efactor, rating: 5 });
    assert.equal(step2.repetition, 2);
    assert.equal(step2.interval, 6);
  });

  test('resets repetition and sets interval to 1 on failing rating (<3)', () => {
    const failed = computeSM2({ repetition: 3, interval: 15, efactor: 2.4, rating: 2 });
    assert.equal(failed.repetition, 0);
    assert.equal(failed.interval, 1);
  });

  test('enforces minimum easiness factor of 1.3', () => {
    let ef = 1.4;
    for (let i = 0; i < 5; i++) {
      const res = computeSM2({ repetition: 0, interval: 1, efactor: ef, rating: 1 });
      ef = res.efactor;
    }
    assert.ok(ef >= 1.3, `Expected EF >= 1.3, got ${ef}`);
  });
});

describe('French Dictation Time Calculation', () => {
  test('computes reasonable time limits based on sentence length and timeScale', () => {
    const shortLimit = calculateDictationTimeLimit('Bonjour à tous.', 1.0);
    const longLimit = calculateDictationTimeLimit(
      'La responsabilité professionnelle exige une communication claire et précise.',
      1.0
    );

    assert.ok(shortLimit > 15, 'Short sentence should have base time plus letter time');
    assert.ok(longLimit > shortLimit, 'Long sentence should have higher time limit than short');

    const scaledLimit = calculateDictationTimeLimit('Bonjour à tous.', 0.8);
    assert.ok(scaledLimit < shortLimit, 'Lower timeScale should reduce time limit');
  });
});
