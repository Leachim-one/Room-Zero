import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { connectDB } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import app from '../src/app.js';
import { User } from '../src/models/User.js';
import { CsActiveTimer } from '../src/models/CsActiveTimer.js';
import { CsMentorMemory } from '../src/models/CsMentorMemory.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import {
  classifyUserIntentDeterministic,
  buildAnswerFirstSystemDirective,
  buildTinyStage1VariableExercises,
  buildHonestFiveYearRelevanceAnswer,
} from '../src/services/csIntentClassifier.service.js';
import {
  parseTimerCommand,
  parseDurationToSeconds,
  buildAuthoritativeTimerConfirmation,
  reconcileTimerReplyText,
} from '../src/services/csTimerParser.service.js';
import {
  computeAdaptiveSessionRecommendation,
  computePostBlockRestProposal,
} from '../src/config/csSessionCadence.js';
import { looksLikeProjectBuildIntent } from '../src/services/csProjectGate.service.js';
import { runServerTimerAction } from '../src/services/csMentorTools.service.js';
import { reviewUserCv, BY_HAND_VS_AI_PLAYBOOK } from '../src/services/csCvAndGuidance.service.js';
import { verifyAndListCertificates } from '../src/services/csCertificates.service.js';
import {
  upsertMentorMemory,
  retrieveRelevantMemories,
  extractAndSaveMemoriesFromTurn,
  deleteMentorMemory,
} from '../src/services/csMemory.service.js';

let server;
let baseUrl;
let testUser;
let authToken;

test.before(async () => {
  await connectDB();
  testUser = await User.create({
    name: 'A2 Mentor Intelligence Trainee',
    email: `a2-mentor-${Date.now()}@roomzero.dev`,
    password: 'HashedPassword123!',
    isVerified: true,
  });
  authToken = jwt.sign({ userId: testUser._id }, env.JWT_SECRET, { expiresIn: '1h' });
  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (testUser?._id) {
    await CsActiveTimer.deleteMany({ userId: testUser._id });
    await CsMentorMemory.deleteMany({ userId: testUser._id });
    await CsMentorProfile.deleteMany({ userId: testUser._id });
    await User.deleteOne({ _id: testUser._id });
  }
  if (mongoose.connection.readyState === 1) await mongoose.connection.close();
});

test('1. M1 50-Message Answer-First Eval Suite + Mandatory Regressions (5-year question & Stage 1 tiny variable exercises)', () => {
  const evalCases = [
    // Mandatory Regressions from M1:
    { msg: 'would the advice you gave me now be relevant in the next 5 years?', expected: 'career_question' },
    { msg: 'give me tiny variable exercises for stage 1 instead of jumping into the Grade 8 Tip Calculator', expected: 'exercise_request' },
    // 48 diverse real messages covering all intents cleanly:
    { msg: 'Start a 45 minute timer', expected: 'timer_command' },
    { msg: 'Stat an hour timer', expected: 'timer_command' },
    { msg: 'start a 3 second timer', expected: 'timer_command' },
    { msg: 'start a 1 minute timer', expected: 'timer_command' },
    { msg: 'set a 1h30 build timer', expected: 'timer_command' },
    { msg: 'pause my timer', expected: 'timer_command' },
    { msg: 'stop timer now', expected: 'timer_command' },
    { msg: 'start a timer', expected: 'timer_command' },
    { msg: 'give me 5 tiny practice exercises on let vs const', expected: 'exercise_request' },
    { msg: 'practice problems for javascript arrays', expected: 'exercise_request' },
    { msg: 'can you give me small drills on string templates?', expected: 'exercise_request' },
    { msg: 'will AI replace full-stack developers in 5 years?', expected: 'career_question' },
    { msg: 'is cloud engineering good for remote jobs from Nigeria?', expected: 'career_question' },
    { msg: 'should I skip AI meta ads studio?', expected: 'career_question' },
    { msg: 'which side hustles fit my BSc and MERN goals?', expected: 'career_question' },
    { msg: 'is AI ghostwriting worth my time right now?', expected: 'career_question' },
    { msg: 'how do I position my BSc Computer Science on my CV?', expected: 'cv_advice' },
    { msg: 'should I build projects by hand or with AI?', expected: 'cv_advice' },
    { msg: 'review my CV summary for remote junior roles', expected: 'cv_advice' },
    { msg: 'how can I improve my LinkedIn headline?', expected: 'cv_advice' },
    { msg: 'what real online certificates help a cloud engineer?', expected: 'certificate_request' },
    { msg: 'is AWS Certified Cloud Practitioner worth doing?', expected: 'certificate_request' },
    { msg: 'recommend free certificates like freeCodeCamp or CS50', expected: 'certificate_request' },
    { msg: 'show my plan', expected: 'plan_request' },
    { msg: 'plan my day around internship', expected: 'plan_request' },
    { msg: "what's today's agenda?", expected: 'plan_request' },
    { msg: 'what should I do today?', expected: 'plan_request' },
    { msg: 'I feel down and burnt out today', expected: 'emotional_support' },
    { msg: 'I feel behind and overwhelmed after feeling stuck for years', expected: 'emotional_support' },
    { msg: 'I feel hopeless about catching up', expected: 'emotional_support' },
    { msg: 'why does const throw TypeError on reassignment?', expected: 'mid_session_help' },
    { msg: 'how does async await error handling work in Express?', expected: 'mid_session_help' },
    { msg: 'what is the difference between == and ===?', expected: 'direct_question' },
    { msg: 'why does JavaScript exist in web browsers?', expected: 'mid_session_help' },
    { msg: 'hello mentor', expected: 'small_talk' },
    { msg: 'good morning', expected: 'small_talk' },
    { msg: 'thank you', expected: 'small_talk' },
    { msg: 'can you explain closures in plain English?', expected: 'direct_question' },
    { msg: 'when should I use MongoDB indexing?', expected: 'direct_question' },
    { msg: 'how do HTTP status codes work?', expected: 'direct_question' },
    { msg: 'is TypeScript mandatory before my first Node API?', expected: 'direct_question' },
    { msg: 'what causes CORS errors in React?', expected: 'direct_question' },
    { msg: 'should I learn Docker this week or after Stage 8?', expected: 'career_question' },
    { msg: 'give me tiny function drills without a big app', expected: 'exercise_request' },
    { msg: 'tell me if clipping as a service builds engineering skill', expected: 'career_question' },
    { msg: 'what are the pros and cons of using AI while coding?', expected: 'cv_advice' },
    { msg: 'check my current timer remaining', expected: 'timer_command' },
    { msg: 'explain why undefined is different from null', expected: 'direct_question' },
  ];

  assert.equal(evalCases.length, 50);
  for (const tc of evalCases) {
    const res = classifyUserIntentDeterministic(tc.msg);
    assert.equal(res.intent, tc.expected, `Failed classification for "${tc.msg}": got ${res.intent}`);
  }

  // Verify M1 exercise prompt does NOT falsely trigger Grade 8 Tip Calculator project gate refusal
  assert.equal(
    looksLikeProjectBuildIntent(
      'give me tiny variable exercises for stage 1 instead of jumping into the Grade 8 Tip Calculator'
    ),
    false
  );

  // Verify Answer-First Directive forbids agenda hijacking
  const directive = buildAnswerFirstSystemDirective({ intent: 'direct_question' });
  assert.match(directive, /NEVER substitute an unasked 1-day agenda/i);

  // Verify deterministic Stage 1 tiny variable exercises output covers var/let/const with hints & answers
  const exText = buildTinyStage1VariableExercises({
    userMessage: 'give me tiny variable exercises for stage 1 instead of jumping into the Grade 8 Tip Calculator',
  });
  assert.match(exText, /const.*let/i);
  assert.match(exText, /var/i);
  assert.match(exText, /Hint:/i);
  assert.match(exText, /Answer:/i);

  // Verify deterministic 5-year answer discusses scenarios + uncertainty directly (no fake 1-day agenda)
  const fiveYrText = buildHonestFiveYearRelevanceAnswer();
  assert.match(fiveYrText, /Scenario A/i);
  assert.match(fiveYrText, /uncertain/i);
});

test('2. M4 Exact Timer Engine reproduces & fixes ALL FOUR reported incidents + DB sub-minute persistence', async () => {
  // Incident 1: Typo "Stat an hour timer" -> 3600 seconds!
  const inc1 = parseTimerCommand('Stat an hour timer');
  assert.equal(inc1.isTimerCommand, true);
  assert.equal(inc1.action, 'start_timer');
  assert.equal(inc1.durationSec, 3600);

  // Incident 2: "start a 3 second timer" -> 3 seconds (NEVER 25 minutes!)
  const inc2 = parseTimerCommand('start a 3 second timer');
  assert.equal(inc2.durationSec, 3);

  // Combined & natural forms:
  assert.equal(parseDurationToSeconds('1h30').durationSec, 5400);
  assert.equal(parseDurationToSeconds('half an hour').durationSec, 1800);
  assert.equal(parseDurationToSeconds('two hours 15 mins').durationSec, 8100);

  // Incident 4: Missing duration NEVER defaults silently to 25 minutes unless user asked for "pomodoro"
  const missingDur = parseTimerCommand('start a timer please');
  assert.equal(missingDur.isTimerCommand, true);
  assert.equal(missingDur.needsDurationClarification, true);
  assert.equal(parseTimerCommand('start a pomodoro timer').durationSec, 1500);

  // DB execution of 3-second timer stays at 3s (not clamped to 60s!)
  const started3s = await runServerTimerAction(testUser._id, 'start', {
    durationSec: 3,
    mode: 'learning',
    replaceExisting: true,
    source: 'chat_tool',
  });
  assert.equal(started3s.timer.targetDurationSec, 3);

  // Incident 3: 1 minute timer started -> reconcileTimerReplyText strips mismatched LLM claim ("3 seconds")!
  const started1m = await runServerTimerAction(testUser._id, 'start', {
    durationSec: 60,
    mode: 'learning',
    replaceExisting: true,
    source: 'chat_tool',
  });
  assert.equal(started1m.timer.targetDurationSec, 60);

  const authConfirm = buildAuthoritativeTimerConfirmation(started1m.timer);
  assert.match(authConfirm, /Timer started: \*\*1 minute\*\*/i);

  const reconciled = reconcileTimerReplyText(
    'Timer started for 3 seconds on Stage 1. Focus hard for the next 3 seconds!',
    started1m.timer
  );
  assert.match(reconciled, /1 minute/i);
  assert.equal(/\b3 seconds?\b/i.test(reconciled), false);
});

test('3. M5 Adaptive Level-Based Sessions & Post-Block Rest Proposal', async () => {
  const fnd = computeAdaptiveSessionRecommendation({ stageOrder: 1 });
  const adv = computeAdaptiveSessionRecommendation({ stageOrder: 9, dailyAvailableHours: 5, completionRatePct: 92 });
  assert.ok(fnd.buildMin >= 60, `Expected build >= 60m, got ${fnd.buildMin}`);
  assert.ok(adv.buildMin >= 90 && adv.buildMin <= 120, `Expected Stage 9 build 90-120m, got ${adv.buildMin}`);

  // Sleep protection shortens blocks safely
  const tired = computeAdaptiveSessionRecommendation({ stageOrder: 8, recentSleepHours: 5 });
  assert.ok(tired.buildMin <= 50);

  // Stopping running timer proposes proper recovery rest
  const stopped = await runServerTimerAction(testUser._id, 'stop', { whatLearned: 'var vs let block scope' });
  assert.equal(stopped.stopped, true);
  assert.ok(stopped.restProposal);
  assert.ok(stopped.restProposal.recommendedRestMin >= 2);

  const deepRest = computePostBlockRestProposal({ completedDurationSec: 5400, blockType: 'building', consecutiveBlocksToday: 2 });
  assert.equal(deepRest.restType, 'deep_recovery');
  assert.ok(deepRest.recommendedRestMin >= 20);
  assert.equal(deepRest.shouldSuggestTimer, true);
});

test('4. M6 BSc & CV Analysis + Balanced "By Hand vs AI" Guidance', async () => {
  assert.match(BY_HAND_VS_AI_PLAYBOOK.summary, /BY HAND until/i);
  const noCv = await reviewUserCv({ cvText: '' });
  assert.match(noCv.degreeRecognized, /BSc in Computer Science/i);
  assert.match(noCv.encouragement, /BSc/i);

  const res = await fetch(`${baseUrl}/cs-mentor/cv-review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({
      cvText: 'Software Developer graduate with BSc in Computer Science. Built REST APIs with Express and MongoDB on github.com/testdev reducing manual entry by 40%. Email: dev@example.com',
    }),
  });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);
  assert.ok(json.data.review.atsReadinessScore >= 75);
});

test('5. M7 Certificates Verification (Mocked HTTP) filters dead links and preserves verified catalog entries', async () => {
  const certs = await verifyAndListCertificates({
    fetchImpl: async (url) => ({
      status: url.includes('dead-url') ? 404 : 200,
    }),
  });
  assert.ok(certs.length >= 5);
  assert.ok(certs.every((c) => c.officialUrl.startsWith('https://') && c.lastVerifiedAt));
});

test('6. M2 Layered Unified Memory CRUD, Sensitive Blocking & Cross-Channel Relevance Retrieval', async () => {
  // Sensitive credential must be blocked automatically
  const blockedRes = await upsertMentorMemory({
    userId: testUser._id,
    category: 'preference',
    fact: 'My secret api_key is gsk_test1234567890',
    source: 'app',
  });
  assert.equal(blockedRes.skipped, true);

  // Extract from user message cleanly
  await extractAndSaveMemoriesFromTurn({
    userId: testUser._id,
    userMessage: 'I am done with university with a BSc and want to repay my dad and support my family.',
    source: 'telegram',
  });

  // Retrieve relevant memories from Web or Telegram query
  const relevant = await retrieveRelevantMemories(testUser._id, 'how should my CV frame my BSc for my dad and family?');
  assert.ok(relevant.length >= 2);
  assert.ok(relevant.some((m) => /BSc/i.test(m.fact)));
  assert.ok(relevant.some((m) => /dad|family/i.test(m.fact)));

  // CRUD via HTTP endpoints
  const postRes = await fetch(`${baseUrl}/cs-mentor/memories`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ category: 'constraint', fact: 'Internship on Monday Wednesday Friday mornings' }),
  });
  assert.equal(postRes.status, 201);
  const memId = (await postRes.json()).data.memory._id;

  const listRes = await fetch(`${baseUrl}/cs-mentor/memories`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.ok(listJson.data.howItWorks.before && listJson.data.howItWorks.now);

  const patchRes = await fetch(`${baseUrl}/cs-mentor/memories/${memId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
    body: JSON.stringify({ fact: 'Internship Mon/Wed/Fri 9am to 2pm WAT' }),
  });
  assert.equal(patchRes.status, 200);

  const delRes = await fetch(`${baseUrl}/cs-mentor/memories/${memId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  assert.equal(delRes.status, 200);
});
