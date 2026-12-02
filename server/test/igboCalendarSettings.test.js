import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeIgboNFC,
  stripIgboDiacritics,
  computeIgboCacheKey,
  extractLinguaLibreUtterance,
  isExactLinguaLibreMatch,
  compareIgboTranscriptToTarget,
} from '../src/modules/igbo-speech/igboSpeech.service.js';
import { verifyIgboTextAgainstLexicon } from '../src/modules/igbo-speech/igboDictionary.service.js';
import { computeGradedLevelForItem } from '../src/modules/igbo-speech/igboLadderSeed.data.js';
import { extractTopicSearchQuery } from '../src/services/csMentorLedger.service.js';

test('Igbo speech preserves sub-dots & tone marks and rejects loose substring Lingua Libre titles', () => {
  const phrase = normalizeIgboNFC('Ụ̀tụ̀tụ̀ ọ́má, kèdụ̀ kà ị́ mèrè?');
  assert.ok(phrase.includes('ị́'));
  assert.ok(phrase.includes('ọ́'));
  assert.equal(stripIgboDiacritics(phrase), 'ututu oma kedu ka i mere');

  // Cache key preserves tone distinctions (àkwà bed vs ákwá cry)
  assert.notEqual(computeIgboCacheKey('àkwà'), computeIgboCacheKey('ákwá'));
  assert.equal(computeIgboCacheKey('Mmírī'), computeIgboCacheKey('Mmírī'));

  // Exact utterance matching on Lingua Libre Wikimedia filenames
  assert.equal(
    extractLinguaLibreUtterance('File:LL-Q33578 (ibo)-Celetex-Ụlọ.wav'),
    'Ụlọ'
  );
  assert.equal(
    isExactLinguaLibreMatch('ụlọ', 'File:LL-Q33578 (ibo)-Celetex-Ụlọ.wav'),
    true
  );
  assert.equal(
    isExactLinguaLibreMatch('akwụkwọ', 'File:LL-Q33578 (ibo)-Igboanude-akwụkwọ mposi.wav'),
    false,
    'Must reject compound phrase recording when single word was requested'
  );
});

test('Igbo ASR shadowing comparison tolerates missing diacritics and labels approximate score', () => {
  const near = compareIgboTranscriptToTarget('Ndewo kedu ka i mere', 'Ndēwō, kèdụ̀ kà ị́ mèrè?');
  assert.ok(near.approximateScore >= 80, `Expected high score when base syllables match, got ${near.approximateScore}`);
  assert.equal(near.passed, true);

  const empty = compareIgboTranscriptToTarget('', 'Ndēwō');
  assert.equal(empty.passed, false);
  assert.equal(empty.approximateScore, 0);
});

test('Igbo dictionary verification recognizes curated Standard Igbo tokens & inflections', async () => {
  const res = await verifyIgboTextAgainstLexicon('Ndēwō! Àdị́ m̄ mmā, dāalụ́.');
  assert.ok(res.coveragePct >= 75, `Expected >= 75% lexicon verification, got ${res.coveragePct}%`);
  assert.equal(res.isReliable, true);
});

test('Igbo 5-level graded ladder classifies words -> L1, short phrases -> L2, sentences -> L3, dialogues -> L4, stories -> L5', () => {
  assert.equal(computeGradedLevelForItem({ type: 'word', igbo: 'Mmírī' }), 1);
  assert.equal(computeGradedLevelForItem({ type: 'phrase', igbo: 'Ụ̀tụ̀tụ́ ọ́mā' }), 2);
  assert.equal(computeGradedLevelForItem({ type: 'sentence', igbo: 'Kèdụ̀ kà ị́ mèrè tàá?' }), 3);
  assert.equal(computeGradedLevelForItem({ type: 'dialogue', igbo: 'Dialogue 1' }), 4);
  assert.equal(computeGradedLevelForItem({ type: 'story', igbo: 'Story 1' }), 5);
});

test('Calendar CS topic search normalizes "When did I learn X?" natural-language queries', () => {
  assert.equal(extractTopicSearchQuery('When did I learn const?'), 'const');
  assert.equal(extractTopicSearchQuery('when did i study var vs let vs const?'), 'var vs let vs const');
  assert.equal(extractTopicSearchQuery('When did I build Grade & Tip Calculator?'), 'Grade & Tip Calculator');
  assert.equal(extractTopicSearchQuery('React Hooks'), 'React Hooks');
});
