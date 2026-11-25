import { test, describe } from 'node:test';
import assert from 'node:assert';
import { calculateDeterministicScore } from '../src/services/gradingService.js';
import { analyzeEnglishSpellingMistake } from '../src/utils/englishErrorAnalyzer.js';

describe('R6 - French Writing Catalogue Target Words & Grammatical Forms', () => {
  const promptWithCatalogueTargets = {
    level: 2,
    minWords: 20,
    requiredWords: ['français'],
    targetCatalogueWords: [
      {
        word: 'apprendre',
        english: 'to learn',
        partOfSpeech: 'verb',
        gender: 'n/a',
        acceptedForms: ['apprendre', 'apprends', 'apprend', 'apprenons', 'apprenez', 'apprennent', 'appris'],
      },
      {
        word: 'maison',
        english: 'house',
        partOfSpeech: 'noun',
        gender: 'feminine',
        acceptedForms: ['maison', 'maisons'],
      },
      {
        word: 'travail',
        english: 'work',
        partOfSpeech: 'noun',
        gender: 'masculine',
        acceptedForms: ['travail', 'travaux'],
      },
    ],
  };

  test('detects conjugated verb forms (e.g. "j\'apprends") and irregular plurals (e.g. "travaux")', () => {
    const text =
      "Chaque matin à la maison, j'apprends le français avec rigueur, calme et discipline. Ces travaux constants consolident ma compréhension logique.";

    const result = calculateDeterministicScore(text, promptWithCatalogueTargets);

    assert.strictEqual(result.score, 100);
    const targetAnalysis = result.breakdown.targetCatalogueWords;
    assert.strictEqual(targetAnalysis.length, 3);

    // apprendre was matched as "apprends" (conjugated verb)
    const apprendreMatch = targetAnalysis.find((t) => t.word === 'apprendre');
    assert.ok(apprendreMatch);
    assert.strictEqual(apprendreMatch.status, 'form_correct');
    assert.strictEqual(apprendreMatch.matchedForm, 'apprends');

    // maison was matched as "maison" (lemma)
    const maisonMatch = targetAnalysis.find((t) => t.word === 'maison');
    assert.ok(maisonMatch);
    assert.strictEqual(maisonMatch.matchedForm, 'maison');

    // travail was matched as "travaux" (irregular plural)
    const travailMatch = targetAnalysis.find((t) => t.word === 'travail');
    assert.ok(travailMatch);
    assert.strictEqual(travailMatch.status, 'form_correct');
    assert.strictEqual(travailMatch.matchedForm, 'travaux');

    assert.strictEqual(result.breakdown.catalogueWordsFound, 3);
  });

  test('flags missing catalogue target words and provides explanatory feedback', () => {
    // Missing 'travail' and 'maison'
    const text =
      "Dans cette académie intensive, j'apprends la langue française chaque jour avec une grande concentration.";

    const result = calculateDeterministicScore(text, promptWithCatalogueTargets);
    const targetAnalysis = result.breakdown.targetCatalogueWords;

    const travailMatch = targetAnalysis.find((t) => t.word === 'travail');
    assert.ok(travailMatch);
    assert.strictEqual(travailMatch.status, 'missing');
    assert.strictEqual(travailMatch.matchedForm, null);

    assert.strictEqual(result.breakdown.catalogueWordsFound, 1);
    assert.strictEqual(result.breakdown.catalogueWordsTotal, 3);
  });
});

describe('R6 - English Spelling Orthography Diagnostics (englishErrorAnalyzer)', () => {
  test('diagnoses double letter omission (e.g. "necesary" -> "necessary")', () => {
    const diag = analyzeEnglishSpellingMistake('necesary', 'necessary');
    assert.ok(diag);
    assert.strictEqual(diag.code, 'MISSING_DOUBLE_CONSONANT');
    assert.ok(diag.explanation.includes('s'));
  });

  test('diagnoses double letter insertion (e.g. "parrallel" -> "parallel")', () => {
    const diag = analyzeEnglishSpellingMistake('parrallel', 'parallel');
    assert.ok(diag);
    assert.strictEqual(diag.code, 'SPURIOUS_DOUBLE_CONSONANT');
  });

  test('diagnoses silent letter omission (e.g. "dout" -> "doubt", "rythm" -> "rhythm")', () => {
    const diagDoubt = analyzeEnglishSpellingMistake('dout', 'doubt');
    assert.ok(diagDoubt);
    assert.strictEqual(diagDoubt.code, 'SILENT_LETTER_OMISSION');
    assert.ok(diagDoubt.explanation.includes('b'));

    const diagRhythm = analyzeEnglishSpellingMistake('rythm', 'rhythm');
    assert.ok(diagRhythm);
    assert.strictEqual(diagRhythm.code, 'SILENT_LETTER_OMISSION');
    assert.ok(diagRhythm.explanation.includes('h'));
  });

  test('diagnoses ie / ei rule violation (e.g. "beleive" -> "believe", "reciept" -> "receipt")', () => {
    const diagBelieve = analyzeEnglishSpellingMistake('beleive', 'believe');
    assert.ok(diagBelieve);
    assert.strictEqual(diagBelieve.code, 'IE_EI_RULE');
    assert.ok(diagBelieve.explanation.includes('i before e'));

    const diagReceipt = analyzeEnglishSpellingMistake('reciept', 'receipt');
    assert.ok(diagReceipt);
    assert.strictEqual(diagReceipt.code, 'IE_EI_RULE');
    assert.ok(diagReceipt.explanation.includes('except after c'));
  });

  test('diagnoses suffix confusion (e.g. "occurrance" -> "occurrence")', () => {
    const diag = analyzeEnglishSpellingMistake('occurrance', 'occurrence');
    assert.ok(diag);
    assert.strictEqual(diag.code, 'SUFFIX_CONFUSION');
  });

  test('returns null for exact match', () => {
    const diag = analyzeEnglishSpellingMistake('accommodate', 'accommodate');
    assert.strictEqual(diag, null);
  });
});
