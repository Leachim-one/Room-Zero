import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { setClockOverride, resetClockOverride } from '../src/services/csClock.service.js';
import { CurriculumLevel } from '../src/models/CurriculumLevel.js';
import { CsStageDefinition } from '../src/models/CsStageDefinition.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsStageTestAttempt } from '../src/models/CsStageTestAttempt.js';
import { CsQuestionFingerprint } from '../src/models/CsQuestionFingerprint.js';
import { CsFailedTestLog } from '../src/models/CsFailedTestLog.js';
import { CsRevisionTask } from '../src/models/CsRevisionTask.js';
import { CsConceptMastery } from '../src/models/CsConceptMastery.js';
import { User } from '../src/models/User.js';
import { seedCurriculum } from '../src/seeds/seedCurriculum.js';
import { seedCsStageDefinitions } from '../src/seeds/seedCsStages.js';
import { toggleProgress } from '../src/services/curriculum.service.js';
import {
  normalizePromptText,
  computePromptHash,
  computeJaccardSimilarity,
  isDuplicateQuestion,
} from '../src/services/csTestFingerprint.service.js';
import {
  generateUniqueQuestion,
  gradeShortExplanationDeterministic,
} from '../src/services/csQuestionBank.service.js';
import {
  startStageTest,
  gradeAndSubmitStageTest,
  completeRevisionTask,
  sanitizeAttemptForClient,
} from '../src/services/csStageTest.service.js';
import { executeMentorTool } from '../src/services/csMentorTools.service.js';

describe('CS-C3: Non-Repeating Stage Tests, Sandbox Grading, Revision Loop & Concept Mastery', () => {
  const createdUserIds = [];

  async function makeUser(tag) {
    const u = await User.create({
      name: `C3 ${tag}`,
      email: `cs_c3_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    createdUserIds.push(u._id);
    return u;
  }

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }
    const lvlCount = await CurriculumLevel.countDocuments();
    if (lvlCount < 35) {
      await seedCurriculum();
    }
    const defCount = await CsStageDefinition.countDocuments();
    if (defCount < 42) {
      await seedCsStageDefinitions();
    }
  });

  afterEach(() => {
    resetClockOverride();
  });

  after(async () => {
    resetClockOverride();
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid);
      await User.deleteOne({ _id: uid });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C3-01: Fingerprinting catches exact + trigram duplicates & generates 125 unique non-repeating questions (< 0.65 Jaccard)', () => {
    const exact1 = computePromptHash('Choose between const and let: const a = 5 === 5?');
    const exact2 = computePromptHash('choose between const and let const a = 5 === 5');
    assert.equal(exact1, exact2);
    assert.notEqual(
      normalizePromptText('5 === 5'),
      normalizePromptText('5 == 5'),
      'Operators === and == must remain distinguishable after normalization'
    );

    const existingSample = [
      generateUniqueQuestion({
        stageId: 's1_js_vars',
        stageTitle: 'JavaScript Basics I',
        conceptId: 'js_variables',
        questionType: 'mcq',
        existingFingerprints: [],
      }),
    ];
    const paraphraseCheck = isDuplicateQuestion(
      existingSample[0].prompt.replace('keyword', 'declaration keyword'),
      existingSample,
      0.65
    );
    assert.equal(paraphraseCheck.duplicate, true);
    assert.ok(paraphraseCheck.maxSimilarity >= 0.65);

    // Generate 125 questions across all 5 question types
    const generated = [];
    const types = ['mcq', 'predict_output', 'fix_bug', 'short_explanation', 'coding'];
    for (let i = 0; i < 125; i += 1) {
      const q = generateUniqueQuestion({
        stageId: 's1_js_vars',
        stageTitle: 'JavaScript Basics I: Variables, Types & Strings',
        conceptId: ['js_variables', 'js_types', 'js_strings'][i % 3],
        questionType: types[i % types.length],
        existingFingerprints: generated,
        seedOffset: i,
      });
      generated.push(q);
    }

    assert.equal(generated.length, 125);
    const uniqueHashes = new Set(generated.map((q) => q.fingerprintHash));
    assert.equal(uniqueHashes.size, 125, 'All 125 generated prompts must have distinct SHA-256 hashes');

    let maxPairSim = 0;
    for (let i = 0; i < generated.length; i += 1) {
      for (let j = i + 1; j < generated.length; j += 1) {
        const sim = computeJaccardSimilarity(generated[i].tokenTrigrams, generated[j].tokenTrigrams);
        if (sim > maxPairSim) maxPairSim = sim;
        assert.ok(
          sim < 0.65,
          `Found paraphrased collision (${sim.toFixed(3)}) between #${i} and #${j}`
        );
      }
    }
    assert.ok(maxPairSim < 0.65);
  });

  test('C3-02: Fail -> FailedTestLog + Gated Revision -> Wrong/Right Check -> Unique Retest -> Pass Unlocks Stage 2', async () => {
    const user = await makeUser('fail_revise_pass');
    setClockOverride('2026-11-20T10:00:00Z');

    // Finish Stage 1 topics -> ready_for_test
    for (const tid of ['l0:t:0', 'l0:t:1', 'l0:t:4']) {
      await toggleProgress({
        userId: user._id,
        itemId: tid,
        itemType: 'topic',
        levelId: 'l0',
        completed: true,
        userTimezone: 'Africa/Lagos',
      });
    }

    const att1Start = await startStageTest(user._id, 's1_js_vars', { useLlm: false });
    assert.equal(att1Start.attempt.attemptNumber, 1);
    assert.equal(att1Start.attempt.questions.length, 5);
    // In-progress attempt must never leak correctIndex or expectedOutput
    assert.equal(att1Start.attempt.questions[0].correctIndex, undefined);
    assert.equal(att1Start.attempt.questions[1].expectedOutput, undefined);

    const rawAtt1 = await CsStageTestAttempt.findById(att1Start.attempt._id).lean();
    assert.equal(rawAtt1.status, 'in_progress');

    // Reload resume idempotency: starting again while in_progress returns same attempt
    const resumed = await startStageTest(user._id, 's1_js_vars', { useLlm: false });
    assert.equal(String(resumed.attempt._id), String(att1Start.attempt._id));

    // Deliberately get only 1 question right -> 20% fail
    const failAnswers = rawAtt1.questions.map((q) => {
      if (q.type === 'mcq') return { qId: q.qId, response: q.correctIndex };
      return { qId: q.qId, response: 'wrong', sandboxReport: null };
    });

    const failRes = await gradeAndSubmitStageTest(
      user._id,
      rawAtt1._id,
      { answers: failAnswers },
      { useLlm: false }
    );
    assert.equal(failRes.passed, false);
    assert.equal(failRes.scorePct, 20);
    assert.ok(failRes.failedTestLog);
    assert.ok(failRes.revisionTasks.length >= 1);

    const stRevision = await CsStageProgress.findOne({ userId: user._id, stageId: 's1_js_vars' }).lean();
    assert.equal(stRevision.status, 'revision');

    // Retest blocked until ALL pending revision tasks are finished
    await assert.rejects(
      () => startStageTest(user._id, 's1_js_vars', { useLlm: false }),
      (err) => err?.details?.blockedByRevision === true
    );

    // Wrong check answer rejects completion
    const firstTask = failRes.revisionTasks[0];
    const wrongIdx = (firstTask.checkQuestion.correctIndex + 1) % firstTask.checkQuestion.choices.length;
    const wrongTry = await completeRevisionTask(user._id, firstTask._id, {
      selectedIndex: wrongIdx,
    });
    assert.equal(wrongTry.completed, false);
    assert.equal(wrongTry.correct, false);

    // Complete every pending task with its correct choice
    const pendingTasks = await CsRevisionTask.find({
      userId: user._id,
      stageId: 's1_js_vars',
      status: 'pending',
    }).lean();
    let lastCompleteRes = null;
    for (const t of pendingTasks) {
      lastCompleteRes = await completeRevisionTask(user._id, t._id, {
        selectedIndex: t.checkQuestion.correctIndex,
        learnerNote: 'Understood const vs let clearly now',
      });
      assert.equal(lastCompleteRes.completed, true);
    }
    assert.equal(lastCompleteRes.readyForRetest, true);

    // Attempt #2 unlocks and has ZERO overlapping prompts/hashes with Attempt #1
    const att2Start = await startStageTest(user._id, 's1_js_vars', { useLlm: false });
    assert.equal(att2Start.attempt.attemptNumber, 2);
    assert.equal(att2Start.isRetest, true);

    const att1Prompts = new Set(rawAtt1.questions.map((q) => normalizePromptText(q.prompt)));
    const att2Raw = await CsStageTestAttempt.findById(att2Start.attempt._id).lean();
    for (const q2 of att2Raw.questions) {
      assert.equal(
        att1Prompts.has(normalizePromptText(q2.prompt)),
        false,
        `Retest repeated prompt: ${q2.prompt}`
      );
      const dupAgainstAtt1 = isDuplicateQuestion(q2.prompt, rawAtt1.questions, 0.65);
      assert.equal(dupAgainstAtt1.duplicate, false);
    }

    // Answer ALL 5 Attempt #2 questions cleanly -> 100% pass
    const passAnswers = att2Raw.questions.map((q) => {
      if (q.type === 'mcq') return { qId: q.qId, response: q.correctIndex };
      if (q.type === 'predict_output') return { qId: q.qId, response: q.expectedOutput };
      if (q.type === 'fix_bug' || q.type === 'coding') {
        const total = (q.publicTestCases?.length || 0) + (q.hiddenTestCases?.length || 0);
        return {
          qId: q.qId,
          response: `function ${q.functionName}(a, b) { /* fixed */ return a; }`,
          sandboxReport: { ran: true, passedCount: total, totalCount: total, timedOut: false, error: null },
        };
      }
      const allKeywords = (q.rubricCriteria || []).flatMap((c) => c.keywords || []);
      return {
        qId: q.qId,
        response: `Here is my explanation covering ${allKeywords.join(' and ')} cleanly.`,
      };
    });

    const passRes = await gradeAndSubmitStageTest(
      user._id,
      att2Raw._id,
      { answers: passAnswers },
      { useLlm: false }
    );
    assert.equal(passRes.passed, true);
    assert.equal(passRes.scorePct, 100);
    assert.ok(passRes.unlockedNextStage);
    assert.equal(passRes.unlockedNextStage.stageId, 's2_js_ops');

    const resolvedLog = await CsFailedTestLog.findById(failRes.failedTestLog._id).lean();
    assert.ok(resolvedLog.resolvedByRetestAt, 'Passing retest must resolve prior failed test log');

    const s2 = await CsStageProgress.findOne({ userId: user._id, stageId: 's2_js_ops' }).lean();
    assert.equal(s2.status, 'active');

    const masteryRows = await CsConceptMastery.find({ userId: user._id }).lean();
    assert.ok(masteryRows.length >= 1);
  });

  test('C3-03: Server rejects missing/timed-out sandbox reports, unmodified starter code, gibberish explanations & double submit', async () => {
    const user = await makeUser('sandbox_validation');
    const started = await startStageTest(user._id, 's1_js_vars', { useLlm: false });
    const rawAtt = await CsStageTestAttempt.findById(started.attempt._id).lean();

    const suspiciousAnswers = rawAtt.questions.map((q) => {
      if (q.type === 'fix_bug') {
        // Untouched starterCode should score 0 even if client fakes passedCount
        return {
          qId: q.qId,
          response: q.starterCode,
          sandboxReport: { ran: true, passedCount: 4, totalCount: 4, timedOut: false, error: null },
        };
      }
      if (q.type === 'coding') {
        // Infinite loop timeout scores 0
        return {
          qId: q.qId,
          response: `function ${q.functionName}() { while(true){} }`,
          sandboxReport: { ran: true, passedCount: 4, totalCount: 4, timedOut: true, error: 'Timed out after 2000ms' },
        };
      }
      if (q.type === 'short_explanation') {
        return { qId: q.qId, response: 'abc' };
      }
      return { qId: q.qId, response: '' };
    });

    const graded = await gradeAndSubmitStageTest(
      user._id,
      rawAtt._id,
      { answers: suspiciousAnswers },
      { useLlm: false }
    );
    assert.equal(graded.scorePct, 0);
    assert.equal(graded.passed, false);

    // Double-submit rejected
    await assert.rejects(
      () => gradeAndSubmitStageTest(user._id, rawAtt._id, { answers: [] }, { useLlm: false }),
      /already been submitted/i
    );

    const detGibberish = gradeShortExplanationDeterministic('x', [
      { id: 'c1', description: 'Explain const', keywords: ['const'], weight: 20 },
    ]);
    assert.equal(detGibberish.earnedPoints, 0);

    // Sanitized graded attempt reveals explanations cleanly
    const cleanGraded = sanitizeAttemptForClient(graded.attempt);
    assert.equal(cleanGraded.status, 'graded');
  });

  test('C3-04: Mentor tools (start_stage_test & assign_revision) & Reset Registry wipe all 5 C3 models cleanly', async () => {
    const user = await makeUser('tools_and_reset');

    const revTool = await executeMentorTool({
      userId: user._id,
      user,
      toolName: 'assign_revision',
      rawArgs: { stageId: 's1_js_vars', concepts: ['js_variables'], note: 'Practice const first' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(revTool.ok, true);
    assert.equal(revTool.card?.type, 'revision');
    assert.ok(revTool.data.tasks.length >= 1);

    // Starting stage test via Mentor tool while revision is pending triggers honest gated_refusal
    const gatedTool = await executeMentorTool({
      userId: user._id,
      user,
      toolName: 'start_stage_test',
      rawArgs: { stageId: 's1_js_vars' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(gatedTool.ok, true);
    assert.equal(gatedTool.data.blockedByRevision, true);

    // Complete that revision task -> now start_stage_test tool creates a real attempt
    await completeRevisionTask(user._id, revTool.data.tasks[0]._id, {
      selectedIndex: revTool.data.tasks[0].checkQuestion.correctIndex,
    });
    const openTool = await executeMentorTool({
      userId: user._id,
      user,
      toolName: 'start_stage_test',
      rawArgs: { stageId: 's1_js_vars' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(openTool.ok, true);
    assert.equal(openTool.card?.type, 'stage_test');
    assert.equal(openTool.card?.ready, true);
    assert.ok(openTool.card?.attemptId);

    // Force a failed test log too before checking full Reset Registry wipe
    const att = await CsStageTestAttempt.findById(openTool.card.attemptId).lean();
    await gradeAndSubmitStageTest(user._id, att._id, { answers: [] }, { useLlm: false });

    assert.ok((await CsStageTestAttempt.countDocuments({ userId: user._id })) >= 1);
    assert.ok((await CsQuestionFingerprint.countDocuments({ userId: user._id })) >= 5);
    assert.ok((await CsFailedTestLog.countDocuments({ userId: user._id })) >= 1);
    assert.ok((await CsRevisionTask.countDocuments({ userId: user._id })) >= 1);
    assert.ok((await CsConceptMastery.countDocuments({ userId: user._id })) >= 1);

    await MODULE_REGISTRY.cs.reset(user._id);

    assert.equal(await CsStageTestAttempt.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsQuestionFingerprint.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsFailedTestLog.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsRevisionTask.countDocuments({ userId: user._id }), 0);
    assert.equal(await CsConceptMastery.countDocuments({ userId: user._id }), 0);
    // Global stage catalog remains untouched
    assert.ok((await CsStageDefinition.countDocuments()) >= 42);
  });
});
