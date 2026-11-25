import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildTargetWordHint,
  detectTargetWordInText,
  generateAcceptedFrenchForms,
  getAcceptedFormsBannerText,
  normalizeFrenchPartOfSpeech,
} from '../src/utils/frenchMatching.js';

describe('Phase P4 Client French Morphological & Accent Detection', () => {
  test('matches French elisions, compounds, conjugations, and plurals accurately without false substring hits', () => {
    const school = { word: 'école', partOfSpeech: 'noun' };
    const hitElision = detectTargetWordInText("Ce matin, je vais à l'école en bus.", school);
    assert.equal(hitElision.detected, true);
    assert.equal(hitElision.missingAccent, false);

    const hitMissingAccent = detectTargetWordInText("Je suis allé a l'ecole hier.", school);
    assert.equal(hitMissingAccent.detected, true);
    assert.equal(hitMissingAccent.missingAccent, true);
    assert.equal(hitMissingAccent.expectedForm, 'école');

    const hitLearn = detectTargetWordInText("J'apprends le français et j'ai appris vite.", {
      word: 'apprendre',
      partOfSpeech: 'verb',
    });
    assert.equal(hitLearn.detected, true);
    assert.equal(hitLearn.isInflected, true);

    const hitHyphen = detectTargetWordInText('Travaillez-vous ce matin ?', {
      word: 'travailler',
      partOfSpeech: 'verb',
    });
    assert.equal(hitHyphen.detected, true);
    assert.equal(hitHyphen.isInflected, true);

    // Must NOT match substrings inside unrelated words ("bon" != "bonjour", "mais" != "maison")
    const falseBon = detectTargetWordInText('Bonjour tout le monde !', { word: 'bon', partOfSpeech: 'adjective' });
    assert.equal(falseBon.detected, false);

    const falseMais = detectTargetWordInText('Je reste à la maison.', { word: 'mais', partOfSpeech: 'conjunction' });
    assert.equal(falseMais.detected, false);
  });

  test('normalizes bonjour POS to interjection, avoids "bonjours", and varies acceptance banner by verbs present', () => {
    assert.equal(normalizeFrenchPartOfSpeech('bonjour', 'noun'), 'interjection');
    const forms = generateAcceptedFrenchForms({
      word: 'bonjour',
      partOfSpeech: 'noun',
      acceptedForms: ['bonjour', 'bonjours'],
    });
    assert.deepEqual(forms, ['bonjour']);

    const hintBonjour = buildTargetWordHint({ word: 'bonjour', partOfSpeech: 'noun' });
    assert.ok(!hintBonjour.includes('bonjours'), `Unexpected hint: ${hintBonjour}`);

    assert.equal(
      getAcceptedFormsBannerText([
        { word: 'bonjour', partOfSpeech: 'interjection' },
        { word: 'maison', partOfSpeech: 'noun' },
      ]),
      'Singular, plural, and agreement forms accepted'
    );

    assert.equal(
      getAcceptedFormsBannerText([
        { word: 'bonjour', partOfSpeech: 'interjection' },
        { word: 'toujours', partOfSpeech: 'adverb' },
      ]),
      'Natural contextual usage accepted'
    );

    assert.equal(
      getAcceptedFormsBannerText([
        { word: 'parler', partOfSpeech: 'verb' },
        { word: 'travailler', partOfSpeech: 'verb' },
      ]),
      'Conjugated verb forms accepted'
    );

    assert.equal(
      getAcceptedFormsBannerText([
        { word: 'maison', partOfSpeech: 'noun' },
        { word: 'parler', partOfSpeech: 'verb' },
      ]),
      'Inflected and conjugated forms accepted'
    );
  });
});
