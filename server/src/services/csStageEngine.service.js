import { z } from 'zod';
import { CS_CONFIG } from '../config/csConfig.js';
import { ApiError } from '../utils/ApiError.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsActiveTimer } from '../models/CsActiveTimer.js';
import {
  getAuthoritativeNow,
  addDaysToLocalDate,
  sanitizeTimezone,
} from './csClock.service.js';
import {
  ensureUserStagesInitialized,
  computeStageTiming,
  computeActiveTimerSnapshot,
} from './csStageCatalog.service.js';
import { logStudySessionAndWrapUp } from './csMentorLedger.service.js';

export const ALLOWED_STAGE_TRANSITIONS = Object.freeze({
  locked: ['active', 'passed'], // 'passed' strictly requires opts.reason === 'diagnostic_test_out'
  active: ['ready_for_test', 'testing'],
  ready_for_test: ['active', 'testing'],
  testing: ['passed', 'revision'],
  revision: ['testing'],
  passed: [],
});

export const DIAGNOSTIC_QUESTIONS = [
  {
    id: 'diag_s1_1',
    stageId: 's1_js_vars',
    conceptTag: 'js_variables',
    prompt: 'When creating a variable whose value should NEVER be reassigned later in JavaScript, which keyword is the default?',
    options: ['var', 'let', 'const', 'static'],
    correctIndex: 2,
    explanation: 'Use const by default so accidental reassignment fails early; reach for let only when a binding must change.',
  },
  {
    id: 'diag_s1_2',
    stageId: 's1_js_vars',
    conceptTag: 'js_strings',
    prompt: 'What does const city = "Lagos"; console.log("Hi from " + city) vs template `${city}` print?',
    options: ['Hi from city', 'Hi from ${city}', 'Hi from Lagos', 'SyntaxError'],
    correctIndex: 2,
    explanation: 'Backtick template literals interpolate ${expr} with the variable value.',
  },
  {
    id: 'diag_s2_1',
    stageId: 's2_js_ops',
    conceptTag: 'js_coercion',
    prompt: 'What is the result of ("5" === 5) compared to ("5" == 5) in JavaScript?',
    options: [
      'Both are true',
      '"5" === 5 is false, while "5" == 5 is true',
      '"5" === 5 is true, while "5" == 5 is false',
      'Both throw a TypeError',
    ],
    correctIndex: 1,
    explanation: '=== checks both type and value without silent coercion, preventing subtle bugs.',
  },
  {
    id: 'diag_s2_2',
    stageId: 's2_js_ops',
    conceptTag: 'js_operators',
    prompt: 'What boolean value does ((10 > 5 && 2 > 9) || true) evaluate to?',
    options: ['false', 'true', '9', 'undefined'],
    correctIndex: 1,
    explanation: '(true && false) is false, and false || true evaluates to true.',
  },
  {
    id: 'diag_s3_1',
    stageId: 's3_js_cond',
    conceptTag: 'js_conditionals',
    prompt: 'If score is 76, what runs first in: if (score >= 90) ... else if (score >= 75) ... else ...?',
    options: [
      'The first if block',
      'The else if (score >= 75) block',
      'Both else if and else',
      'The else block',
    ],
    correctIndex: 1,
    explanation: 'if/else if chains stop after matching the first true condition (76 >= 75).',
  },
  {
    id: 'diag_s3_2',
    stageId: 's3_js_cond',
    conceptTag: 'js_conditionals',
    prompt: 'In a JavaScript switch statement, what happens if you forget break at the end of a matching case?',
    options: [
      'JavaScript automatically stops anyway',
      'Execution falls through into the next case block below it',
      'It loops infinitely',
      'It throws a ReferenceError',
    ],
    correctIndex: 1,
    explanation: 'Without break (or return), switch execution continues into subsequent case blocks.',
  },
  {
    id: 'diag_s4_1',
    stageId: 's4_js_loops',
    conceptTag: 'js_loops',
    prompt: 'How many times does for (let i = 0; i < 4; i++) run its loop body?',
    options: ['3 times', '4 times', '5 times', '0 times'],
    correctIndex: 1,
    explanation: 'i runs for values 0, 1, 2, and 3 — four total iterations.',
  },
  {
    id: 'diag_s4_2',
    stageId: 's4_js_loops',
    conceptTag: 'js_loops',
    prompt: 'What is sum after: let sum = 0; for (const n of [2, 4, 6]) { sum += n; }?',
    options: ['6', '10', '12', '246'],
    correctIndex: 2,
    explanation: 'for...of iterates array values directly: 2 + 4 + 6 = 12.',
  },
];

const ONBOARDING_SCHEMA = z.object({
  dailyAvailableHours: z.coerce.number().min(0.5).max(12).default(2.5),
  scheduleConstraints: z.string().max(400).optional().default(''),
  goals: z.string().max(600).optional().default(''),
  preferredName: z.string().trim().max(80).optional(),
});

async function postPlanMessageToPrimaryThread(userId, content, planDoc, nowDate) {
  let thread = await CsMentorThread.findOne({ userId, archived: { $ne: true }, isPrimary: true })
    .sort({ lastMessageAt: -1 });
  if (!thread) {
    thread = await CsMentorThread.findOne({ userId, archived: { $ne: true } })
      .sort({ lastMessageAt: -1 });
    if (thread) {
      thread.isPrimary = true;
      await thread.save();
    }
  }
  if (!thread) {
    thread = await CsMentorThread.create({
      userId,
      title: 'CS Mentor Home',
      isPrimary: true,
      lastMessageAt: nowDate,
      messageCount: 0,
    });
  }

  const card = {
    type: 'plan',
    planId: String(planDoc._id),
    version: planDoc.version,
    status: planDoc.status,
    requiresApproval: planDoc.status === 'proposed',
    summary: planDoc.summary,
    dailyHours: planDoc.dailyHours,
    scheduleConstraints: planDoc.scheduleConstraints || '',
    changeReason: planDoc.changeReason || '',
    stagesSnapshot: planDoc.stagesSnapshot || [],
    nextAction: planDoc.nextAction || '',
  };

  const msg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'assistant',
    content,
    cards: [card],
    voiceUsed: 'mentor',
  });

  thread.lastMessageAt = nowDate;
  thread.messageCount = (thread.messageCount || 0) + 1;
  await thread.save();

  return { thread: thread.toObject(), message: msg.toObject(), card };
}

function buildPlanSnapshotFromCatalog(stageDocs, catalog, startStageId, dailyHours, startLocalDate) {
  const startIdx = Math.max(
    0,
    stageDocs.findIndex((s) => s.stageId === startStageId)
  );
  const candidateDocs = stageDocs
    .slice(startIdx)
    .filter((s) => s.status !== 'passed')
    .slice(0, 5);

  let cursorDate = startLocalDate;
  return candidateDocs.map((doc) => {
    const cat = catalog.find((c) => c.stageId === doc.stageId);
    const plannedHours = Math.max(2, Number(doc.plannedHours || cat?.plannedHours || 6));
    const computedDays = Math.max(2, Math.min(45, Math.ceil(plannedHours / Math.max(0.5, dailyHours))));
    const startDate = cursorDate;
    const endDate = addDaysToLocalDate(cursorDate, Math.max(1, computedDays - 1));
    cursorDate = addDaysToLocalDate(endDate, 1);

    return {
      stageId: doc.stageId,
      title: doc.title,
      plannedDays: computedDays,
      plannedHours,
      startLocalDate: startDate,
      targetEndLocalDate: endDate,
    };
  });
}

/**
 * Enforces deterministic Stage State Machine transitions. Stages can NEVER skip their test.
 */
export async function transitionStageStatus(userId, stageId, nextStatus, opts = {}) {
  const tz = sanitizeTimezone(opts.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz, opts.explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const { stageDocs } = await ensureUserStagesInitialized(userId, tz, nowDate);
  const stage = await CsStageProgress.findOne({ userId, stageId });
  if (!stage) throw ApiError.notFound(`Stage "${stageId}" not found.`);

  const currentStatus = stage.status;
  if (nextStatus === 'passed' && ['active', 'ready_for_test', 'revision'].includes(currentStatus)) {
    throw ApiError.badRequest('Stages cannot skip their end-of-stage test. Complete and pass the stage test first.');
  }

  const allowed = ALLOWED_STAGE_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw ApiError.badRequest(`Invalid stage transition from "${currentStatus}" to "${nextStatus}".`);
  }

  if (currentStatus === 'locked' && nextStatus === 'passed' && opts.reason !== 'diagnostic_test_out') {
    throw ApiError.badRequest('Locked stages cannot be marked passed directly unless tested out via diagnostic.');
  }

  const passMark = Number(opts.passMarkPct ?? CS_CONFIG.STAGE_PASS_MARK_PCT);
  if (currentStatus === 'testing' && nextStatus === 'passed') {
    const scorePct = Number(opts.scorePct);
    if (Number.isNaN(scorePct) || scorePct < passMark) {
      throw ApiError.badRequest(`Score must be at least ${passMark}% to pass this stage.`);
    }
    stage.passedAt = nowDate;
    stage.lastTestScore = scorePct;
    stage.overdueFlag = false;
    stage.testAttemptsCount = (stage.testAttemptsCount || 0) + 1;
  } else if (currentStatus === 'testing' && nextStatus === 'revision') {
    if (opts.scorePct !== undefined && opts.scorePct !== null) {
      stage.lastTestScore = Number(opts.scorePct);
    }
    stage.missedConcepts = Array.isArray(opts.missedConcepts) ? opts.missedConcepts : [];
    stage.testAttemptsCount = (stage.testAttemptsCount || 0) + 1;
  } else if (nextStatus === 'ready_for_test') {
    stage.readyForTestAt = nowDate;
  } else if (nextStatus === 'active' && !stage.startedLocalDate) {
    stage.startedAt = nowDate;
    stage.startedLocalDate = nowObj.localDate;
  }

  stage.status = nextStatus;
  await stage.save();

  let unlockedNextStage = null;
  if (nextStatus === 'passed' && opts.reason !== 'diagnostic_test_out') {
    const nextLocked = stageDocs.find((s) => s.order > stage.order && s.status === 'locked');
    if (nextLocked) {
      unlockedNextStage = await CsStageProgress.findOneAndUpdate(
        { userId, stageId: nextLocked.stageId, status: 'locked' },
        {
          $set: {
            status: 'active',
            startedAt: nowDate,
            startedLocalDate: nowObj.localDate,
            overdueFlag: false,
          },
        },
        { new: true }
      ).lean();

      if (unlockedNextStage) {
        await CsMentorProfile.updateOne(
          { userId },
          { $set: { activeStageId: unlockedNextStage.stageId }, $setOnInsert: { userId } },
          { upsert: true }
        );
      }
    }
  }

  return {
    stage: stage.toObject(),
    unlockedNextStage,
  };
}

/**
 * Syncs topic completion checkoffs into the corresponding CsStageProgress record and flips
 * active <-> ready_for_test when all stage topics are completed or unchecked.
 */
export async function syncTopicToggleToStageProgress(
  userId,
  topicId,
  completed,
  timezone = CS_CONFIG.DEFAULT_TZ,
  explicitNow = null
) {
  if (!topicId) return null;
  const nowObj = getAuthoritativeNow(timezone, explicitNow);
  const nowDate = new Date(nowObj.epochMs);

  const { catalog } = await ensureUserStagesInitialized(userId, timezone, nowDate);
  const owningStageCat = catalog.find((st) => Array.isArray(st.topicIds) && st.topicIds.includes(topicId));
  if (!owningStageCat) return null;

  const updatedDoc = await CsStageProgress.findOneAndUpdate(
    { userId, stageId: owningStageCat.stageId },
    completed
      ? { $addToSet: { completedTopicIds: topicId } }
      : { $pull: { completedTopicIds: topicId } },
    { new: true }
  );
  if (!updatedDoc) return null;

  const doneSet = new Set(updatedDoc.completedTopicIds || []);
  const doneCount = owningStageCat.topicIds.filter((id) => doneSet.has(id)).length;
  const allDone = owningStageCat.topicIds.length > 0 && doneCount === owningStageCat.topicIds.length;
  let finalStatus = updatedDoc.status;

  if (allDone && updatedDoc.status === 'active') {
    const flipped = await CsStageProgress.findOneAndUpdate(
      { _id: updatedDoc._id, status: 'active' },
      { $set: { status: 'ready_for_test', readyForTestAt: nowDate } },
      { new: true }
    );
    if (flipped) finalStatus = flipped.status;
  } else if (!allDone && updatedDoc.status === 'ready_for_test') {
    const reverted = await CsStageProgress.findOneAndUpdate(
      { _id: updatedDoc._id, status: 'ready_for_test' },
      { $set: { status: 'active' } },
      { new: true }
    );
    if (reverted) finalStatus = reverted.status;
  }

  return {
    stageId: updatedDoc.stageId,
    status: finalStatus,
    completedTopicsCount: doneCount,
    topicCount: owningStageCat.topicIds.length,
  };
}

/**
 * Evaluates active stage overruns deterministically and returns an encouraging non-punishing
 * check-in without locking out the trainee.
 */
export async function evaluateStageOverruns(userId, timezone = CS_CONFIG.DEFAULT_TZ, explicitNow = null) {
  const nowObj = getAuthoritativeNow(timezone, explicitNow);
  const stageDocs = await CsStageProgress.find({
    userId,
    status: { $in: ['active', 'ready_for_test', 'revision', 'testing'] },
  })
    .sort({ order: 1 })
    .lean();

  let overrunCheckIn = null;

  for (const st of stageDocs) {
    const timing = computeStageTiming(st, nowObj.localDate);
    if (timing.overdue) {
      if (!st.overdueFlag || st.overdueNotifiedDate !== nowObj.localDate) {
        await CsStageProgress.updateOne(
          { _id: st._id },
          { $set: { overdueFlag: true, overdueNotifiedDate: nowObj.localDate } }
        );
      }
      if (!overrunCheckIn) {
        overrunCheckIn = {
          stageId: st.stageId,
          title: st.title,
          daysElapsed: timing.daysElapsed,
          plannedDays: timing.plannedDays,
          daysOverdue: timing.daysOverdue,
          message: `You're on Day ${timing.daysElapsed} of ${timing.plannedDays} on ${st.title} (+${timing.daysOverdue}d past target). No penalty — tell me what slowed you down or ask me to adjust your plan days.`,
        };
      }
    } else if (st.overdueFlag) {
      await CsStageProgress.updateOne({ _id: st._id }, { $set: { overdueFlag: false } });
    }
  }

  return overrunCheckIn;
}

/**
 * Checks whether a running CsActiveTimer exceeded the 4-hour safety cap and auto-closes it cleanly.
 */
export async function checkAndAutoEndExpiredTimer(userId, timezone = CS_CONFIG.DEFAULT_TZ, explicitNow = null) {
  const nowObj = getAuthoritativeNow(timezone, explicitNow);
  const existing = await CsActiveTimer.findOne({ userId });
  if (!existing) return { autoEnded: false, timer: null, autoEndedSummary: null };

  const snap = computeActiveTimerSnapshot(existing.toObject(), nowObj.epochMs);
  if (existing.status !== 'running' || !snap?.autoEndExceeded) {
    return { autoEnded: false, timer: snap, autoEndedSummary: null };
  }

  const maxSec = existing.maxAutoEndSec || CS_CONFIG.TIMER_MAX_AUTO_END_SEC;
  const loggedHours = Math.round((maxSec / 3600) * 1000) / 1000;
  const endDate = new Date(nowObj.epochMs);

  await logStudySessionAndWrapUp(
    userId,
    {
      type: existing.mode === 'review' ? 'review' : existing.mode,
      startAt: existing.startedAt,
      endAt: endDate,
      durationSec: maxSec,
      localDate: nowObj.localDate,
      status: 'abandoned',
      abandonReason: 'max_duration_auto_checkin',
      topicId: existing.topicId || null,
      topicName: existing.mode === 'learning' ? existing.label : '',
      projectId: existing.projectId || null,
      projectName: existing.mode === 'building' ? existing.label : '',
      whatLearned: 'Auto-capped at 4h maximum session safety check-in',
      wrapUpSkipped: true,
    },
    nowObj.timezone
  );

  if (existing.stageId) {
    await CsStageProgress.updateOne(
      { userId, stageId: existing.stageId },
      { $inc: { hoursLogged: loggedHours } }
    );
  }

  const summary = {
    label: existing.label,
    stageId: existing.stageId,
    cappedMin: Math.round(maxSec / 60),
    autoEndedAt: endDate.toISOString(),
  };

  await CsActiveTimer.deleteOne({ _id: existing._id });

  return {
    autoEnded: true,
    timer: null,
    autoEndedSummary: summary,
  };
}

export function getOptionalDiagnosticQuestions() {
  return {
    questions: DIAGNOSTIC_QUESTIONS.map(({ id, stageId, conceptTag, prompt, options }) => ({
      id,
      stageId,
      conceptTag,
      prompt,
      options,
    })),
    note: 'Optional quick placement check across early JavaScript basics. Absolute beginners should skip straight to Stage 1: JavaScript Variables.',
  };
}

export async function submitOptionalDiagnostic(userId, rawAnswers = {}, timezone = CS_CONFIG.DEFAULT_TZ, user = null) {
  const tz = sanitizeTimezone(timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz);
  const nowDate = new Date(nowObj.epochMs);

  const answerMap = {};
  if (Array.isArray(rawAnswers)) {
    for (const item of rawAnswers) {
      if (item && item.id) answerMap[item.id] = Number(item.selectedIndex);
    }
  } else if (rawAnswers && typeof rawAnswers === 'object') {
    for (const [k, v] of Object.entries(rawAnswers)) {
      if (v !== null && v !== undefined && v !== '') answerMap[k] = Number(v);
    }
  }

  let correctCount = 0;
  const stageStats = new Map();
  for (const q of DIAGNOSTIC_QUESTIONS) {
    if (!stageStats.has(q.stageId)) stageStats.set(q.stageId, { correct: 0, total: 0 });
    const entry = stageStats.get(q.stageId);
    entry.total += 1;
    if (answerMap[q.id] === q.correctIndex) {
      correctCount += 1;
      entry.correct += 1;
    }
  }

  const totalQuestions = DIAGNOSTIC_QUESTIONS.length;
  const scorePct = Math.round((correctCount / totalQuestions) * 100);

  // Strict sequential mastery rule across Stages 1-4
  const sequence = ['s1_js_vars', 's2_js_ops', 's3_js_cond', 's4_js_loops'];
  const testedOutStageIds = [];
  let recommendedStageId = 's1_js_vars';

  for (const sId of sequence) {
    const stat = stageStats.get(sId);
    if (stat && stat.correct === stat.total) {
      testedOutStageIds.push(sId);
    } else {
      recommendedStageId = sId;
      break;
    }
  }
  if (testedOutStageIds.length === sequence.length) {
    recommendedStageId = 's5_js_funcs';
  }

  const { catalog, stageDocs } = await ensureUserStagesInitialized(userId, tz, nowDate);
  const recStageDoc = stageDocs.find((s) => s.stageId === recommendedStageId);
  const recOrder = recStageDoc?.order || 1;

  const bulkOps = [];
  for (const doc of stageDocs) {
    if (testedOutStageIds.includes(doc.stageId)) {
      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              status: 'passed',
              unlockedByDiagnostic: true,
              passedAt: doc.passedAt || nowDate,
              startedLocalDate: doc.startedLocalDate || nowObj.localDate,
              overdueFlag: false,
            },
          },
        },
      });
    } else if (doc.stageId === recommendedStageId) {
      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              status: doc.status === 'passed' ? 'passed' : 'active',
              startedAt: doc.startedAt || nowDate,
              startedLocalDate: doc.startedLocalDate || nowObj.localDate,
              overdueFlag: false,
            },
          },
        },
      });
    } else if (doc.order > recOrder && doc.status !== 'passed') {
      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: { status: 'locked', startedAt: null, startedLocalDate: null, overdueFlag: false },
          },
        },
      });
    }
  }
  if (bulkOps.length > 0) {
    await CsStageProgress.bulkWrite(bulkOps, { ordered: false });
  }

  const summary = {
    scorePct,
    correctCount,
    totalQuestions,
    testedOutStageIds,
    recommendedStageId,
    takenAt: nowDate,
  };

  const profile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    {
      $set: {
        activeStageId: recommendedStageId,
        diagnosticCompletedAt: nowDate,
        diagnosticSkipped: false,
        diagnosticSummary: summary,
      },
    },
    { upsert: true, new: true }
  );

  const refreshedStages = await CsStageProgress.find({ userId }).sort({ order: 1 }).lean();
  const dailyHours = profile?.onboarding?.dailyAvailableHours || 2.5;
  const snapshot = buildPlanSnapshotFromCatalog(
    refreshedStages,
    catalog,
    recommendedStageId,
    dailyHours,
    nowObj.localDate
  );

  await CsPlanVersion.updateMany(
    { userId, status: 'proposed' },
    { $set: { status: 'superseded' } }
  );
  const latestVer = await CsPlanVersion.findOne({ userId }).sort({ version: -1 }).lean();
  const nextVer = (latestVer?.version || 0) + 1;

  const recCat = catalog.find((c) => c.stageId === recommendedStageId);
  const proposedPlan = await CsPlanVersion.create({
    userId,
    version: nextVer,
    status: 'proposed',
    summary:
      testedOutStageIds.length > 0
        ? `Placement result (${scorePct}%): tested out of ${testedOutStageIds.length} beginner stage(s). Start cleanly at ${recCat?.title || recommendedStageId}.`
        : `Placement result (${scorePct}%): start right from ${recCat?.title || 'JavaScript Variables'} so fundamentals stay solid.`,
    dailyHours,
    stagesSnapshot: snapshot,
    nextAction: `Open your first lesson in ${recCat?.title || 'Stage 1'} or start a 25m timer.`,
    changeReason: 'Placement check adjustment',
    acceptedAt: null,
  });

  const chatRes = await postPlanMessageToPrimaryThread(
    userId,
    testedOutStageIds.length > 0
      ? `Checked your optional placement answers (${correctCount}/${totalQuestions}, ${scorePct}%). You cleared ${testedOutStageIds.join(', ')} cleanly, so I unlocked **${recCat?.title || recommendedStageId}** for you. Review this updated plan card and hit Accept Plan when ready.`
      : `Checked your placement answers (${correctCount}/${totalQuestions}, ${scorePct}%). Starting right at **${recCat?.title || 'Stage 1: JavaScript Variables'}** is the cleanest move so every concept sticks without guesswork.`,
    proposedPlan,
    nowDate
  );

  return {
    summary,
    recommendedStageId,
    testedOutStageIds,
    plan: proposedPlan.toObject(),
    planCard: chatRes.card,
    message: chatRes.message,
  };
}

export async function skipOptionalDiagnostic(userId) {
  const profile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    { $set: { diagnosticSkipped: true } },
    { upsert: true, new: true }
  );
  return { skipped: true, activeStageId: profile.activeStageId || 's1_js_vars' };
}

/**
 * Saves conversational onboarding preferences and creates a personalized *proposed* PlanCard
 * awaiting user Accept before mutating active stage durations.
 */
export async function completeConversationalOnboarding(
  userId,
  rawPayload = {},
  timezone = CS_CONFIG.DEFAULT_TZ,
  user = null
) {
  const parsed = ONBOARDING_SCHEMA.parse(rawPayload || {});
  const tz = sanitizeTimezone(timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const nowObj = getAuthoritativeNow(tz);
  const nowDate = new Date(nowObj.epochMs);

  const profileSet = {
    onboardingCompleted: true,
    onboardingUpdatedAt: nowDate,
    'onboarding.dailyAvailableHours': parsed.dailyAvailableHours,
    'onboarding.commitments': parsed.scheduleConstraints || '',
    'onboarding.goals': parsed.goals || '',
  };
  if (parsed.preferredName) {
    profileSet.preferredName = parsed.preferredName;
  }

  const profile = await CsMentorProfile.findOneAndUpdate(
    { userId },
    { $set: profileSet },
    { upsert: true, new: true }
  );

  const { catalog, stageDocs } = await ensureUserStagesInitialized(userId, tz, nowDate);
  const activeStage =
    stageDocs.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stageDocs[0];
  const startStageId = activeStage?.stageId || 's1_js_vars';

  const snapshot = buildPlanSnapshotFromCatalog(
    stageDocs,
    catalog,
    startStageId,
    parsed.dailyAvailableHours,
    nowObj.localDate
  );

  await CsPlanVersion.updateMany(
    { userId, status: 'proposed' },
    { $set: { status: 'superseded' } }
  );
  const latestVer = await CsPlanVersion.findOne({ userId }).sort({ version: -1 }).lean();
  const nextVer = (latestVer?.version || 0) + 1;

  const scheduleText = parsed.scheduleConstraints ? ` (${parsed.scheduleConstraints})` : '';
  const proposedPlan = await CsPlanVersion.create({
    userId,
    version: nextVer,
    status: 'proposed',
    summary: `Personalized ${parsed.dailyAvailableHours}h/day roadmap${scheduleText}: start at ${activeStage?.title || 'Stage 1'} without rushing prerequisites.`,
    dailyHours: parsed.dailyAvailableHours,
    scheduleConstraints: parsed.scheduleConstraints || '',
    stagesSnapshot: snapshot,
    nextAction: `Begin ${snapshot[0]?.title || 'JavaScript Basics I'} with a 25m focus session.`,
    changeReason: 'Personalized from onboarding check-in',
    acceptedAt: null,
  });

  const chatRes = await postPlanMessageToPrimaryThread(
    userId,
    `Got it — at **${parsed.dailyAvailableHours}h/day**${scheduleText}, I scaled your starting stages so nothing feels crammed. Review **Plan v${nextVer}** below and click **Accept Plan** if those days look good to you, or tell me what to adjust.`,
    proposedPlan,
    nowDate
  );

  return {
    profile: profile.toJSON(),
    plan: proposedPlan.toObject(),
    planCard: chatRes.card,
    message: chatRes.message,
  };
}
