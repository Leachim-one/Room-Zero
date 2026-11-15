import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { DictionaryWord } from '../src/models/DictionaryWord.js';
import { MissedWord } from '../src/models/MissedWord.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { TrackState } from '../src/models/TrackState.js';
import { Attempt } from '../src/models/Attempt.js';
import {
  DICTIONARY_SOURCES,
  filterQualityWord,
  mapFrequencyToDifficulty,
  buildSpellingBreakdown,
  getDynamicWords,
  lookupMeaningAndUseCase,
} from '../src/services/dictionary.service.js';
import {
  computeSm2Next,
  recordMissedWord,
  getMissedWordsQueue,
  reviewMissedWord,
} from '../src/services/missedWordSrs.service.js';
import {
  generateWorkingMemoryDrill,
  generateLogicDrill,
  generateProcessingSpeedDrill,
} from '../src/services/drillGenerator.js';

const testUserId = new mongoose.Types.ObjectId();
const seededTestWords = ['luminescencetest', 'clartétest', 'missedwordtest'];

describe('TG4 Dynamic Word Engine, SM-2 SRS & Cognitive Drills', () => {
  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        DictionaryWord.deleteMany({ word: { $in: seededTestWords } }),
        MissedWord.deleteMany({ userId: testUserId }),
        ProgressEvent.deleteMany({ userId: testUserId }),
        TrackState.deleteMany({ userId: testUserId }),
        Attempt.deleteMany({ userId: testUserId }),
      ]);
      await mongoose.disconnect();
    }
  });

  it('exposes free dictionary sources with verified licenses and zero hardcoded word lists', () => {
    assert.ok(DICTIONARY_SOURCES.length >= 4);
    DICTIONARY_SOURCES.forEach((src) => {
      assert.equal(src.free, true);
      assert.equal(src.requiresKey, false);
      assert.ok(src.license.length > 3);
    });

    // Verify dictionary service and spelling generators have no hardcoded multi-word static arrays
    const filesToAudit = [
      path.resolve('src/services/dictionary.service.js'),
      path.resolve('src/services/frenchSpellingGenerator.js'),
      path.resolve('src/services/englishSpellingGenerator.js'),
    ];
    for (const fPath of filesToAudit) {
      const code = fs.readFileSync(fPath, 'utf8');
      assert.equal(
        /const\s+(STATIC_|WORD_LIST|ENGLISH_WORDS|FRENCH_WORDS)\s*=\s*\[/i.test(code),
        false,
        `${path.basename(fPath)} must not define hardcoded word banks`
      );
    }
  });

  it('filters out proper nouns, archaic/offensive words, and malformed tokens', () => {
    assert.equal(filterQualityWord({ word: 'Paris' }, 'fr'), false);
    assert.equal(filterQualityWord({ word: 'london', tags: ['prop'] }, 'en'), false);
    assert.equal(
      filterQualityWord({ word: 'quoth', defs: ['n\t(archaic) spoke'] }, 'en'),
      false
    );
    assert.equal(
      filterQualityWord({ word: 'badterm', definition: 'offensive slur used online' }, 'en'),
      false
    );
    assert.equal(filterQualityWord({ word: 'ab' }, 'en'), false); // < 3 chars
    assert.equal(filterQualityWord({ word: 'horizon', tags: ['n', 'f:22.4'], defs: ['n\tline where sky meets earth'] }, 'en'), true);
    assert.equal(filterQualityWord({ word: 'étoile', definition: 'star in the sky' }, 'fr'), true);
  });

  it('maps word frequency/rank monotonically to difficulty levels 1..6', () => {
    const highFreq = mapFrequencyToDifficulty({ perMillion: 120, word: 'house' });
    const midFreq = mapFrequencyToDifficulty({ perMillion: 8, word: 'lantern' });
    const rareFreq = mapFrequencyToDifficulty({ perMillion: 0.2, word: 'ephemeral' });
    assert.ok(highFreq <= midFreq);
    assert.ok(midFreq <= rareFreq);
    assert.ok(highFreq >= 1 && rareFreq <= 6);

    assert.equal(mapFrequencyToDifficulty({ rank: 100, word: 'maison' }), 1);
    assert.equal(mapFrequencyToDifficulty({ rank: 4500, word: 'crépuscule' }), 5);
  });

  it('builds algorithmic spelling breakdown with accents and double-letter cues', () => {
    const frBreak = buildSpellingBreakdown('connaissance', 'fr');
    assert.ok(frBreak.includes('·'));
    assert.ok(frBreak.includes('Doubles: nn, ss'));

    const accBreak = buildSpellingBreakdown('événement', 'fr');
    assert.ok(accBreak.includes('Accents: é'));
  });

  it('fetches online via mocked fetcher, caches in MongoDB, and degrades gracefully offline', async () => {
    await mongoose.connect(env.MONGODB_URI);
    await DictionaryWord.deleteMany({ word: { $in: seededTestWords } });

    const mockOnlineFetcher = async (url) => {
      if (url.includes('api.datamuse.com')) {
        return [
          {
            word: 'luminescencetest',
            tags: ['n', 'f:1.5'],
            defs: ['n\tEmission of light not caused by heat.'],
          },
        ];
      }
      if (url.includes('api.dictionaryapi.dev')) {
        return [
          {
            phonetics: [{ text: '/ˌluːmɪˈnɛsəns/', audio: 'https://example.test/lum.mp3' }],
            meanings: [
              {
                partOfSpeech: 'noun',
                definitions: [
                  {
                    definition: 'Cold emission of light from a substance.',
                    example: 'Fireflies produce biological luminescence.',
                  },
                ],
              },
            ],
          },
        ];
      }
      return [];
    };

    const onlineRes = await getDynamicWords({
      language: 'en',
      level: 4,
      count: 1,
      forceOnline: true,
      fetcher: mockOnlineFetcher,
    });

    assert.equal(onlineRes.offlineFallback, false);
    assert.ok(onlineRes.words.some((w) => w.word === 'luminescencetest'));

    const cachedDoc = await DictionaryWord.findOne({ language: 'en', word: 'luminescencetest' });
    assert.ok(cachedDoc, 'Online word must be persisted in DictionaryWord cache');

    // Now simulate complete network failure -> must degrade gracefully to MongoDB cache
    const failingFetcher = async () => {
      throw new Error('ENOTFOUND offline simulation');
    };
    const offlineRes = await getDynamicWords({
      language: 'en',
      level: 4,
      count: 4,
      forceOnline: true,
      fetcher: failingFetcher,
    });
    assert.equal(offlineRes.offlineFallback, true);
    assert.ok(offlineRes.words.length >= 1, 'Offline mode serves previously cached words');

    // Meaning / Use Case lookup works even on a word answered right
    const lookup = await lookupMeaningAndUseCase('luminescencetest', 'en', failingFetcher);
    assert.ok(lookup.meaning.length > 5);
    assert.ok(lookup.spellingBreakdown.includes('·'));
  });

  it('updates SM-2 intervals strictly and persists MissedWord + TG0 ProgressEvent', async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    // Pure SM-2 step verification
    const step1 = computeSm2Next({ repetitions: 0, intervalDays: 1, easeFactor: 2.5, quality: 4 });
    assert.equal(step1.repetitions, 1);
    assert.equal(step1.intervalDays, 1);

    const step2 = computeSm2Next({ repetitions: 1, intervalDays: 1, easeFactor: step1.easeFactor, quality: 5 });
    assert.equal(step2.repetitions, 2);
    assert.equal(step2.intervalDays, 6);

    const step3 = computeSm2Next({ repetitions: 2, intervalDays: 6, easeFactor: step2.easeFactor, quality: 4 });
    assert.equal(step3.repetitions, 3);
    assert.ok(step3.intervalDays > 6);

    const reset = computeSm2Next({ repetitions: 3, intervalDays: 15, easeFactor: 2.5, quality: 1 });
    assert.equal(reset.repetitions, 0);
    assert.equal(reset.intervalDays, 1);

    // Record missed word in MongoDB SRS deck
    const missedDoc = await recordMissedWord({
      userId: testUserId,
      language: 'french',
      word: 'clartétest',
      meaning: 'clarity and brightness',
      exampleSentence: 'Sa clartétest impressionne.',
      submittedAnswer: 'clartetest',
      errorType: 'accents',
      source: 'drill',
      enrichOnline: false,
    });
    assert.ok(missedDoc._id);
    assert.ok(missedDoc.spellingBreakdown.includes('Accents: é'));

    const queue = await getMissedWordsQueue(testUserId, 'french');
    assert.ok(queue.dueCount >= 1);

    // Grade pass -> pushes nextReviewAt into future & writes TG0 ProgressEvent
    const reviewed = await reviewMissedWord({
      userId: testUserId,
      missedWordId: missedDoc._id,
      passed: true,
      quality: 4,
      userTz: 'Africa/Lagos',
    });
    assert.equal(reviewed.repetitions, 1);
    assert.ok(reviewed.nextReviewAt.getTime() > Date.now());

    const events = await ProgressEvent.find({ userId: testUserId, module: 'languages' }).lean();
    assert.ok(events.length >= 1, 'SRS review emits TG0 ProgressEvent');
  });

  it('generates server-side cognitive drills without leaking expected answers', () => {
    const wm = generateWorkingMemoryDrill(4, 1.0);
    assert.equal(wm.questionCount, 10);
    assert.equal(wm.clientQuestions.length, 10);
    wm.clientQuestions.forEach((q) => {
      assert.equal(q.displayMode, 'working_memory');
      assert.equal(q.expectedAnswer, undefined);
      assert.ok(q.flashSequence.length >= 5);
    });

    const lg = generateLogicDrill(3, 1.0);
    assert.equal(lg.questionCount, 10);
    lg.clientQuestions.forEach((q, idx) => {
      assert.equal(q.displayMode, 'logic');
      assert.equal(q.expectedAnswer, undefined);
      assert.ok(String(lg.questionsWithAnswers[idx].expectedAnswer).length >= 1);
    });

    const ps = generateProcessingSpeedDrill(2, 1.0);
    assert.equal(ps.questionCount, 10);
    ps.clientQuestions.forEach((q, idx) => {
      assert.equal(q.displayMode, 'processing_speed');
      assert.equal(q.expectedAnswer, undefined);
      assert.ok(String(ps.questionsWithAnswers[idx].expectedAnswer).length >= 1);
    });
  });
});
