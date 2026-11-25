import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { CS_USER_SCOPED_MODELS, MODULE_REGISTRY } from '../src/config/modules.js';
import { User } from '../src/models/User.js';
import { CurriculumLevel } from '../src/models/CurriculumLevel.js';
import { CsStageDefinition } from '../src/models/CsStageDefinition.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsLessonCache } from '../src/models/CsLessonCache.js';
import { CsConceptMastery } from '../src/models/CsConceptMastery.js';
import { seedCurriculum } from '../src/seeds/seedCurriculum.js';
import { seedCsStageDefinitions } from '../src/seeds/seedCsStages.js';
import {
  PRESEEDED_BEGINNER_LESSONS,
  getPreseededLessonVariant,
} from '../src/seeds/preseededBeginnerLessons.js';
import { evaluateLessonReadability } from '../src/services/csReadability.service.js';
import {
  seedPreseededLessons,
  getOrBuildLesson,
  buildRuleBasedCompliantLesson,
  stampLessonCodeExampleVerified,
  submitLessonRecapQuiz,
  runJsSnippetInVm,
  LESSON_VERSION,
} from '../src/services/csLesson.service.js';
import {
  CURATED_BEGINNER_PROJECT_CATALOG,
  getProjectCatalogForUser,
  checkProjectRequestGate,
} from '../src/services/csProjectGate.service.js';
import { executeMentorTool } from '../src/services/csMentorTools.service.js';

describe('CS-C4: Beginner Content, Plain-Language Lessons & Concept-Mastery Project Gates', () => {
  const createdUserIds = [];
  let server = null;
  let baseUrl = '';

  async function makeUser(tag) {
    const u = await User.create({
      name: `C4 ${tag}`,
      email: `cs_c4_${tag}_${Date.now()}_${Math.floor(Math.random() * 1000)}@roomzero.test`,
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
    await seedPreseededLessons();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api/v1/cs-mentor`;
  });

  after(async () => {
    for (const uid of createdUserIds) {
      await MODULE_REGISTRY.cs.reset(uid);
      await User.deleteOne({ _id: uid });
    }
    // Clean up any synthetic test topic entries added during C4 tests
    await CsLessonCache.deleteMany({ topicKey: { $in: ['synthetic:c4:test', 'l0:t:10', 'l8:t:0'] } });
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C4-01: All 8 pre-seeded beginner lessons pass word-count + FK grade targets across 3 depths and all 16 code examples match stdout', () => {
    assert.equal(PRESEEDED_BEGINNER_LESSONS.length, 8);
    const depths = ['standard', 'simpler', 'deeper'];
    let verifiedSnippetsCount = 0;

    for (const entry of PRESEEDED_BEGINNER_LESSONS) {
      for (const depth of depths) {
        const variant = getPreseededLessonVariant(entry.topicKey, depth);
        assert.ok(variant, `Variant missing for ${entry.topicKey} (${depth})`);

        const ev = evaluateLessonReadability(variant.sections, depth);
        assert.equal(
          ev.passesAll,
          true,
          `Readability gate failed for ${entry.topicKey} [${depth}]: ${JSON.stringify(ev)}`
        );

        assert.ok(variant.sections.walkthroughSteps?.length >= 3);
        assert.ok(variant.sections.commonMistakes?.length >= 2);
        assert.ok(variant.sections.exercises?.length >= (depth === 'simpler' ? 2 : 3));
        assert.equal(variant.sections.recapQuiz?.length, 3);
        assert.ok(variant.sections.glossary?.length >= 3);

        if (depth === 'standard') {
          for (const ex of variant.codeExamples || []) {
            const actualOut = runJsSnippetInVm(ex.code);
            assert.equal(
              actualOut.trim(),
              String(ex.expectedOutput || '').trim(),
              `Code mismatch on ${entry.topicKey} ${ex.id}`
            );
            verifiedSnippetsCount++;
          }
        }
      }
    }

    assert.equal(verifiedSnippetsCount, 16);
  });

  test('C4-02: Caching, in-flight deduplication, rule fallback compliance, and Reset preserves global CsLessonCache', async () => {
    const user = await makeUser('cache');
    await CsLessonCache.deleteMany({ topicKey: 'l0:t:10', version: LESSON_VERSION });

    // Concurrent calls for unseeded topic l0:t:10 (closures) with useLlm=false test deduplication + rule fallback
    const [resA, resB] = await Promise.all([
      getOrBuildLesson({ topicKey: 'l0:t:10', depthLevel: 'standard', useLlm: false, skipPrefetch: true }),
      getOrBuildLesson({ topicKey: 'l0:t:10', depthLevel: 'standard', useLlm: false, skipPrefetch: true }),
    ]);

    assert.ok(resA.lesson && resB.lesson);
    assert.equal(resA.lesson.topicKey, 'l0:t:10');
    assert.equal(resA.lesson.readabilityPassed, true);
    assert.equal(resA.lesson.generatedBy, 'rule_fallback');
    assert.ok(resA.deduplicated || resB.deduplicated, 'Second concurrent call should deduplicate in flight');

    // Subsequent fetch hits DB cache cleanly
    const cachedRes = await getOrBuildLesson({
      topicKey: 'l0:t:10',
      depthLevel: 'standard',
      useLlm: false,
      skipPrefetch: true,
    });
    assert.equal(cachedRes.cacheHit, true);

    // Non-JS curriculum level l8 topic rule fallback also satisfies readability
    const l8Built = buildRuleBasedCompliantLesson(
      {
        topicKey: 'l8:t:0',
        stageId: 's_l8',
        stageTitle: 'Backend APIs & HTTP',
        title: 'REST endpoints & JSON status codes',
        summary: 'Design clean API routes and HTTP responses',
      },
      'deeper'
    );
    assert.equal(l8Built.readabilityPassed, true);
    assert.ok(l8Built.wordCount >= 750 && l8Built.wordCount <= 1500);

    // Ensure CsLessonCache is NOT in user-scoped reset list & survives CS reset
    assert.equal(CS_USER_SCOPED_MODELS.includes('CsLessonCache'), false);

    await CsConceptMastery.create({
      userId: user._id,
      conceptId: 'js_variables',
      stageId: 's1_js_vars',
      masteryScore: 55,
      sources: ['lesson'],
    });
    await MODULE_REGISTRY.cs.reset(user._id);

    const remainingUserMastery = await CsConceptMastery.countDocuments({ userId: user._id });
    assert.equal(remainingUserMastery, 0);

    const cachedLessonStillExists = await CsLessonCache.countDocuments({
      topicKey: 'l0:t:0',
      generatedBy: 'pre_seeded',
    });
    assert.ok(cachedLessonStillExists >= 3, 'Global pre-seeded lessons must survive user CS reset');
  });

  test('C4-03: Strict sandbox output verification + 3-question recap quiz mastery cap at 65', async () => {
    const user = await makeUser('verify_quiz');

    // Reset l0:t:10 verified flag via synthetic copy or fresh example
    await CsLessonCache.deleteOne({ topicKey: 'synthetic:c4:test', version: LESSON_VERSION });
    const built = buildRuleBasedCompliantLesson(
      {
        topicKey: 'synthetic:c4:test',
        stageId: 's1_js_vars',
        stageTitle: 'JavaScript Basics I',
        title: 'Synthetic Variable Verification Topic',
        summary: 'Check sandbox stamping',
      },
      'standard'
    );
    await CsLessonCache.create(built);

    const targetExample = built.codeExamples[0];

    // Mismatched output must NOT stamp verified=true
    const mismatchRes = await stampLessonCodeExampleVerified({
      topicKey: 'synthetic:c4:test',
      depthLevel: 'standard',
      exampleId: targetExample.id,
      actualOutput: 'WRONG_OUTPUT_123',
      sandboxVersion: 'iframe-worker-v1',
    });
    assert.equal(mismatchRes.matched, false);
    assert.equal(mismatchRes.verified, false);

    // Exact output MUST stamp verified=true & sandboxVersion
    const matchRes = await stampLessonCodeExampleVerified({
      topicKey: 'synthetic:c4:test',
      depthLevel: 'standard',
      exampleId: targetExample.id,
      actualOutput: targetExample.expectedOutput,
      sandboxVersion: 'iframe-worker-v1',
    });
    assert.equal(matchRes.matched, true);
    assert.equal(matchRes.verified, true);
    assert.equal(matchRes.sandboxVersion, 'iframe-worker-v1');

    // Recap quiz on l0:t:0 with all correct answers caps lesson mastery at 65 with sources:['lesson']
    const { lesson } = await getOrBuildLesson({
      topicKey: 'l0:t:0',
      depthLevel: 'standard',
      useLlm: false,
      skipPrefetch: true,
    });
    const correctAnswers = lesson.sections.recapQuiz.map((q) => ({
      qId: q.qId,
      selectedIndex: q.correctIndex,
    }));

    const quizRes = await submitLessonRecapQuiz({
      userId: user._id,
      topicKey: 'l0:t:0',
      depthLevel: 'standard',
      answers: correctAnswers,
    });
    assert.equal(quizRes.scorePct, 100);
    assert.equal(quizRes.passed, true);
    assert.equal(quizRes.masteryCapFromLesson, 65);
    assert.ok(quizRes.updatedConcepts.length >= 1);
    assert.equal(quizRes.updatedConcepts[0].conceptId, 'js_variables');
    assert.equal(quizRes.updatedConcepts[0].masteryScore, 65);
    assert.ok(quizRes.updatedConcepts[0].sources.includes('lesson'));
  });

  test('C4-04: Concept-mastery project gates block calculators on Stage 1 & at 65% mastery, unlock ONLY at Stage 3 + >=70% across required concepts', async () => {
    const user = await makeUser('gates');
    assert.equal(CURATED_BEGINNER_PROJECT_CATALOG.length, 8);

    // 1. Fresh user on Stage 1: l0:p:0 is locked
    const catStage1 = await getProjectCatalogForUser(user._id, 'Africa/Lagos');
    const calcGate1 = catStage1.projects.find((p) => p.id === 'l0:p:0');
    assert.ok(calcGate1);
    assert.equal(calcGate1.locked, true);
    assert.equal(calcGate1.allowed, false);
    assert.equal(calcGate1.stageReady, false);
    assert.ok(
      calcGate1.safeAlternative.includes('JavaScript Basics I'),
      `Stage 1 safeAlternative should reference active Stage 1, got: ${calcGate1.safeAlternative}`
    );

    // 2. Even if Stage 3 becomes in_progress, 65% mastery (recap quiz alone) stays below 70% bar -> STILL LOCKED
    await CsStageProgress.updateMany(
      { userId: user._id, stageId: { $in: ['s1_js_vars', 's2_js_ops'] } },
      { $set: { status: 'passed' } }
    );
    await CsStageProgress.updateOne(
      { userId: user._id, stageId: 's3_js_cond' },
      { $set: { status: 'in_progress' } }
    );

    const calcConcepts = ['js_variables', 'js_types', 'js_strings', 'js_coercion', 'js_operators', 'js_conditionals'];
    for (const cId of calcConcepts) {
      await CsConceptMastery.findOneAndUpdate(
        { userId: user._id, conceptId: cId },
        { $set: { stageId: 's3_js_cond', masteryScore: 65, sources: ['lesson'] } },
        { upsert: true }
      );
    }

    const req65 = await checkProjectRequestGate(user._id, {
      query: 'help me build a calculator app',
      timezone: 'Africa/Lagos',
    });
    assert.equal(req65.matched, true);
    assert.equal(req65.project.id, 'l0:p:0');
    assert.equal(req65.allowed, false);
    assert.equal(req65.locked, true);
    assert.equal(req65.missingConcepts.length, 6);
    assert.ok(req65.refusalReason.includes('Grade & Tip Calculator'));

    // 3. Raise all 6 calculator concepts to 75% (Stage Test level >= 70%) -> l0:p:0 unlocks cleanly while l0:p:1 stays locked!
    for (const cId of calcConcepts) {
      await CsConceptMastery.updateOne(
        { userId: user._id, conceptId: cId },
        { $set: { masteryScore: 75 }, $addToSet: { sources: 'stage_test' } }
      );
    }

    const catUnlocked = await getProjectCatalogForUser(user._id, 'Africa/Lagos');
    const calcUnlocked = catUnlocked.projects.find((p) => p.id === 'l0:p:0');
    const domTodoStillLocked = catUnlocked.projects.find((p) => p.id === 'l0:p:1');
    assert.equal(calcUnlocked.allowed, true);
    assert.equal(calcUnlocked.locked, false);
    assert.equal(domTodoStillLocked.allowed, false);
    assert.equal(domTodoStillLocked.locked, true);

    // 4. Mentor tool open_lesson emits enriched beginner LessonCard metadata
    const toolRes = await executeMentorTool({
      userId: user._id,
      user,
      toolName: 'open_lesson',
      rawArgs: { topicId: 'l0:t:0', depth: 'simpler' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(toolRes.ok, true);
    assert.equal(toolRes.card?.type, 'lesson');
    assert.equal(toolRes.card?.depth, 'simpler');
    assert.ok(toolRes.card?.wordCount >= 320);
    assert.ok(toolRes.card?.fleschKincaidGrade <= 6.5);
  });

  test('C4-05: HTTP API contracts work end-to-end for /lessons/* and /projects/*', async () => {
    const user = await makeUser('http');
    const token = jwt.sign({ userId: user._id.toString() }, env.JWT_SECRET, { expiresIn: '1h' });
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 1. Open Lesson
    const openRes = await fetch(`${baseUrl}/lessons/open`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ topicKey: 'l0:t:0', depthLevel: 'simpler' }),
    });
    assert.equal(openRes.status, 200);
    const openJson = await openRes.json();
    const lesson = openJson.data?.lesson;
    assert.equal(lesson.topicKey, 'l0:t:0');
    assert.equal(lesson.depthLevel, 'simpler');
    assert.ok(lesson.fleschKincaidGrade <= 6.5);

    // 2. Verify Example
    const ex0 = lesson.codeExamples[0];
    const verifyRes = await fetch(`${baseUrl}/lessons/verify-example`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        topicKey: 'l0:t:0',
        depthLevel: 'simpler',
        exampleId: ex0.id,
        actualOutput: ex0.expectedOutput,
        sandboxVersion: 'iframe-worker-v1',
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.data?.matched, true);
    assert.equal(verifyJson.data?.verified, true);

    // 3. Submit Recap Quiz
    const answers = lesson.sections.recapQuiz.map((q) => ({
      qId: q.qId,
      selectedIndex: q.correctIndex,
    }));
    const quizRes = await fetch(`${baseUrl}/lessons/recap-quiz`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        topicKey: 'l0:t:0',
        depthLevel: 'simpler',
        answers,
      }),
    });
    assert.equal(quizRes.status, 200);
    const quizJson = await quizRes.json();
    assert.equal(quizJson.data?.scorePct, 100);
    assert.equal(quizJson.data?.updatedConcepts?.[0]?.masteryScore, 65);

    // 4. GET /projects/catalog & POST /projects/gate-check
    const catRes = await fetch(`${baseUrl}/projects/catalog`, { headers });
    assert.equal(catRes.status, 200);
    const catJson = await catRes.json();
    assert.ok(catJson.data?.projects?.length >= 8);
    assert.equal(catJson.data?.minMasteryPct, 70);

    const gateRes = await fetch(`${baseUrl}/projects/gate-check`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: 'build a calculator' }),
    });
    assert.equal(gateRes.status, 200);
    const gateJson = await gateRes.json();
    assert.equal(gateJson.data?.matched, true);
    assert.equal(gateJson.data?.allowed, false);
    assert.ok(gateJson.data?.refusalReason?.length > 15);
  });
});
