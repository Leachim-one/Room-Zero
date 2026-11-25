import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import {
  calculateDeterministicScore,
  fetchTargetCatalogueWordsForPrompt,
  getActiveWritingPrompt,
  gradeAndRecordWritingSession,
  resolveWritingTenseRequirement,
} from '../src/services/gradingService.js';
import {
  buildTargetWordHint,
  detectTargetWordInText,
  generateAcceptedFrenchForms,
  getAcceptedFormsBannerText,
  normalizeFrenchPartOfSpeech,
} from '../src/utils/frenchMatching.js';
import { Word } from '../src/models/Word.js';
import { WritingPrompt } from '../src/models/WritingPrompt.js';
import { TrackState } from '../src/models/TrackState.js';
import { Attempt } from '../src/models/Attempt.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { MissedWord } from '../src/models/MissedWord.js';
import {
  planWritingMergeMigration,
  applyWritingMergeMigration,
  rollbackWritingMergeMigration,
} from '../src/scripts/migrateWritingIntoLanguages.js';

const testUserId = new mongoose.Types.ObjectId();
const tempBackupDir = path.resolve('server/backups/test_p4_tmp');

describe('Phase P4 French Writing Merge, Morphology, POS & Migration', () => {
  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        TrackState.deleteMany({ userId: testUserId }),
        Attempt.deleteMany({ userId: testUserId }),
        ProgressEvent.deleteMany({ userId: testUserId }),
        MissedWord.deleteMany({ userId: testUserId }),
      ]);
      await mongoose.disconnect();
    }
    if (fs.existsSync(tempBackupDir)) {
      fs.rmSync(tempBackupDir, { recursive: true, force: true });
    }
  });

  test('detects elisions, compounds, conjugations, plurals, and missing accents accurately', () => {
    const detAccentMiss = detectTargetWordInText("Aujourd'hui je bois un cafe chaud.", {
      word: 'café',
      partOfSpeech: 'noun',
    });
    assert.equal(detAccentMiss.detected, true);
    assert.equal(detAccentMiss.missingAccent, true);
    assert.equal(detAccentMiss.expectedForm, 'café');

    const detCompound = detectTargetWordInText("Aujourd'hui je commence mon travail.", {
      word: "aujourd'hui",
      partOfSpeech: 'adverb',
    });
    assert.equal(detCompound.detected, true);
    assert.equal(detCompound.missingAccent, false);

    const detConjugated = detectTargetWordInText("Hier soir, nous avons travaillé tard et j'ai bu de l'eau.", {
      word: 'travailler',
      partOfSpeech: 'verb',
    });
    assert.equal(detConjugated.detected, true);
    assert.equal(detConjugated.isInflected, true);
    assert.equal(detConjugated.missingAccent, false);

    const detIrregularPlural = detectTargetWordInText('Mes travaux avancent vite.', {
      word: 'travail',
      partOfSpeech: 'noun',
      irregularPlural: 'travaux',
    });
    assert.equal(detIrregularPlural.detected, true);
    assert.equal(detIrregularPlural.isInflected, true);

    const scoreRes = calculateDeterministicScore("J'ai pris un cafe à la maison ce matin.", {
      level: 1,
      minWords: 5,
      requiredWords: [],
      targetCatalogueWords: [
        { word: 'café', partOfSpeech: 'noun', english: 'coffee' },
        { word: 'maison', partOfSpeech: 'noun', english: 'house' },
      ],
    });
    assert.equal(scoreRes.breakdown.catalogueWordsFound, 2);
    assert.equal(scoreRes.breakdown.catalogueMissingAccentCount, 1);
    assert.ok(scoreRes.breakdown.accentCorrections.some((c) => c.fixed === 'café'));
  });

  test('fixes bonjour POS/plural defect, validates irregular noun hints, and conditionally renders conjugation banner', () => {
    assert.equal(normalizeFrenchPartOfSpeech('bonjour', 'noun'), 'interjection');
    assert.deepEqual(
      generateAcceptedFrenchForms({ word: 'bonjour', partOfSpeech: 'noun', acceptedForms: ['bonjour', 'bonjours'] }),
      ['bonjour']
    );
    const hint = buildTargetWordHint({ word: 'travail', partOfSpeech: 'noun', irregularPlural: 'travaux' });
    assert.ok(hint.includes('travaux'));

    assert.equal(
      getAcceptedFormsBannerText([{ word: 'bonjour', partOfSpeech: 'interjection' }, { word: 'maison', partOfSpeech: 'noun' }]),
      'Singular, plural, and agreement forms accepted'
    );
    assert.equal(
      getAcceptedFormsBannerText([{ word: 'maison', partOfSpeech: 'noun' }, { word: 'aller', partOfSpeech: 'verb' }]),
      'Inflected and conjugated forms accepted'
    );
  });

  test('defaults to "Raconte ta journée" with level tense scaling, prioritizes SRS words, and records errorPatterns + SRS misses', async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const t1 = resolveWritingTenseRequirement(1);
    const t2 = resolveWritingTenseRequirement(2);
    const t4 = resolveWritingTenseRequirement(4);
    assert.match(t1.tenseLabel, /Présent/i);
    assert.match(t2.tenseLabel, /Passé composé/i);
    assert.match(t4.tenseLabel, /Futur simple/i);

    await MissedWord.create({
      userId: testUserId,
      language: 'french',
      word: 'fenêtre',
      normalizedWord: 'fenêtre',
      translation: 'window',
      meaning: 'window',
      errorType: 'accent_error',
      mastered: false,
      nextReviewAt: new Date(Date.now() - 60000),
    });

    await TrackState.findOneAndUpdate(
      { userId: testUserId, track: 'french_writing' },
      { $set: { level: 1, timeScale: 1.0 } },
      { upsert: true }
    );

    const active = await getActiveWritingPrompt({ userId: testUserId });
    assert.equal(active.prompt.title, 'Raconte ta journée');
    assert.equal(active.prompt.category, 'daily_narration');
    assert.equal(active.prompt.targetCatalogueWords.length, 3);
    assert.ok(
      active.prompt.targetCatalogueWords.some((w) => w.word === 'fenêtre' && w.source === 'srs'),
      'Expected due SRS word fenêtre to be prioritized into the 3-word narration prompt'
    );

    // Check coherent theme selection for preferences prompt
    const prefWords = await fetchTargetCatalogueWordsForPrompt({
      level: 1,
      category: 'preferences',
      requiredWords: [],
    });
    assert.equal(prefWords.length, 3);
    assert.ok(prefWords.every((w) => ['daily_life', 'nature', 'abstract'].includes(w.theme)));

    // Submit using accent error on fenêtre and omitting 3rd word -> feeds MissedWord SRS & errorPatterns
    const [w1, w2, w3] = active.prompt.targetCatalogueWords;
    const sampleText = `Bonjour ! Aujourd'hui j'ouvre la fenetre dans ma maison et je commence doucement mes tâches de la journée sans précipitation pour bien réussir.`;
    const graded = await gradeAndRecordWritingSession({
      userId: testUserId,
      promptId: active.prompt.id,
      text: sampleText,
      clientElapsedMs: 22000,
      targetWords: [w1, w2, w3],
    });

    assert.ok(graded.errorPatterns.accents >= 1);
    assert.ok(Array.isArray(graded.wordUsage));
    assert.equal(graded.wordUsage.length, 3);
    assert.ok(graded.srsQueuedWords.includes('fenêtre'));

    const savedAttempt = await Attempt.findById(graded.sessionId).lean();
    assert.ok(savedAttempt.errorPatterns.accents >= 1);
  });

  test('migration dry-run, apply with backup export, idempotency, and rollback work cleanly', async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const dry = await planWritingMergeMigration();
    assert.ok(Array.isArray(dry.wordUpdates));
    assert.ok(Array.isArray(dry.promptUpserts));

    const applied = await applyWritingMergeMigration({ backupDir: tempBackupDir });
    assert.ok(fs.existsSync(applied.backupPath));

    const bonjourDoc = await Word.findOne({ french: 'bonjour' }).lean();
    assert.equal(bonjourDoc.partOfSpeech, 'interjection');
    assert.deepEqual(bonjourDoc.acceptedForms, ['bonjour']);

    const raconteDocs = await WritingPrompt.find({ category: 'daily_narration', isActive: true }).lean();
    assert.equal(raconteDocs.length, 5);

    // Rollback & re-apply keeps live DB in final migrated state
    const rolled = await rollbackWritingMergeMigration(applied.backupPath);
    assert.ok(rolled.restoredWordsCount >= 1);

    await applyWritingMergeMigration({ backupDir: tempBackupDir });
    const bonjourRestored = await Word.findOne({ french: 'bonjour' }).lean();
    assert.equal(bonjourRestored.partOfSpeech, 'interjection');
  });
});
