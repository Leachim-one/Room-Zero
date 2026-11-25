import { test, describe, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import { env } from '../src/config/env.js';
import { MODULE_REGISTRY } from '../src/config/modules.js';
import { buildCsMentorSystemPrompt } from '../src/config/csMentorPrompt.js';
import {
  setClockOverride,
  resetClockOverride,
  getAuthoritativeNow,
  addDaysToLocalDate,
} from '../src/services/csClock.service.js';
import {
  MENTOR_TOOL_DEFINITIONS,
  MENTOR_TOOL_ZOD_SCHEMAS,
  executeMentorTool,
  acceptOrRejectPlanVersion,
  runServerTimerAction,
} from '../src/services/csMentorTools.service.js';
import { getCsShellBootstrap } from '../src/services/csMentorChat.service.js';
import {
  detectEmotionalState,
  buildEmotionalSafetyPromptBlock,
} from '../src/services/csMentorSafety.service.js';

import { User } from '../src/models/User.js';
import { Progress } from '../src/models/Progress.js';
import { CsMentorProfile } from '../src/models/CsMentorProfile.js';
import { CsMentorThread } from '../src/models/CsMentorThread.js';
import { CsMentorMessage } from '../src/models/CsMentorMessage.js';
import { CsDayLedger } from '../src/models/CsDayLedger.js';
import { CsMoneyLogEntry } from '../src/models/CsMoneyLogEntry.js';
import { CsExchangeRateCache } from '../src/models/CsExchangeRateCache.js';
import { PersonalLifeEntry } from '../src/models/PersonalLifeEntry.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { CsToolAuditLog } from '../src/models/CsToolAuditLog.js';
import { CsActiveTimer } from '../src/models/CsActiveTimer.js';
import { CsPlanVersion } from '../src/models/CsPlanVersion.js';
import { CsStageProgress } from '../src/models/CsStageProgress.js';
import { CsFriendNote } from '../src/models/CsFriendNote.js';
import { CsNudge } from '../src/models/CsNudge.js';

describe('CS-C1: Foundations (Time Truth, 18 Zod Tools, Timer Persistence, Safety & Reset)', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.create({
      name: 'C1 Trainee',
      email: `cs_c1_unit_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });

    await CsExchangeRateCache.findOneAndUpdate(
      { pair: 'USD_NGN' },
      {
        $set: {
          officialRate: 1480,
          parallelRate: 1525,
          eurNgnRate: 1620,
          gbpNgnRate: 1900,
          rateDate: '2026-11-19',
          fetchedAt: new Date(),
          provider: 'test_seed_fx',
          sourceUrl: 'https://open.er-api.com/v6/latest/USD',
        },
      },
      { upsert: true }
    );
  });

  afterEach(() => {
    resetClockOverride();
  });

  after(async () => {
    resetClockOverride();
    if (testUser?._id) {
      await MODULE_REGISTRY.cs.reset(testUser._id);
      await User.deleteOne({ _id: testUser._id });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  test('C1-01: Frozen Clock Time Truth (18:54Z -> 19:54 Africa/Lagos) & Prompt Injection', async () => {
    setClockOverride('2026-11-19T18:54:00Z');

    const nowObj = getAuthoritativeNow('Africa/Lagos');
    assert.equal(nowObj.localTimeHHMM, '19:54');
    assert.equal(nowObj.localDate, '2026-11-19');
    assert.equal(nowObj.timezone, 'Africa/Lagos');

    assert.equal(addDaysToLocalDate('2026-11-19', 4), '2026-11-23');

    const toolRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'get_now',
      rawArgs: {},
      timezone: 'Africa/Lagos',
    });

    assert.equal(toolRes.ok, true);
    assert.equal(toolRes.data.localTimeHHMM, '19:54');
    assert.equal(toolRes.data.localDate, '2026-11-19');

    const auditDoc = await CsToolAuditLog.findOne({
      userId: testUser._id,
      toolName: 'get_now',
    }).lean();
    assert.ok(auditDoc, 'CsToolAuditLog entry created for get_now');
    assert.equal(auditDoc.validationStatus, 'valid');

    const prompt = buildCsMentorSystemPrompt({
      authoritativeNow: nowObj,
      voicePreference: 'mentor',
    });
    assert.match(prompt, /19:54/);
    assert.match(prompt, /Africa\/Lagos/);
  });

  test('C1-02: All 18 Tools match Zod Schemas, log zod_rejected on bad args & execute valid actions', async () => {
    const defNames = MENTOR_TOOL_DEFINITIONS.map((d) => d.function.name).sort();
    const schemaNames = Object.keys(MENTOR_TOOL_ZOD_SCHEMAS).sort();
    assert.equal(defNames.length, 18);
    assert.equal(schemaNames.length, 18);
    assert.deepEqual(defNames, schemaNames);

    // Invalid args -> zod_rejected
    const badTimer = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'start_timer',
      rawArgs: { durationMin: 9999 },
      timezone: 'Africa/Lagos',
    });
    assert.equal(badTimer.ok, false);

    const badProgress = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'log_progress',
      rawArgs: { kind: 'invalid_kind', note: '' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(badProgress.ok, false);

    const rejectedLogs = await CsToolAuditLog.find({
      userId: testUser._id,
      validationStatus: 'zod_rejected',
    }).lean();
    assert.ok(rejectedLogs.length >= 2);

    // Bootstrap ensures Stage 1 & Plan v1 exist
    await getCsShellBootstrap(testUser._id, testUser);

    const stateRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'get_user_state',
      rawArgs: { includeStages: true },
      timezone: 'Africa/Lagos',
    });
    assert.equal(stateRes.ok, true);
    assert.equal(stateRes.data.currentStage.stageId, 's1_js_vars');

    const showPlanRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'show_plan',
      rawArgs: {},
      timezone: 'Africa/Lagos',
    });
    assert.equal(showPlanRes.ok, true);
    assert.equal(showPlanRes.card?.type, 'plan');

    // update_plan proposes v2 awaiting confirmation -> acceptOrRejectPlanVersion flips to accepted & supersedes v1
    const updatePlanRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'update_plan',
      rawArgs: {
        summary: 'Slow JS Variables slightly for deeper practice.',
        dailyHours: 2,
        nextAction: 'Compare const vs let on 5 examples',
        stagesPatch: [{ stageId: 's1_js_vars', plannedDays: 5 }],
      },
      timezone: 'Africa/Lagos',
    });
    assert.equal(updatePlanRes.ok, true);
    assert.equal(updatePlanRes.card?.status, 'proposed');
    assert.equal(updatePlanRes.card?.requiresApproval, true);

    const accepted = await acceptOrRejectPlanVersion(
      testUser._id,
      updatePlanRes.card.planId,
      { decision: 'accept' },
      'Africa/Lagos'
    );
    assert.equal(accepted.plan.status, 'accepted');
    const v1 = await CsPlanVersion.findOne({ userId: testUser._id, version: 1 }).lean();
    assert.equal(v1.status, 'superseded');

    // Friend scam screening
    const friendScam = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'add_friend_note',
      rawArgs: {
        noteText: 'Guaranteed 50% weekly forex ROI signal group — deposit N50k today!',
        sourceLabel: 'Cousin',
      },
      timezone: 'Africa/Lagos',
    });
    assert.equal(friendScam.ok, true);
    assert.equal(friendScam.card?.verdict, 'red_flag_scam');

    // Career paths card
    const pathsRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'propose_paths',
      rawArgs: { concern: 'Will AI replace full-stack developers?' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(pathsRes.ok, true);
    assert.equal(pathsRes.card?.type, 'paths_and_earning');

    // Private note redaction in CsToolAuditLog + saves PersonalLifeEntry
    const privRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'save_note',
      rawArgs: {
        category: 'life',
        fact: 'Very private personal worry about rent due tomorrow',
        isPrivate: true,
      },
      timezone: 'Africa/Lagos',
    });
    assert.equal(privRes.ok, true);
    const privAudit = await CsToolAuditLog.findOne({
      userId: testUser._id,
      toolName: 'save_note',
    })
      .sort({ createdAt: -1 })
      .lean();
    assert.equal(privAudit.argsRedacted.fact, '[PRIVATE_NOTE_REDACTED]');
    const privLifeCount = await PersonalLifeEntry.countDocuments({ userId: testUser._id, isPrivate: true });
    assert.ok(privLifeCount >= 1);

    // Money cost via log_progress
    const moneyRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'log_progress',
      rawArgs: { kind: 'money_cost', note: 'MTN monthly coding data bundle', amountNgn: 5000 },
      timezone: 'Africa/Lagos',
    });
    assert.equal(moneyRes.ok, true);

    // Reminder, nudge, revision, stage test
    const remRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'schedule_reminder',
      rawArgs: { message: 'Review variables notes after dinner', delayMinutes: 45 },
      timezone: 'Africa/Lagos',
    });
    assert.equal(remRes.ok, true);

    const nudgeRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'send_nudge',
      rawArgs: { message: 'Ready for one clean 25m sprint?', nudgeType: 'daily_plan', ctaDurationMin: 25 },
      timezone: 'Africa/Lagos',
    });
    assert.equal(nudgeRes.ok, true);

    const revRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'assign_revision',
      rawArgs: { stageId: 's1_js_vars', concepts: ['const vs let reassignment'], note: 'Trace 3 small snippets' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(revRes.ok, true);

    const testCheckRes = await executeMentorTool({
      userId: testUser._id,
      user: testUser,
      toolName: 'start_stage_test',
      rawArgs: { stageId: 's1_js_vars' },
      timezone: 'Africa/Lagos',
    });
    assert.equal(testCheckRes.ok, true);
    assert.equal(testCheckRes.card?.type, 'stage_test');
  });

  test('C1-03: Server-Persisted Timer Lifecycle (Start -> Elapsed -> Pause -> Resume -> Stop -> Stage Hours)', async () => {
    setClockOverride('2026-11-19T18:00:00Z');
    const started = await runServerTimerAction(
      testUser._id,
      'start',
      { mode: 'learning', durationMin: 25, label: 'JS const vs let', stageId: 's1_js_vars' },
      'Africa/Lagos'
    );
    assert.equal(started.timer.remainingSec, 1500);
    assert.equal(started.timer.status, 'running');

    // +10 minutes -> 600s elapsed, 900s remaining
    setClockOverride('2026-11-19T18:10:00Z');
    const mid = await runServerTimerAction(testUser._id, 'get', {}, 'Africa/Lagos');
    assert.equal(mid.timer.elapsedSec, 600);
    assert.equal(mid.timer.remainingSec, 900);

    // Pause at 18:10, advance 5 mins to 18:15, resume
    await runServerTimerAction(testUser._id, 'pause', {}, 'Africa/Lagos');
    setClockOverride('2026-11-19T18:15:00Z');
    const resumed = await runServerTimerAction(testUser._id, 'resume', {}, 'Africa/Lagos');
    assert.equal(resumed.timer.pausedAccumMs, 300000);
    assert.equal(resumed.timer.elapsedSec, 600);
    assert.equal(resumed.timer.status, 'running');

    // +5 more minutes active (18:20Z -> 15 active mins total) -> stop & log
    setClockOverride('2026-11-19T18:20:00Z');
    const stopped = await runServerTimerAction(
      testUser._id,
      'stop',
      { whatLearned: 'Understood const vs let cleanly', confidence: 4 },
      'Africa/Lagos'
    );
    assert.equal(stopped.stopped, true);
    assert.equal(stopped.loggedMin, 15);
    assert.equal(await CsActiveTimer.countDocuments({ userId: testUser._id }), 0);

    const stageDoc = await CsStageProgress.findOne({ userId: testUser._id, stageId: 's1_js_vars' }).lean();
    assert.ok(stageDoc.hoursLogged > 0, 'Stage hoursLogged updated after timer stop');
  });

  test('C1-04: Beginner Starting Stage (JS Variables), Sleeping Hours (22:00-06:30) & Portfolio Standard', async () => {
    const freshUser = await User.create({
      name: 'Fresh Beginner',
      email: `cs_c1_fresh_${Date.now()}@roomzero.test`,
      password: 'TestPassword123!',
      timezone: 'Africa/Lagos',
    });
    try {
      const shell = await getCsShellBootstrap(freshUser._id, freshUser);
      assert.equal(shell.stages[0].stageId, 's1_js_vars');
      assert.equal(shell.stages[0].status, 'active');
      assert.equal(shell.stages[0].allowedProjectIds.length, 0);

      const condStage = shell.stages.find((s) => s.stageId === 's3_js_cond');
      assert.ok(condStage.allowedProjectIds.includes('l0:p:0'));

      assert.equal(shell.notificationSettings.schedule.quietHoursStart, '22:00');
      assert.equal(shell.notificationSettings.schedule.quietHoursEnd, '06:30');
      assert.equal(shell.notificationSettings.schedule.dailyCap, 3);
      assert.equal(shell.portfolioStandard.coreRequiredCount, 4);
      assert.equal(shell.portfolioStandard.totalTargetCount, 5);
    } finally {
      await MODULE_REGISTRY.cs.reset(freshUser._id);
      await User.deleteOne({ _id: freshUser._id });
    }
  });

  test('C1-05: Emotional Safety Guardrail softens Drill Instructor on persistent low mood', () => {
    const lowMood = detectEmotionalState('I feel completely hopeless and worthless right now');
    assert.equal(lowMood.level, 'persistent_low_mood');
    const safetyBlock = buildEmotionalSafetyPromptBlock(lowMood);
    assert.match(safetyBlock, /Drop ALL Drill Instructor bluntness/i);
    assert.match(safetyBlock, /health professional|counselor/i);

    const discouraged = detectEmotionalState("I'm stuck and I feel overwhelmed by closures");
    assert.equal(discouraged.level, 'discouraged');
    const prompt = buildCsMentorSystemPrompt({
      voicePreference: 'drill_instructor',
      emotionalState: lowMood,
      authoritativeNow: getAuthoritativeNow('Africa/Lagos'),
    });
    assert.match(prompt, /PRIORITY HUMAN CARE MODE ACTIVE/);
    assert.match(prompt, /ACTIVE OVERSEER VOICE \(MENTOR/);
    assert.doesNotMatch(prompt, /ACTIVE OVERSEER VOICE \(DRILL INSTRUCTOR/);
  });

  test('C1-06: Reset Registry wipes legacy CS, Life, Progress & all 6 new C1 models completely', async () => {
    await CsDayLedger.findOneAndUpdate(
      { userId: testUser._id, date: '2026-11-19' },
      { $set: { topicsStudied: [{ topicId: 'l0:t:0', topicName: 'var vs let vs const' }] } },
      { upsert: true }
    );
    await Progress.findOneAndUpdate(
      { userId: testUser._id, itemId: 'l0:t:0' },
      { $set: { levelId: 'l0', itemType: 'topic', completed: true } },
      { upsert: true }
    );
    await runServerTimerAction(testUser._id, 'start', { durationMin: 15, label: 'Reset Check' }, 'Africa/Lagos');

    await MODULE_REGISTRY.cs.reset(testUser._id);

    const collections = [
      ['CsMentorProfile', CsMentorProfile],
      ['CsMentorThread', CsMentorThread],
      ['CsMentorMessage', CsMentorMessage],
      ['CsDayLedger', CsDayLedger],
      ['CsMoneyLogEntry', CsMoneyLogEntry],
      ['PersonalLifeEntry', PersonalLifeEntry],
      ['CsNotificationSetting', CsNotificationSetting],
      ['Progress', Progress],
      ['CsToolAuditLog', CsToolAuditLog],
      ['CsActiveTimer', CsActiveTimer],
      ['CsPlanVersion', CsPlanVersion],
      ['CsStageProgress', CsStageProgress],
      ['CsFriendNote', CsFriendNote],
      ['CsNudge', CsNudge],
    ];

    for (const [label, Model] of collections) {
      const remaining = await Model.countDocuments({ userId: testUser._id });
      assert.equal(remaining, 0, `${label} must have 0 remaining docs after CS reset`);
    }
  });
});
