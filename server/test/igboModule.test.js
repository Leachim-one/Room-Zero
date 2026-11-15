import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { IgboItem } from '../src/models/IgboItem.js';
import { IgboProgress } from '../src/models/IgboProgress.js';
import { Attempt } from '../src/models/Attempt.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { MissedWord } from '../src/models/MissedWord.js';
import {
  stripIgboTones,
  normalizeIgbo,
  buildIgboSpellingBreakdown,
  createIgboItem,
  computeSM2,
  recordShadowingAttempt,
  evaluateTypedIgboAnswer,
  generateListenPickDrill,
  generateTypedIgboDrill,
} from '../src/services/igbo.service.js';
import {
  recordMissedWord,
  getMissedWordsQueue,
  reviewMissedWord,
} from '../src/services/missedWordSrs.service.js';

const testUserId = new mongoose.Types.ObjectId();
const createdItemIds = [];

describe('TG5 Igbo Module: Tone Evaluation, Verified Badges, SRS & Progress Events', () => {
  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        IgboItem.deleteMany({ _id: { $in: createdItemIds } }),
        IgboProgress.deleteMany({ userId: testUserId }),
        Attempt.deleteMany({ userId: testUserId }),
        ProgressEvent.deleteMany({ userId: testUserId }),
        MissedWord.deleteMany({ userId: testUserId }),
      ]);
      await mongoose.disconnect();
    }
  });

  it('strips Igbo tones and sub-dots while building orthographic breakdown cues', () => {
    assert.equal(stripIgboTones('Daalụ́'), 'daalu');
    assert.equal(stripIgboTones('Kèdụ̀ ka ị̀ mere?'), 'kedu ka i mere?');
    assert.equal(normalizeIgbo('  Ákwá  '), 'Ákwá');

    const breakdown = buildIgboSpellingBreakdown('Daalụ́');
    assert.ok(breakdown.includes('ụ'), 'Breakdown highlights sub-dotted vowel');
    assert.ok(breakdown.includes('Sub-dots'), 'Breakdown labels sub-dot cues');
  });

  it('evaluates exact tone match, missing-tones accepted flag, and mismatch', () => {
    const exact = evaluateTypedIgboAnswer('Kèdụ̀', 'Kèdụ̀');
    assert.equal(exact.isCorrect, true);
    assert.equal(exact.tonesMissing, false);

    const missingTones = evaluateTypedIgboAnswer('kedu', 'Kèdụ̀');
    assert.equal(missingTones.isCorrect, true);
    assert.equal(missingTones.tonesMissing, true);
    assert.ok(missingTones.feedback.toLowerCase().includes('tone'));

    const wrong = evaluateTypedIgboAnswer('ndị', 'Kèdụ̀');
    assert.equal(wrong.isCorrect, false);
    assert.equal(wrong.tonesMissing, false);

    const empty = evaluateTypedIgboAnswer('   ', 'Kèdụ̀');
    assert.equal(empty.isCorrect, false);
  });

  it('computes SM-2 intervals accurately across good and failed ratings', () => {
    const firstPass = computeSM2({ repetition: 0, interval: 1, efactor: 2.5, rating: 4 });
    assert.equal(firstPass.repetition, 1);
    assert.equal(firstPass.interval, 1);

    const secondPass = computeSM2({
      repetition: firstPass.repetition,
      interval: firstPass.interval,
      efactor: firstPass.efactor,
      rating: 4,
    });
    assert.equal(secondPass.repetition, 2);
    assert.equal(secondPass.interval, 6);

    const resetFail = computeSM2({ repetition: 3, interval: 15, efactor: 2.6, rating: 2 });
    assert.equal(resetFail.repetition, 0);
    assert.equal(resetFail.interval, 1);
  });

  it('defaults newly created user/AI Igbo items to verified: false and emits Igbo ProgressEvents & personal SRS', async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const userItem = await createIgboItem({
      igbo: 'Ndēwō_tg5test',
      english: 'Hello (tg5 verify test)',
      level: 7,
      type: 'word',
      source: 'user',
      userId: testUserId,
    });
    createdItemIds.push(userItem._id);
    assert.equal(userItem.verified, false, 'New user item must default to unverified');

    const aiItem = await createIgboItem({
      igbo: 'Ọ̀ dị mma_tg5test',
      english: 'It is fine (tg5 verify test)',
      level: 7,
      type: 'phrase',
      source: 'ai',
      userId: testUserId,
    });
    createdItemIds.push(aiItem._id);
    assert.equal(aiItem.verified, false, 'AI item must default to unverified');

    // Verify drill generators expose verified flag
    const typedDrill = await generateTypedIgboDrill({ level: 7 });
    assert.ok(Array.isArray(typedDrill.questions));
    if (typedDrill.questions.length > 0) {
      assert.equal(typeof typedDrill.questions[0].verified, 'boolean');
    }

    const listenDrill = await generateListenPickDrill({ level: 7 });
    if (listenDrill.questions.length > 0) {
      assert.equal(typeof listenDrill.questions[0].verified, 'boolean');
    }

    // Low shadowing rating (<3) must log Attempt + ProgressEvent (module: igbo) + MissedWord (language: igbo)
    const lowShadow = await recordShadowingAttempt({
      userId: testUserId,
      itemId: userItem._id,
      rating: 2,
      secondsSpoken: 8,
    });
    assert.equal(lowShadow.progress.lastRating, 2);

    const igboEvents = await ProgressEvent.find({ userId: testUserId, module: 'igbo' }).lean();
    assert.equal(igboEvents.length, 1);
    assert.equal(igboEvents[0].passed, false);

    const srsQueue = await getMissedWordsQueue(testUserId, 'igbo');
    assert.ok(
      srsQueue.due.some((card) => card.word === 'Ndēwō_tg5test' && card.language === 'igbo'),
      'Low shadowing rating queues Igbo item into personal SRS deck'
    );

    // High shadowing rating (>=3) logs passed ProgressEvent
    await recordShadowingAttempt({
      userId: testUserId,
      itemId: aiItem._id,
      rating: 5,
      secondsSpoken: 6,
    });
    const updatedEvents = await ProgressEvent.find({ userId: testUserId, module: 'igbo' }).lean();
    assert.equal(updatedEvents.length, 2);
    assert.ok(updatedEvents.some((e) => e.passed === true));

    // Manual personal SRS card grading works for Igbo
    const manualCard = await recordMissedWord({
      userId: testUserId,
      language: 'igbo',
      word: 'Àkwá_tg5srs',
      translation: 'Egg (high-low)',
      meaning: 'Egg (minimal tone pair)',
      spellingBreakdown: buildIgboSpellingBreakdown('Àkwá'),
      errorType: 'tones_missing',
      source: 'typed_drill',
      enrichOnline: false,
    });
    assert.equal(manualCard.language, 'igbo');

    const reviewed = await reviewMissedWord({
      userId: testUserId,
      missedWordId: manualCard._id,
      passed: true,
      quality: 4,
    });
    assert.equal(reviewed.repetitions, 1);
    assert.ok(reviewed.intervalDays >= 1);
  });
});
