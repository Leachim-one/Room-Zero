import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ENGINE_CONFIG } from '../src/config/engine.config.js';
import {
  resolveWritingMinWords,
  gradeWritingSubmission,
  gradeAndRecordWritingSession,
} from '../src/services/gradingService.js';
import {
  evaluateFrenchStoryDictation,
  generateFrenchStoryDictation,
} from '../src/services/frenchDictationGenerator.js';
import { WritingPrompt } from '../src/models/WritingPrompt.js';
import { TrackState } from '../src/models/TrackState.js';
import { Attempt } from '../src/models/Attempt.js';
import { ProgressEvent } from '../src/models/ProgressEvent.js';
import { MissedWord } from '../src/models/MissedWord.js';
import { FrenchSentence } from '../src/models/FrenchSentence.js';
import { recordMissedWord } from '../src/services/missedWordSrs.service.js';

const testUserId = new mongoose.Types.ObjectId();
let createdPromptId = null;

describe('TG6 French Writing Criteria & Long Story Dictation Diff', () => {
  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await Promise.all([
        createdPromptId ? WritingPrompt.deleteOne({ _id: createdPromptId }) : Promise.resolve(),
        TrackState.deleteMany({ userId: testUserId }),
        Attempt.deleteMany({ userId: testUserId }),
        ProgressEvent.deleteMany({ userId: testUserId }),
        MissedWord.deleteMany({ userId: testUserId }),
      ]);
      await mongoose.disconnect();
    }
  });

  it('sets calibrated FRENCH_WRITING minWords targets across levels 1-5 (15, 50, 120, 250, 400)', () => {
    assert.equal(ENGINE_CONFIG.FRENCH_WRITING.LEVELS[1].minWords, 15);
    assert.equal(ENGINE_CONFIG.FRENCH_WRITING.LEVELS[2].minWords, 50);
    assert.equal(ENGINE_CONFIG.FRENCH_WRITING.LEVELS[3].minWords, 120);
    assert.equal(ENGINE_CONFIG.FRENCH_WRITING.LEVELS[4].minWords, 250);
    assert.equal(ENGINE_CONFIG.FRENCH_WRITING.LEVELS[5].minWords, 400);
    assert.equal(resolveWritingMinWords({ level: 4, minWords: 80 }), 250);
  });

  it('fails writing submissions under minWords and exposes criteriaBreakdown with reasons', async () => {
    const shortText =
      "Aujourd'hui je vais au marché pour acheter des fruits frais et parler avec mes amis.";
    const result = await gradeWritingSubmission({
      text: shortText,
      prompt: {
        level: 2,
        promptText: 'Décrivez votre journée typique en détail.',
        requiredWords: [],
        minWords: 50,
      },
    });

    assert.equal(result.passed, false);
    assert.ok(result.score < 70, `Score (${result.score}) must stay below 70 when under minWords`);
    assert.equal(result.criteriaBreakdown.wordCount.passed, false);
    assert.equal(result.criteriaBreakdown.wordCount.required, 50);
    assert.ok(result.criteriaBreakdown.wordCount.reason.includes('50'));
    assert.equal(result.criteriaBreakdown.capitalization.passed, true);
    assert.equal(result.criteriaBreakdown.punctuation.passed, true);
    assert.ok(result.criteriaBreakdown.orthographyAndAccents);
    assert.ok(result.criteriaBreakdown.grammarAndRegister);
  });

  it('persists Writing Attempt, blocks promotion under minWords, and emits ProgressEvent', async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(env.MONGODB_URI);
    }

    const prompt = await WritingPrompt.create({
      promptKey: `tg6_test_${Date.now()}`,
      level: 2,
      title: 'TG6 Test Essay',
      promptText: 'Racontez votre routine matinale.',
      promptEn: 'Describe your morning routine.',
      minWords: 50,
      requiredWords: [],
      category: 'daily_life',
      isActive: true,
    });
    createdPromptId = prompt._id;

    await TrackState.create({
      userId: testUserId,
      track: 'french_writing',
      level: 2,
      timeScale: 1.0,
    });

    const tooShort = "Je me réveille à sept heures. Ensuite, je prends mon café noir et je lis.";
    const gradedSession = await gradeAndRecordWritingSession({
      userId: testUserId,
      promptId: prompt._id,
      text: tooShort,
      clientElapsedMs: 25000,
    });

    assert.equal(gradedSession.passed, false);
    assert.ok(gradedSession.adaptation.newLevel <= 2);
    assert.equal(gradedSession.criteriaBreakdown.wordCount.passed, false);

    const events = await ProgressEvent.find({ userId: testUserId, module: 'writing' }).lean();
    assert.equal(events.length, 1);
    assert.equal(events[0].passed, false);
    assert.equal(events[0].kind, 'session_completed');
  });

  it('evaluates cohesive Long French Story Dictation with LCS word alignment & Accent Error detection', async () => {
    const expectedStory =
      "Chaque matin, Sophie va à l'école en autobus. Ensuite, elle prépare un café chaud près de la fenêtre. Enfin, elle étudie les mathématiques avec sérénité.";
    const submittedStory =
      "Chaque matin, Sophie va a l'ecole en autobus. Ensuite, elle prepare un cafe chaud près de la fenetre. Enfin, elle etudie avec calme.";

    const evalRes = evaluateFrenchStoryDictation(submittedStory, expectedStory);
    assert.ok(evalRes.sentenceCount >= 3);
    assert.ok(evalRes.accentErrorCount >= 4, `Expected multiple accent errors, got ${evalRes.accentErrorCount}`);
    assert.ok(evalRes.wrongCount >= 2, 'Omitted/substituted words detected without cascading errors');

    // Confirm specific tokens flagged accurately
    const ecoleDiff = evalRes.diffs.find((d) => d.cleanExpected === "l'école");
    assert.equal(ecoleDiff?.status, 'accent_error');
    assert.equal(ecoleDiff?.accentError, true);

    const chaqueDiff = evalRes.diffs.find((d) => d.cleanExpected === 'Chaque');
    assert.equal(chaqueDiff?.status, 'exact');

    const mathDiff = evalRes.diffs.find((d) => d.cleanExpected === 'mathématiques');
    assert.equal(mathDiff?.status, 'wrong');

    // Confirm missed words array feeds French SM-2 SRS deck
    assert.ok(evalRes.missedWords.some((m) => m.word === "l'école" && m.errorType === 'accent_error'));
    if (mongoose.connection.readyState === 1) {
      await recordMissedWord({
        userId: testUserId,
        language: 'french',
        word: "l'école",
        errorType: 'accent_error',
        source: 'story_dictation',
        enrichOnline: false,
      });
      const saved = await MissedWord.findOne({ userId: testUserId, language: 'french', word: "l'école" }).lean();
      assert.ok(saved);
    }

    // Confirm story generator serves >= 3 sentence cohesive paragraph
    const stories = await generateFrenchStoryDictation({ level: 3, refresh: false });
    assert.ok(stories.length >= 1);
    const sentences = stories[0].french.split(/[.!?]+/).filter((s) => s.trim().length > 0);
    assert.ok(sentences.length >= 3, `Expected >= 3 sentences, got ${sentences.length}`);
  });
});
