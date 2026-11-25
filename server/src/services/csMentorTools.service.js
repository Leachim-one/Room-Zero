import { z } from 'zod';
import { CS_CONFIG } from '../config/csConfig.js';
import { CsToolAuditLog } from '../models/CsToolAuditLog.js';
import { CsActiveTimer } from '../models/CsActiveTimer.js';
import { CsPlanVersion } from '../models/CsPlanVersion.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsFriendNote } from '../models/CsFriendNote.js';
import { CsNudge } from '../models/CsNudge.js';
import { CsMentorProfile } from '../models/CsMentorProfile.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsDecisionJournal } from '../models/CsDecisionJournal.js';
import {
  getAuthoritativeNow,
  addDaysToLocalDate,
  sanitizeTimezone,
} from './csClock.service.js';
import {
  buildCompactStateSnapshot,
  computeActiveTimerSnapshot,
  ensureUserStagesInitialized,
} from './csMentorContext.service.js';
import {
  checkAndAutoEndExpiredTimer,
  syncTopicToggleToStageProgress,
} from './csStageEngine.service.js';
import {
  startStageTest,
  assignRevisionForStage,
} from './csStageTest.service.js';
import { logStudySessionAndWrapUp } from './csMentorLedger.service.js';
import { createLifeEntry, getOrCreateProfile } from './csMentorProfile.service.js';
import { getOrBuildLesson } from './csLesson.service.js';
import { logMoneyEntry } from './csCurrency.service.js';
import {
  buildCareerAssessment,
  evaluateAndSaveFriendNote,
} from './csCareerCounsellor.service.js';
import { runPortfolioReview } from './csPortfolio.service.js';
import { resolveUserPortfolioStandard } from '../config/csPortfolioStandard.js';
import {
  parseTimerCommand,
  formatHumanDuration,
} from './csTimerParser.service.js';
import {
  computeAdaptiveSessionRecommendation,
  computePostBlockRestProposal,
} from '../config/csSessionCadence.js';
import { upsertMentorMemory } from './csMemory.service.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * OpenAI/Groq JSON tool schemas for all 18 required CS Mentor tools.
 */
export const MENTOR_TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'get_now',
      description: 'Get the exact authoritative current date, local time (HH:mm and 12h), weekday, and timezone. Always use this before stating or calculating time.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_user_state',
      description: 'Fetch the learner state: current stage, days elapsed vs planned, overdue status, streak, hours logged, active timer, and pending nudges.',
      parameters: {
        type: 'object',
        properties: { includeStages: { type: 'boolean' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'show_plan',
      description: 'Display the learner current learning/career plan as an interactive Plan Card inside chat.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_plan',
      description: 'Propose a new or adjusted study plan (stages, plannedDays, dailyHours, nextAction). Shows an Accept/Adjust Plan Card for user approval before applying.',
      parameters: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          dailyHours: { type: 'number' },
          scheduleConstraints: { type: 'string' },
          nextAction: { type: 'string' },
          changeReason: { type: 'string' },
          stagesPatch: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                stageId: { type: 'string' },
                title: { type: 'string' },
                plannedDays: { type: 'number' },
              },
              required: ['stageId', 'plannedDays'],
            },
          },
        },
        required: ['summary'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'start_timer',
      description: 'Start a persisted study/coding/rest focus timer synced to the Today strip across reloads. Always pass exact durationSec (or durationMin) matching what the user asked for.',
      parameters: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['learning', 'building', 'review', 'rest'] },
          durationSec: { type: 'number', description: 'Exact duration in seconds (1 to 43200)' },
          durationMin: { type: 'number', description: 'Duration in minutes (0.016 to 720)' },
          label: { type: 'string' },
          stageId: { type: 'string' },
          topicId: { type: 'string' },
          projectId: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stop_timer',
      description: 'Stop the active study/coding timer, record a StudySession in MongoDB, and add logged hours to the current stage.',
      parameters: {
        type: 'object',
        properties: {
          whatLearned: { type: 'string' },
          confidence: { type: 'number' },
          abandonReason: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'pause_timer',
      description: 'Pause or resume the currently running timer.',
      parameters: {
        type: 'object',
        properties: { action: { type: 'string', enum: ['pause', 'resume'] } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_timer',
      description: 'Check current running/paused timer status and elapsed/remaining time.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_lesson',
      description: 'Open or fetch a beginner-friendly plain-language explanation for a topic.',
      parameters: {
        type: 'object',
        properties: {
          topicId: { type: 'string' },
          topicTitle: { type: 'string' },
          depth: { type: 'string', enum: ['standard', 'simpler', 'deeper'] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'start_stage_test',
      description: 'Check readiness or initiate the end-of-stage assessment for the active stage.',
      parameters: {
        type: 'object',
        properties: { stageId: { type: 'string' } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'assign_revision',
      description: 'Assign or summarize targeted revision tasks on missed concepts from a stage.',
      parameters: {
        type: 'object',
        properties: {
          stageId: { type: 'string' },
          concepts: { type: 'array', items: { type: 'string' } },
          note: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'request_portfolio_review',
      description: 'Inspect a GitHub profile or repository and/or live URL honestly with SSRF checks and return an evidence-based portfolio review card.',
      parameters: {
        type: 'object',
        properties: {
          targetType: { type: 'string', enum: ['profile', 'repo', 'live_only'] },
          archetypeKey: { type: 'string' },
          projectTitle: { type: 'string' },
          githubUrl: { type: 'string' },
          liveUrl: { type: 'string' },
          notes: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'schedule_reminder',
      description: 'Schedule a future check-in nudge respecting the user sleeping hours.',
      parameters: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          delayMinutes: { type: 'number' },
          nudgeType: {
            type: 'string',
            enum: ['daily_plan', 'stage_overdue', 'revision_due', 'timer_checkin', 'streak_support', 'custom_reminder'],
          },
        },
        required: ['message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'send_nudge',
      description: 'Send an encouraging accountability nudge card right now.',
      parameters: {
        type: 'object',
        properties: {
          message: { type: 'string' },
          nudgeType: {
            type: 'string',
            enum: ['daily_plan', 'stage_overdue', 'revision_due', 'timer_checkin', 'streak_support', 'custom_reminder'],
          },
          ctaDurationMin: { type: 'number' },
        },
        required: ['message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'log_progress',
      description: 'Log topic completion, study note, reading, or Naira cashflow entry directly from conversation.',
      parameters: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['topic', 'study_note', 'money_income', 'money_cost'] },
          refId: { type: 'string' },
          note: { type: 'string' },
          amountNgn: { type: 'number' },
        },
        required: ['kind', 'note'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_friend_note',
      description: 'Evaluate a friend advice or money-making suggestion, screen for scams/red flags, judge stage relevance, and incorporate only if helpful.',
      parameters: {
        type: 'object',
        properties: {
          noteText: { type: 'string' },
          sourceLabel: { type: 'string' },
        },
        required: ['noteText'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_paths',
      description: 'Compare Full-Stack durability in the AI era alongside adjacent tech paths (Cloud, Security, Data, AI Eng, QA) and honest ways to earn.',
      parameters: {
        type: 'object',
        properties: {
          concern: { type: 'string' },
          focusArea: { type: 'string' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'save_note',
      description: 'Persist a durable learner goal, schedule constraint, or private personal life note cleanly.',
      parameters: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['decision', 'preference', 'blocker', 'goal', 'skill', 'life', 'context'] },
          fact: { type: 'string' },
          isPrivate: { type: 'boolean' },
        },
        required: ['fact'],
      },
    },
  },
];

/**
 * Strict Zod validation schemas corresponding 1-to-1 with MENTOR_TOOL_DEFINITIONS.
 */
export const MENTOR_TOOL_ZOD_SCHEMAS = {
  get_now: z.object({}).passthrough(),
  get_user_state: z.object({ includeStages: z.boolean().optional() }),
  show_plan: z.object({}).passthrough(),
  update_plan: z.object({
    summary: z.string().min(4).max(1500),
    dailyHours: z.coerce.number().min(0.5).max(16).optional(),
    scheduleConstraints: z.string().max(500).optional(),
    nextAction: z.string().max(400).optional(),
    changeReason: z.string().max(500).optional(),
    stagesPatch: z
      .array(
        z.object({
          stageId: z.string().min(1),
          title: z.string().optional(),
          plannedDays: z.coerce.number().min(1).max(180),
        })
      )
      .max(15)
      .optional(),
  }),
  start_timer: z.object({
    mode: z.enum(['learning', 'building', 'review', 'rest']).optional().default('learning'),
    durationSec: z.coerce.number().min(1).max(43200).optional(),
    durationMin: z.coerce.number().min(0.016).max(720).optional(),
    label: z.string().max(200).optional(),
    stageId: z.string().optional(),
    topicId: z.string().optional(),
    projectId: z.string().optional(),
  }),
  stop_timer: z.object({
    whatLearned: z.string().max(1500).optional().default(''),
    confidence: z.coerce.number().min(1).max(5).optional(),
    abandonReason: z.string().max(120).nullable().optional(),
  }),
  pause_timer: z.object({
    action: z.enum(['pause', 'resume']).optional().default('pause'),
  }),
  get_timer: z.object({}).passthrough(),
  open_lesson: z.object({
    topicId: z.string().optional(),
    topicTitle: z.string().max(240).optional(),
    depth: z.enum(['standard', 'simpler', 'deeper']).optional().default('standard'),
  }),
  start_stage_test: z.object({
    stageId: z.string().optional(),
  }),
  assign_revision: z.object({
    stageId: z.string().optional(),
    concepts: z.array(z.string().max(120)).max(8).optional(),
    note: z.string().max(600).optional(),
  }),
  request_portfolio_review: z.object({
    targetType: z.enum(['profile', 'repo', 'live_only']).optional(),
    archetypeKey: z.string().max(80).optional().default('general'),
    projectTitle: z.string().max(180).optional().default(''),
    githubUrl: z.string().max(500).optional().default(''),
    liveUrl: z.string().max(500).optional().default(''),
    notes: z.string().max(2000).optional().default(''),
  }),
  schedule_reminder: z.object({
    message: z.string().min(2).max(800),
    delayMinutes: z.coerce.number().min(1).max(10080).optional().default(60),
    nudgeType: z
      .enum(['daily_plan', 'stage_overdue', 'revision_due', 'timer_checkin', 'streak_support', 'custom_reminder'])
      .optional()
      .default('custom_reminder'),
  }),
  send_nudge: z.object({
    message: z.string().min(2).max(800),
    nudgeType: z
      .enum(['daily_plan', 'stage_overdue', 'revision_due', 'timer_checkin', 'streak_support', 'custom_reminder'])
      .optional()
      .default('daily_plan'),
    ctaDurationMin: z.coerce.number().min(5).max(180).optional(),
  }),
  log_progress: z.object({
    kind: z.enum(['topic', 'study_note', 'money_income', 'money_cost']),
    refId: z.string().optional(),
    note: z.string().min(1).max(1500),
    amountNgn: z.coerce.number().min(0).optional(),
  }),
  add_friend_note: z.object({
    noteText: z.string().min(3).max(3000),
    sourceLabel: z.string().max(100).optional().default('Friend'),
  }),
  propose_paths: z.object({
    concern: z.string().max(600).optional().default(''),
    focusArea: z.string().max(200).optional().default(''),
  }),
  save_note: z.object({
    category: z.enum(['decision', 'preference', 'blocker', 'goal', 'skill', 'life', 'context']).optional().default('context'),
    fact: z.string().min(2).max(500),
    isPrivate: z.boolean().optional().default(false),
  }),
};

/**
 * Shared server timer lifecycle engine (called identically from chat tools and REST timer routes).
 */
export async function runServerTimerAction(userId, action, payload = {}, timezone = CS_CONFIG.DEFAULT_TZ) {
  const nowObj = getAuthoritativeNow(timezone);
  const nowDate = new Date(nowObj.epochMs);

  if (action === 'get') {
    return checkAndAutoEndExpiredTimer(userId, timezone, nowDate);
  }

  if (action === 'start') {
    const autoCheck = await checkAndAutoEndExpiredTimer(userId, timezone, nowDate);
    if (!payload.replaceExisting) {
      const existing = await CsActiveTimer.findOne({ userId }).lean();
      if (existing) {
        return {
          timer: computeActiveTimerSnapshot(existing, nowObj.epochMs),
          alreadyRunning: true,
          autoEnded: autoCheck.autoEnded,
          now: nowObj,
        };
      }
    }

    const state = await buildCompactStateSnapshot(userId, null, nowDate);
    const mode = ['learning', 'building', 'review', 'rest'].includes(payload.mode) ? payload.mode : 'learning';
    const stageOrder = state.currentStage?.order || 1;
    const adaptiveRec = computeAdaptiveSessionRecommendation({
      stageOrder,
      dailyAvailableHours: state.learner?.dailyAvailableHours || 3,
    });
    let targetDurationSec;
    if (Number.isFinite(Number(payload.durationSec)) && Number(payload.durationSec) >= 1) {
      targetDurationSec = Math.round(Math.min(43200, Math.max(1, Number(payload.durationSec))));
    } else if (Number.isFinite(Number(payload.durationMin)) && Number(payload.durationMin) > 0) {
      targetDurationSec = Math.round(Math.min(43200, Math.max(1, Number(payload.durationMin) * 60)));
    } else {
      const defaultMin = mode === 'building' ? adaptiveRec.buildMin : mode === 'rest' ? 15 : adaptiveRec.learnMin;
      targetDurationSec = defaultMin * 60;
    }

    const stageId = payload.stageId || state.currentStage?.stageId || 's1_js_vars';
    const topicId = payload.topicId || state.currentStage?.nextTopic?.id || null;
    const label =
      String(payload.label || '').trim() ||
      (mode === 'rest' ? 'Recovery Rest Break' : state.currentStage?.nextTopic?.title || state.currentStage?.title) ||
      'Focused CS Practice';

    const doc = await CsActiveTimer.findOneAndUpdate(
      { userId },
      {
        $set: {
          status: 'running',
          mode,
          stageId,
          topicId,
          projectId: payload.projectId || null,
          label: label.slice(0, 200),
          startedAt: nowDate,
          pausedAt: null,
          pausedAccumMs: 0,
          targetDurationSec,
          maxAutoEndSec: Math.max(CS_CONFIG.TIMER_MAX_AUTO_END_SEC, targetDurationSec + 600),
          source: payload.source || 'today_strip',
          autoEnded: false,
          autoEndedAt: null,
        },
      },
      { upsert: true, new: true }
    );

    return {
      timer: computeActiveTimerSnapshot(doc.toObject(), nowObj.epochMs),
      adaptiveCadence: adaptiveRec,
      now: nowObj,
    };
  }

  if (action === 'pause' || action === 'resume') {
    const autoCheck = await checkAndAutoEndExpiredTimer(userId, timezone, nowDate);
    if (autoCheck.autoEnded) {
      return { timer: null, autoEnded: true, autoEndedSummary: autoCheck.autoEndedSummary, now: nowObj };
    }
    const existing = await CsActiveTimer.findOne({ userId });
    if (!existing) throw ApiError.notFound('No active CS timer found.');
    const shouldPause = action === 'pause';

    if (shouldPause && existing.status === 'running') {
      existing.status = 'paused';
      existing.pausedAt = nowDate;
      await existing.save();
    } else if (!shouldPause && existing.status === 'paused') {
      const pauseDelta = Math.max(0, nowObj.epochMs - new Date(existing.pausedAt || nowDate).getTime());
      existing.pausedAccumMs = (existing.pausedAccumMs || 0) + pauseDelta;
      existing.pausedAt = null;
      existing.status = 'running';
      await existing.save();
    }
    return { timer: computeActiveTimerSnapshot(existing.toObject(), nowObj.epochMs), now: nowObj };
  }

  if (action === 'stop') {
    const existing = await CsActiveTimer.findOne({ userId });
    if (!existing) throw ApiError.notFound('No active CS timer to stop.');

    const snap = computeActiveTimerSnapshot(existing.toObject(), nowObj.epochMs);
    const floorSec = existing.targetDurationSec < 60 ? 1 : 60;
    const loggedSec = Math.max(floorSec, snap.elapsedSec || existing.targetDurationSec);
    const loggedHours = Math.round((loggedSec / 3600) * 1000) / 1000;

    const sessionRes = await logStudySessionAndWrapUp(
      userId,
      {
        type: existing.mode === 'review' ? 'review' : existing.mode === 'rest' ? 'review' : existing.mode,
        startAt: existing.startedAt,
        endAt: nowDate,
        durationSec: loggedSec,
        localDate: nowObj.localDate,
        status: payload.abandonReason ? 'abandoned' : 'completed',
        abandonReason: payload.abandonReason || null,
        topicId: existing.topicId || null,
        topicName: existing.mode === 'learning' ? existing.label : '',
        projectId: existing.projectId || null,
        projectName: existing.mode === 'building' ? existing.label : '',
        whatLearned: payload.whatLearned || '',
        confidence: payload.confidence,
        wrapUpSkipped: !payload.whatLearned,
      },
      nowObj.timezone
    );

    if (existing.stageId) {
      await CsStageProgress.updateOne(
        { userId, stageId: existing.stageId },
        { $inc: { hoursLogged: loggedHours } }
      );
    }

    await CsActiveTimer.deleteOne({ _id: existing._id });

    const restProposal =
      existing.mode !== 'rest'
        ? computePostBlockRestProposal({
            completedDurationSec: loggedSec,
            blockType: existing.mode,
          })
        : null;

    return {
      stopped: true,
      timer: null,
      loggedSec,
      loggedMin: Math.round(loggedSec / 60),
      stageId: existing.stageId,
      label: existing.label,
      session: sessionRes.session,
      ledger: sessionRes.ledger,
      restProposal,
    };
  }

  throw ApiError.badRequest(`Unsupported timer action: ${action}`);
}

/**
 * Applies or rejects a proposed Plan Version cleanly (enforcing Major Plan Confirmation Guardrail).
 */
export async function acceptOrRejectPlanVersion(userId, planId, { decision = 'accept' } = {}, timezone = CS_CONFIG.DEFAULT_TZ) {
  if (!['accept', 'reject'].includes(decision)) {
    throw ApiError.badRequest('decision must be accept or reject');
  }
  const plan = await CsPlanVersion.findOne({ _id: planId, userId });
  if (!plan) throw ApiError.notFound('Plan version not found.');

  const nowObj = getAuthoritativeNow(timezone);

  if (decision === 'reject') {
    plan.status = 'rejected';
    await plan.save();
    await CsMentorMessage.updateMany(
      { userId, 'cards.planId': String(plan._id) },
      { $set: { 'cards.$[elem].status': 'rejected', 'cards.$[elem].requiresApproval': false } },
      { arrayFilters: [{ 'elem.planId': String(plan._id) }] }
    );
    return { plan: plan.toObject() };
  }

  await CsPlanVersion.updateMany(
    { userId, _id: { $ne: plan._id }, status: 'accepted' },
    { $set: { status: 'superseded' } }
  );

  plan.status = 'accepted';
  plan.acceptedAt = new Date(nowObj.epochMs);
  await plan.save();

  await Promise.all([
    CsMentorMessage.updateMany(
      { userId, 'cards.planId': String(plan._id) },
      { $set: { 'cards.$[elem].status': 'accepted', 'cards.$[elem].requiresApproval': false } },
      { arrayFilters: [{ 'elem.planId': String(plan._id) }] }
    ),
    CsMentorMessage.updateMany(
      { userId, 'cards.type': 'plan', 'cards.planId': { $ne: String(plan._id) }, 'cards.status': 'accepted' },
      { $set: { 'cards.$[oldElem].status': 'superseded', 'cards.$[oldElem].requiresApproval': false } },
      { arrayFilters: [{ 'oldElem.type': 'plan', 'oldElem.planId': { $ne: String(plan._id) }, 'oldElem.status': 'accepted' }] }
    ),
  ]);

  for (const st of plan.stagesSnapshot || []) {
    await CsStageProgress.updateOne(
      { userId, stageId: st.stageId },
      { $set: { plannedDays: st.plannedDays, plannedHours: st.plannedHours || 6 } }
    );
  }

  if (plan.dailyHours) {
    await CsMentorProfile.updateOne(
      { userId },
      { $set: { 'onboarding.dailyAvailableHours': plan.dailyHours } }
    );
  }

  await CsDecisionJournal.create({
    userId,
    localDate: nowObj.localDate,
    category: 'direction_choice',
    decisionTitle: `Accepted Plan v${plan.version}`,
    verdict: 'ACCEPTED_PLAN',
    reasoning: plan.summary,
    expectedOutcome: plan.nextAction || 'Follow updated stage timeline.',
    mentalModelApplied: 'Commitment & Iterative Feedback',
  });

  return { plan: plan.toObject() };
}

function redactArgsForAudit(rawArgs = {}) {
  const clone = { ...(rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) };
  if (clone.isPrivate && typeof clone.fact === 'string') {
    clone.fact = '[PRIVATE_NOTE_REDACTED]';
  }
  return clone;
}

/**
 * Executes a single Mentor tool with strict Zod validation + server-side CsToolAuditLog.
 */
export async function executeMentorTool({
  userId,
  user = null,
  threadId = null,
  messageId = null,
  toolName,
  rawArgs = {},
  timezone = CS_CONFIG.DEFAULT_TZ,
}) {
  const startMs = Date.now();
  const tz = sanitizeTimezone(timezone || user?.timezone || CS_CONFIG.DEFAULT_TZ);
  const schema = MENTOR_TOOL_ZOD_SCHEMAS[toolName];

  if (!schema) {
    await CsToolAuditLog.create({
      userId,
      threadId,
      messageId,
      toolName: String(toolName || 'unknown'),
      argsRedacted: redactArgsForAudit(rawArgs),
      validationStatus: 'zod_rejected',
      executionStatus: 'error',
      durationMs: Date.now() - startMs,
      resultSummary: `Unknown tool "${toolName}"`,
    });
    return { ok: false, toolName, error: `Unknown tool "${toolName}"`, card: null };
  }

  let parsedArgs;
  try {
    const obj = typeof rawArgs === 'string' ? JSON.parse(rawArgs || '{}') : rawArgs || {};
    parsedArgs = schema.parse(obj);
  } catch (zodErr) {
    await CsToolAuditLog.create({
      userId,
      threadId,
      messageId,
      toolName,
      argsRedacted: redactArgsForAudit(rawArgs),
      validationStatus: 'zod_rejected',
      executionStatus: 'error',
      durationMs: Date.now() - startMs,
      resultSummary: String(zodErr?.message || 'Zod validation error').slice(0, 480),
    });
    return {
      ok: false,
      toolName,
      error: `Invalid parameters for ${toolName}: ${zodErr?.message || 'validation error'}`,
      card: null,
    };
  }

  let resultData = {};
  let card = null;
  let extraCards = [];
  let timerUpdate = null;
  let executionStatus = 'ok';
  let resultSummary = '';

  try {
    const nowObj = getAuthoritativeNow(tz);

    switch (toolName) {
      case 'get_now': {
        resultData = nowObj;
        resultSummary = `Authoritative clock ${nowObj.formattedFull}`;
        break;
      }

      case 'get_user_state': {
        const snap = await buildCompactStateSnapshot(userId, user);
        resultData = parsedArgs.includeStages
          ? snap
          : { ...snap, stages: snap.stages.slice(0, 8) };
        resultSummary = `Stage ${snap.currentStage?.stageId}, Day ${snap.currentStage?.daysElapsed}/${snap.currentStage?.plannedDays}`;
        break;
      }

      case 'show_plan': {
        const snap = await buildCompactStateSnapshot(userId, user);
        const targetPlan = snap.proposedPlan || snap.activePlan;
        resultData = { plan: targetPlan, currentStage: snap.currentStage };
        if (targetPlan) {
          card = {
            type: 'plan',
            planId: String(targetPlan._id),
            version: targetPlan.version,
            status: targetPlan.status,
            requiresApproval: targetPlan.status === 'proposed',
            summary: targetPlan.summary,
            dailyHours: targetPlan.dailyHours,
            stagesSnapshot: targetPlan.stagesSnapshot || [],
            nextAction: targetPlan.nextAction || snap.currentStage?.nextTopic?.title || '',
          };
        }
        resultSummary = targetPlan ? `Displayed Plan v${targetPlan.version}` : 'No plan saved yet';
        break;
      }

      case 'update_plan': {
        const { stageDocs } = await ensureUserStagesInitialized(userId, tz);
        const latestVer = await CsPlanVersion.findOne({ userId }).sort({ version: -1 }).lean();
        const nextVer = (latestVer?.version || 0) + 1;
        await CsPlanVersion.updateMany(
          { userId, status: 'proposed' },
          { $set: { status: 'superseded' } }
        );

        const patchMap = new Map((parsedArgs.stagesPatch || []).map((p) => [p.stageId, p]));
        let cursorDate = nowObj.localDate;
        const activeOrUpcoming = stageDocs.filter((s) => s.status !== 'passed').slice(0, 5);
        const snapshot = activeOrUpcoming.map((s) => {
          const patch = patchMap.get(s.stageId);
          const plannedDays = patch?.plannedDays || s.plannedDays || 4;
          const startLocalDate = cursorDate;
          const targetEndLocalDate = addDaysToLocalDate(cursorDate, Math.max(1, plannedDays - 1));
          cursorDate = addDaysToLocalDate(targetEndLocalDate, 1);
          return {
            stageId: s.stageId,
            title: patch?.title || s.title,
            plannedDays,
            plannedHours: s.plannedHours || 6,
            startLocalDate,
            targetEndLocalDate,
          };
        });

        const proposed = await CsPlanVersion.create({
          userId,
          version: nextVer,
          status: 'proposed',
          summary: parsedArgs.summary,
          dailyHours: parsedArgs.dailyHours || 2.5,
          scheduleConstraints: parsedArgs.scheduleConstraints || '',
          stagesSnapshot: snapshot,
          nextAction: parsedArgs.nextAction || `Start ${snapshot[0]?.title || 'your current stage'}`,
          changeReason: parsedArgs.changeReason || 'Mentor proposed adjustment',
          sourceThreadId: threadId || null,
        });

        card = {
          type: 'plan',
          planId: String(proposed._id),
          version: proposed.version,
          status: 'proposed',
          requiresApproval: true,
          summary: proposed.summary,
          dailyHours: proposed.dailyHours,
          scheduleConstraints: proposed.scheduleConstraints,
          changeReason: proposed.changeReason,
          stagesSnapshot: proposed.stagesSnapshot,
          nextAction: proposed.nextAction,
        };
        resultData = { proposedPlan: proposed.toObject() };
        resultSummary = `Proposed Plan v${nextVer} (awaiting Accept/Adjust)`;
        break;
      }

      case 'start_timer': {
        const res = await runServerTimerAction(
          userId,
          'start',
          { ...parsedArgs, source: 'chat_tool', replaceExisting: Boolean(parsedArgs.durationSec) },
          tz
        );
        timerUpdate = res.timer;
        resultData = res;
        card = {
          type: 'timer',
          event: 'started',
          timer: res.timer,
        };
        const humanDur = formatHumanDuration(res.timer?.targetDurationSec || 60);
        resultSummary = `Started ${humanDur} ${parsedArgs.mode} timer (${res.timer?.label})`;
        break;
      }

      case 'pause_timer': {
        const res = await runServerTimerAction(userId, parsedArgs.action || 'pause', {}, tz);
        timerUpdate = res.timer;
        resultData = res;
        card = {
          type: 'timer',
          event: res.timer?.status || 'paused',
          timer: res.timer,
        };
        resultSummary = `Timer ${res.timer?.status}`;
        break;
      }

      case 'stop_timer': {
        const res = await runServerTimerAction(userId, 'stop', parsedArgs, tz);
        timerUpdate = null;
        resultData = res;
        card = {
          type: 'timer',
          event: 'stopped',
          timer: null,
          loggedMin: res.loggedMin,
          label: res.label,
          restProposal: res.restProposal || null,
        };
        resultSummary = res.restProposal?.shouldSuggestTimer
          ? `Stopped timer & logged ${res.loggedMin}m; suggested ${res.restProposal.recommendedRestMin}m rest`
          : `Stopped timer & logged ${res.loggedMin}m`;
        break;
      }

      case 'get_timer': {
        const res = await runServerTimerAction(userId, 'get', {}, tz);
        timerUpdate = res.timer;
        resultData = res;
        if (res.timer) {
          card = { type: 'timer', event: res.timer.status, timer: res.timer };
        }
        resultSummary = res.timer
          ? `Timer ${res.timer.status}: ${Math.round(res.timer.remainingSec / 60)}m left`
          : 'No timer running';
        break;
      }

      case 'open_lesson': {
        const snap = await buildCompactStateSnapshot(userId, user);
        const topicId = parsedArgs.topicId || snap.currentStage?.nextTopic?.id || 'l0:t:0';
        const topicTitle =
          parsedArgs.topicTitle ||
          snap.currentStage?.nextTopic?.title ||
          'var vs let vs const — and why const is the default';
        const { lesson } = await getOrBuildLesson({
          topicKey: topicId,
          topicTitle,
          stageId: snap.currentStage?.stageId || '',
          depthLevel: parsedArgs.depth || 'standard',
          useLlm: false,
        });
        resultData = {
          topicId: lesson.topicKey || topicId,
          topicKey: lesson.topicKey || topicId,
          stageId: lesson.stageId || snap.currentStage?.stageId || 's1_js_vars',
          topicTitle: lesson.title,
          depth: lesson.depthLevel,
          wordCount: lesson.wordCount,
          fleschKincaidGrade: lesson.fleschKincaidGrade,
          readabilityPassed: lesson.readabilityPassed,
          howItWorks: lesson.sections?.whatItIs || '',
          exampleCode: lesson.codeExamples?.[0]?.code || '',
        };
        card = {
          type: 'lesson',
          topicId: resultData.topicId,
          topicKey: resultData.topicKey,
          stageId: resultData.stageId,
          topicTitle: resultData.topicTitle,
          depth: resultData.depth,
          wordCount: lesson.wordCount,
          fleschKincaidGrade: lesson.fleschKincaidGrade,
          readabilityPassed: lesson.readabilityPassed,
          summary: String(lesson.sections?.whatItIs || '').slice(0, 260),
          exercisesCount: (lesson.sections?.exercises || []).length,
          quizCount: (lesson.sections?.recapQuiz || []).length,
        };
        resultSummary = `Opened lesson "${resultData.topicTitle}"`;
        break;
      }

      case 'start_stage_test': {
        try {
          const started = await startStageTest(userId, parsedArgs.stageId || null, {
            timezone: tz,
            useLlm: false,
          });
          resultData = {
            attemptId: String(started.attempt._id),
            stageId: started.attempt.stageId,
            title: started.attempt.stageTitle || started.stage?.title || 'Stage Test',
            attemptNumber: started.attempt.attemptNumber,
            questionCount: started.attempt.questions?.length || 5,
            passMarkPct: started.attempt.passMarkPct,
            status: 'in_progress',
            isRetest: started.isRetest,
            ready: true,
          };
          card = {
            type: 'stage_test',
            ...resultData,
          };
          resultSummary = `Started Stage Test #${resultData.attemptNumber} for ${resultData.stageId} (${resultData.questionCount} questions)`;
        } catch (gateErr) {
          executionStatus = 'gated_refusal';
          const details = gateErr?.details || {};
          resultData = {
            stageId: details.stageId || parsedArgs.stageId || 's1_js_vars',
            ready: false,
            blockedByRevision: Boolean(details.blockedByRevision),
            pendingRevisionTasks: details.pendingRevisionTasks || [],
            message: gateErr?.message || 'Stage test is currently locked.',
          };
          card = {
            type: 'stage_test',
            stageId: resultData.stageId,
            title: resultData.stageId,
            ready: false,
            blockedByRevision: Boolean(details.blockedByRevision),
            pendingTasksCount: (details.pendingRevisionTasks || []).length,
            passMarkPct: CS_CONFIG.STAGE_PASS_MARK_PCT,
            note: gateErr?.message || 'Complete previous stages first.',
          };
          resultSummary = gateErr?.message || 'Stage test gated';
        }
        break;
      }

      case 'assign_revision': {
        const assigned = await assignRevisionForStage(
          userId,
          parsedArgs.stageId || null,
          parsedArgs.concepts || [],
          parsedArgs.note || '',
          tz
        );
        resultData = {
          stageId: assigned.stageId,
          concepts: assigned.concepts,
          tasks: assigned.tasks,
          status: 'revision',
        };
        card = {
          type: 'revision',
          stageId: assigned.stageId,
          concepts: assigned.concepts,
          taskCount: assigned.tasks.length,
          note: parsedArgs.note || `Complete ${assigned.tasks.length} short revision task(s) to unlock a fresh retest.`,
        };
        resultSummary = `Assigned ${assigned.tasks.length} revision task(s) on ${assigned.concepts.join(', ')}`;
        break;
      }

      case 'request_portfolio_review': {
        if (!parsedArgs.githubUrl && !parsedArgs.liveUrl && !parsedArgs.notes) {
          executionStatus = 'gated_refusal';
          const prof = await CsMentorProfile.findOne({ userId }).lean();
          resultData = {
            needsInput: true,
            standard: resolveUserPortfolioStandard(prof?.portfolioStandardOverride),
            message:
              'Share a GitHub profile or repository URL (plus a live demo URL if deployed) to run an evidence-backed review.',
          };
          resultSummary = 'Requested GitHub/Live URL evidence';
        } else {
          const { review, card: reviewCard, progress } = await runPortfolioReview(
            userId,
            {
              targetType: parsedArgs.targetType || '',
              archetypeKey: parsedArgs.archetypeKey || 'general',
              projectTitle: parsedArgs.projectTitle || '',
              githubUrl: parsedArgs.githubUrl,
              liveUrl: parsedArgs.liveUrl,
              notes: parsedArgs.notes,
              useLlm: false,
            },
            { timezone: tz }
          );
          card = reviewCard;
          resultData = { review, progress };
          resultSummary = `Portfolio review completed (${review.verdictLabel}, score ${review.deterministicScore}/100)`;
        }
        break;
      }

      case 'schedule_reminder': {
        const delayMs = (parsedArgs.delayMinutes || 60) * 60000;
        const scheduledFor = new Date(nowObj.epochMs + delayMs);
        const nudge = await CsNudge.create({
          userId,
          nudgeType: parsedArgs.nudgeType,
          localDate: nowObj.localDate,
          scheduledFor,
          status: 'pending',
          messageText: parsedArgs.message,
        });
        card = {
          type: 'nudge',
          nudgeId: String(nudge._id),
          nudgeType: nudge.nudgeType,
          message: nudge.messageText,
          scheduledFor: scheduledFor.toISOString(),
        };
        resultData = { nudge: nudge.toObject() };
        resultSummary = `Scheduled reminder in ${parsedArgs.delayMinutes}m`;
        break;
      }

      case 'send_nudge': {
        const nudge = await CsNudge.create({
          userId,
          nudgeType: parsedArgs.nudgeType,
          localDate: nowObj.localDate,
          scheduledFor: new Date(nowObj.epochMs),
          status: 'delivered',
          messageText: parsedArgs.message,
          ctaAction: parsedArgs.ctaDurationMin ? { action: 'start_timer', durationMin: parsedArgs.ctaDurationMin } : null,
        });
        card = {
          type: 'nudge',
          nudgeId: String(nudge._id),
          nudgeType: nudge.nudgeType,
          message: nudge.messageText,
          ctaDurationMin: parsedArgs.ctaDurationMin || 25,
        };
        resultData = { nudge: nudge.toObject() };
        resultSummary = `Delivered ${nudge.nudgeType} nudge`;
        break;
      }

      case 'log_progress': {
        if (parsedArgs.kind === 'money_income' || parsedArgs.kind === 'money_cost') {
          const entry = await logMoneyEntry(
            userId,
            {
              type: parsedArgs.kind === 'money_income' ? 'income' : 'cost',
              originalAmount: parsedArgs.amountNgn || 0,
              originalCurrency: 'NGN',
              source: parsedArgs.note,
              settlementStatus: 'received',
              date: nowObj.localDate,
            },
            tz
          );
          resultData = { logged: 'money', entry };
          resultSummary = `Logged ₦${parsedArgs.amountNgn || 0} (${parsedArgs.kind})`;
        } else if (parsedArgs.kind === 'topic' && parsedArgs.refId) {
          const syncRes = await syncTopicToggleToStageProgress(userId, parsedArgs.refId, true, tz);
          resultData = { logged: 'topic', refId: parsedArgs.refId, stageSync: syncRes };
          resultSummary = `Marked topic ${parsedArgs.refId} complete`;
        } else {
          const profile = await getOrCreateProfile(userId);
          profile.memoryFacts.unshift({ category: 'context', fact: parsedArgs.note.slice(0, 450) });
          profile.memoryFacts = profile.memoryFacts.slice(0, 80);
          await profile.save();
          resultData = { logged: 'study_note', note: parsedArgs.note };
          resultSummary = 'Logged study progress note';
        }
        break;
      }

      case 'add_friend_note': {
        const evalRes = await evaluateAndSaveFriendNote({
          userId,
          user,
          noteText: parsedArgs.noteText,
          sourceLabel: parsedArgs.sourceLabel || 'Friend',
          threadId,
          timezone: tz,
          useLlm: false,
        });
        card = evalRes.card;
        if (evalRes.planCard) {
          extraCards.push(evalRes.planCard);
        }
        resultData = {
          friendNote: evalRes.friendNote,
          proposedPlan: evalRes.proposedPlan || null,
        };
        resultSummary = `Friend note verdict: ${evalRes.friendNote.relevanceVerdict}${evalRes.proposedPlan ? ' (Plan Card proposed)' : ''}`;
        break;
      }

      case 'propose_paths': {
        const { assessment, card: pathsCard } = await buildCareerAssessment({
          userId,
          user,
          concern: parsedArgs.concern || '',
          focusArea: parsedArgs.focusArea || '',
          timezone: tz,
          useLiveSearch: true,
        });
        card = pathsCard;
        resultData = assessment;
        resultSummary = `Presented dated AI-era assessment (${assessment.asOfDate}, ${assessment.knowledgeSource})`;
        break;
      }

      case 'save_note': {
        if (parsedArgs.isPrivate) {
          const entry = await createLifeEntry(
            userId,
            {
              date: nowObj.localDate,
              category: 'mood_energy',
              title: parsedArgs.fact.slice(0, 100),
              notes: parsedArgs.fact,
              isPrivate: true,
            },
            tz
          );
          resultData = { saved: 'private_life_entry', id: String(entry._id) };
          resultSummary = 'Saved private note (hidden from AI prompts)';
        } else {
          const memRes = await upsertMentorMemory({
            userId,
            category: parsedArgs.category === 'life' ? 'goal' : parsedArgs.category === 'blocker' ? 'struggle' : parsedArgs.category === 'context' ? 'preference' : parsedArgs.category,
            fact: parsedArgs.fact,
            source: 'app',
            explicitSaveRequested: true,
          });
          resultData = { saved: 'memory_fact', category: parsedArgs.category, memory: memRes.memory || null };
          resultSummary = `Saved durable memory fact [${parsedArgs.category}]`;
        }
        break;
      }
    }
  } catch (execErr) {
    executionStatus = 'error';
    resultSummary = String(execErr?.message || 'Execution error').slice(0, 480);
    await CsToolAuditLog.create({
      userId,
      threadId,
      messageId,
      toolName,
      argsRedacted: redactArgsForAudit(rawArgs),
      validationStatus: 'valid',
      executionStatus: 'error',
      durationMs: Date.now() - startMs,
      resultSummary,
    });
    return { ok: false, toolName, error: resultSummary, card: null };
  }

  await CsToolAuditLog.create({
    userId,
    threadId,
    messageId,
    toolName,
    argsRedacted: redactArgsForAudit(rawArgs),
    validationStatus: 'valid',
    executionStatus,
    durationMs: Date.now() - startMs,
    resultSummary,
  });

  return { ok: true, toolName, resultSummary, data: resultData, card, extraCards, timerUpdate };
}

/**
 * Deterministic fallback router when Groq is offline/TPD-limited so core clock, timer,
 * plan, and friend-note actions NEVER fail the learner.
 */
export function detectDeterministicFallbackIntent(userMessage = '') {
  const text = String(userMessage || '').trim();
  const lower = text.toLowerCase();
  if (!lower) return null;

  if (/\b(what time|current time|time is it|what day|today'?s date)\b/i.test(lower)) {
    return { toolName: 'get_now', args: {} };
  }
  const parsedTimer = parseTimerCommand(text);
  if (parsedTimer.isTimerCommand && !parsedTimer.needsDurationClarification) {
    return { toolName: parsedTimer.action, args: parsedTimer.args || {} };
  }
  if (/\b(start stage test|take stage test|take my test|start my test|retest)\b/i.test(lower)) {
    return { toolName: 'start_stage_test', args: {} };
  }
  if (/\b(show my plan|show plan|what'?s my plan|my study plan)\b/i.test(lower)) {
    return { toolName: 'show_plan', args: {} };
  }
  if (/\b(my friend said|friend told me|friend suggested|my guy said|my cousin said|a friend recommended|someone told me.*money)\b/i.test(lower)) {
    return { toolName: 'add_friend_note', args: { noteText: text, sourceLabel: 'Friend' } };
  }
  if (/\b(will ai replace|afraid of ai|scared of ai|ai improves? every month|is full[- ]?stack.*(?:good|worth|dead|safe)|other paths|alternative paths|ways to make money|career advice|adjacent paths)\b/i.test(lower)) {
    return { toolName: 'propose_paths', args: { concern: text } };
  }
  return null;
}

/**
 * Standalone quick helper to check active conversation messages count
 */
export async function getLastAssistantMessageId(threadId, userId) {
  const m = await CsMentorMessage.findOne({ threadId, userId, role: 'assistant' })
    .sort({ createdAt: -1 })
    .select('_id')
    .lean();
  return m?._id || null;
}
