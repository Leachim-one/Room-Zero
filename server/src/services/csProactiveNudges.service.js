import { CsNudge } from '../models/CsNudge.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { CsNotificationLog } from '../models/CsNotificationLog.js';
import { CsMentorThread } from '../models/CsMentorThread.js';
import { CsMentorMessage } from '../models/CsMentorMessage.js';
import { CsStageProgress } from '../models/CsStageProgress.js';
import { CsRevisionTask } from '../models/CsRevisionTask.js';
import { CsActiveTimer } from '../models/CsActiveTimer.js';
import { CsDayLedger } from '../models/CsDayLedger.js';
import {
  getAuthoritativeNow,
  calendarDayDiff,
  sanitizeTimezone,
} from './csClock.service.js';
import {
  ensureUserStagesInitialized,
  computeStageTiming,
} from './csStageCatalog.service.js';
import { getOrCreateProfile } from './csMentorProfile.service.js';
import {
  isWithinQuietHours,
  getServerNotificationEnvStatus,
  stripMarkdownForPlainText,
  dispatchThroughProviders,
  getOrCreateNotificationSetting,
} from './csNotifications.service.js';
import { isFeatureEnabledForUser } from './featureToggleGuard.service.js';

export const NUDGE_TYPES = [
  'daily_plan',
  'stage_overdue',
  'revision_due',
  'timer_checkin',
  'streak_support',
  'custom_reminder',
];

export const TOGGLEABLE_NUDGE_TYPES = [
  'daily_plan',
  'stage_overdue',
  'revision_due',
  'timer_checkin',
  'streak_support',
];

const SCHEDULER_INTERVAL_MS = 60 * 1000;
let proactiveSchedulerTimer = null;

function mapNudgeTypeToLogTrigger(nudgeType) {
  switch (nudgeType) {
    case 'daily_plan':
    case 'timer_checkin':
      return 'daily_lockin';
    case 'stage_overdue':
    case 'streak_support':
      return 'not_started_nudge';
    case 'revision_due':
      return 'standby_revisit';
    default:
      return 'test';
  }
}

function parseHHMMToMinutes(hhmm = '08:30') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function getWebPushCapabilityReport() {
  const envStatus = getServerNotificationEnvStatus();
  const vapidPublicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const vapidPrivateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const vapidConfigured = Boolean(
    envStatus?.webPush?.ready || (vapidPublicKey && vapidPrivateKey)
  );

  return {
    ...envStatus,
    vapidConfigured,
    vapidPublicKey: vapidConfigured ? vapidPublicKey : '',
    requiresHttpsInProduction: true,
    iosPwaRequirement:
      'On iPhone/iPad (iOS 16.4+), background Web Push only works after using Share -> Add to Home Screen and opening the installed PWA.',
    alarmHonestyNote:
      'Web apps cannot create or ring native Android/iOS OS Alarm Clock entries. Room Zero uses in-app foreground audio chimes plus optional Web Push alerts.',
  };
}

export async function evaluateNudgeDeliveryGate({
  userId,
  setting,
  nudgeType = 'daily_plan',
  featureId = 'cs',
  disabledFeatures = null,
  nowObj,
  bypassSleepingHours = false,
  bypassCap = false,
  bypassMute = false,
  bypassTypeToggle = false,
}) {
  const dailyCapDefault = Math.max(1, Math.min(10, Number(setting?.schedule?.dailyCap ?? 3)));
  const featureEnabled = await isFeatureEnabledForUser(userId, featureId, {
    disabledFeaturesOverride: disabledFeatures,
  });
  if (!featureEnabled) {
    return {
      allowed: false,
      skipStatus: 'skipped_disabled',
      reason: `Feature "${featureId}" is turned off in Settings.`,
      deliveredToday: 0,
      dailyCap: dailyCapDefault,
    };
  }

  const schedule = setting?.schedule || {};

  if (
    !bypassTypeToggle &&
    schedule.perTypeToggles &&
    Object.prototype.hasOwnProperty.call(schedule.perTypeToggles, nudgeType) &&
    schedule.perTypeToggles[nudgeType] === false
  ) {
    return {
      allowed: false,
      skipStatus: 'skipped_disabled',
      reason: `Nudge type "${nudgeType}" is disabled in preferences.`,
      deliveredToday: 0,
      dailyCap: Math.max(1, Math.min(10, Number(schedule.dailyCap ?? 3))),
    };
  }

  if (!bypassMute && schedule.mutedUntil) {
    const mutedMs = new Date(schedule.mutedUntil).getTime();
    if (!Number.isNaN(mutedMs) && mutedMs > nowObj.epochMs) {
      return {
        allowed: false,
        skipStatus: 'skipped_muted',
        reason: `Nudges are muted until ${new Date(mutedMs).toISOString()}.`,
        mutedUntil: new Date(mutedMs).toISOString(),
        deliveredToday: 0,
        dailyCap: Math.max(1, Math.min(10, Number(schedule.dailyCap ?? 3))),
      };
    }
  }

  const quietStart = schedule.quietHoursStart || '22:00';
  const quietEnd = schedule.quietHoursEnd || '06:30';
  if (!bypassSleepingHours && isWithinQuietHours(nowObj.localTimeHHMM, quietStart, quietEnd)) {
    return {
      allowed: false,
      skipStatus: 'skipped_sleeping',
      reason: `Suppressed during sleeping hours (${quietStart}–${quietEnd} ${nowObj.timezone}).`,
      deliveredToday: 0,
      dailyCap: Math.max(1, Math.min(10, Number(schedule.dailyCap ?? 3))),
    };
  }

  const dailyCap = Math.max(1, Math.min(10, Number(schedule.dailyCap ?? 3)));
  const deliveredToday = await CsNudge.countDocuments({
    userId,
    localDate: nowObj.localDate,
    status: { $in: ['delivered', 'acted', 'dismissed'] },
  });

  if (!bypassCap && deliveredToday >= dailyCap) {
    return {
      allowed: false,
      skipStatus: 'skipped_cap',
      reason: `Daily frequency cap (${dailyCap}/day) already reached for ${nowObj.localDate}.`,
      deliveredToday,
      dailyCap,
    };
  }

  return {
    allowed: true,
    skipStatus: null,
    reason: 'allowed',
    deliveredToday,
    dailyCap,
  };
}

export async function composeContextAwareNudge({
  userId,
  nudgeType = null,
  profile = null,
  setting = null,
  stageDocs = null,
  nowObj = null,
  triggerReason = '',
}) {
  const activeProfile = profile || (await getOrCreateProfile(userId));
  const tz = sanitizeTimezone(activeProfile.timezone || setting?.timezone);
  const resolvedNow = nowObj || getAuthoritativeNow(tz);

  const [stagesResult, pendingRevisions, activeTimer, recentLedgers] = await Promise.all([
    stageDocs
      ? Promise.resolve({ stageDocs })
      : ensureUserStagesInitialized(userId, tz, new Date(resolvedNow.epochMs)),
    CsRevisionTask.find({ userId, status: 'pending' }).sort({ updatedAt: -1 }).limit(5).lean(),
    CsActiveTimer.findOne({ userId }).lean(),
    CsDayLedger.find({ userId }).sort({ date: -1 }).limit(7).lean(),
  ]);

  const stages = stagesResult.stageDocs || [];
  const activeStage =
    stages.find((s) => ['active', 'ready_for_test', 'revision', 'testing'].includes(s.status)) ||
    stages[0] || {
      stageId: 's1_js_vars',
      title: 'JS Variables & Data Types',
      plannedDays: 4,
      completedTopicIds: [],
    };

  const timing = computeStageTiming(activeStage, resolvedNow.localDate);
  const topicsDone = Array.isArray(activeStage.completedTopicIds)
    ? activeStage.completedTopicIds.length
    : 0;
  const focusMinutes = Math.max(
    15,
    Math.min(50, Math.round(((Number(activeProfile.dailyAvailableHours) || 2) * 60) / 3) || 25)
  );
  const learnerName = activeProfile.preferredName || 'there';

  const latestLedgerDate = recentLedgers[0]?.date || null;
  const gapDays = latestLedgerDate ? calendarDayDiff(latestLedgerDate, resolvedNow.localDate) : null;

  let resolvedType = nudgeType;
  if (!resolvedType || !NUDGE_TYPES.includes(resolvedType)) {
    if (activeTimer && (activeTimer.status === 'running' || activeTimer.status === 'paused')) {
      resolvedType = 'timer_checkin';
    } else if (pendingRevisions.length > 0) {
      resolvedType = 'revision_due';
    } else if (timing.overdue) {
      resolvedType = 'stage_overdue';
    } else if (gapDays !== null && gapDays >= 2) {
      resolvedType = 'streak_support';
    } else {
      resolvedType = 'daily_plan';
    }
  }

  let title = `Today's CS Block — ${activeStage.title}`;
  let messageText = '';
  let ctaLabel = `Start ${focusMinutes}m Timer`;
  let ctaAction = {
    type: 'start_timer',
    stageId: activeStage.stageId,
    mode: 'learning',
    durationMinutes: focusMinutes,
    durationMin: focusMinutes,
    label: activeStage.title,
  };

  if (resolvedType === 'stage_overdue') {
    const overdueDetail =
      timing.daysOverdue > 0
        ? `${timing.daysOverdue} day${timing.daysOverdue === 1 ? '' : 's'} past its ${timing.plannedDays}-day target`
        : 'ready for a checkpoint push';
    title = `Stage Pace Check-In — ${activeStage.title}`;
    messageText = `${learnerName}, **${activeStage.title}** is ${overdueDetail}. Knock out one ${focusMinutes}m sprint now (${topicsDone} topics completed so far) or ask your Mentor to rebalance the plan.`;
  } else if (resolvedType === 'revision_due') {
    const firstTitle = pendingRevisions[0]?.title || activeStage.title;
    const revCount = pendingRevisions.length;
    title = `${revCount || '1+'} Pending Revision${revCount === 1 ? '' : 's'} Waiting`;
    messageText = `Review check-in for **${activeStage.title}**: ${
      revCount > 0
        ? `you have **${revCount}** pending revision item${revCount === 1 ? '' : 's'} (starting with "${firstTitle}").`
        : `finish a short revision recall block on "${firstTitle}".`
    } Clearing revisions unlocks clean stage test readiness.`;
    ctaLabel = 'Open Revisions';
    ctaAction = {
      type: 'open_revisions',
      stageId: activeStage.stageId,
      conceptId: pendingRevisions[0]?.conceptId || null,
      destination: 'roadmap',
      durationMinutes: focusMinutes,
    };
  } else if (resolvedType === 'timer_checkin') {
    const timerState = activeTimer?.status === 'paused' ? 'paused' : 'active';
    const timerLabel = activeTimer?.label || activeStage.title;
    title = `Focus Timer Check-In`;
    messageText = `Your focus timer on **${timerLabel}** is currently **${timerState}**. Resume to finish the block cleanly or stop & wrap up what you learned.`;
    ctaLabel = 'Open Timer & Mentor';
    ctaAction = {
      type: 'focus_timer',
      stageId: activeStage.stageId,
      destination: 'mentor',
      durationMinutes: focusMinutes,
    };
  } else if (resolvedType === 'streak_support') {
    const gapText =
      gapDays !== null && gapDays >= 2
        ? `It has been ${gapDays} days since your last logged CS session.`
        : 'Consistency compounds fast at this stage.';
    title = `Steady Cadence Support — ${activeStage.title}`;
    messageText = `${gapText} A single ${focusMinutes}-minute sprint on **${activeStage.title}** keeps your momentum intact with zero burnout.`;
  } else if (resolvedType === 'custom_reminder') {
    title = 'Scheduled Study Reminder';
    messageText =
      String(triggerReason || '').trim() ||
      `Reminder for **${activeStage.title}**: carve out ${focusMinutes}m right now for your next milestone.`;
  } else {
    title = `Today's CS Plan — ${activeStage.title}`;
    messageText = `Ready for a focused ${focusMinutes}m block on **${activeStage.title}**, ${learnerName}? (${topicsDone} topics logged so far — one concrete sprint beats waiting for perfect energy.)`;
  }

  if (setting?.schedule?.quoteWhyInMessages && activeProfile.ambitionStatement) {
    const shortWhy = String(activeProfile.ambitionStatement).trim().slice(0, 140);
    messageText = `${messageText}\n\nWhy you started: "${shortWhy}${
      activeProfile.ambitionStatement.length > 140 ? '...' : ''
    }"`;
  }

  return {
    nudgeType: resolvedType,
    title: title.slice(0, 195),
    messageText: messageText.slice(0, 980),
    ctaLabel: ctaLabel.slice(0, 115),
    ctaAction,
  };
}

async function getOrCreatePrimaryThread(userId) {
  let thread = await CsMentorThread.findOne({ userId, archived: false })
    .sort({ isPrimary: -1, lastMessageAt: -1 })
    .lean();
  if (thread) return thread;
  const created = await CsMentorThread.create({
    userId,
    title: 'Room Zero CS Mentor',
    isPrimary: true,
    lastMessageAt: new Date(),
  });
  return created.toObject();
}

function buildNudgeCardPayload(nudgeDoc) {
  const durationMin =
    Number(nudgeDoc?.ctaAction?.durationMinutes || nudgeDoc?.ctaAction?.durationMin || 25) || 25;
  return {
    type: 'nudge',
    nudgeId: String(nudgeDoc._id),
    nudgeType: nudgeDoc.nudgeType,
    title: nudgeDoc.title || 'Mentor Check-In',
    message: nudgeDoc.messageText,
    messageText: nudgeDoc.messageText,
    status: nudgeDoc.status,
    ctaLabel: nudgeDoc.ctaLabel || `Start ${durationMin}m Timer`,
    ctaDurationMin: durationMin,
    ctaAction: nudgeDoc.ctaAction || null,
    localDate: nudgeDoc.localDate,
  };
}

export async function deliverProactiveNudge({
  userId,
  user = null,
  nudgeType = null,
  explicitNow = null,
  existingNudgeDoc = null,
  title = '',
  messageText = '',
  ctaLabel = '',
  ctaAction = null,
  triggerReason = '',
  requestedChannels = null,
  transports = {},
  featureId = 'cs',
  disabledFeatures = null,
  bypassSleepingHours = false,
  bypassCap = false,
  bypassMute = false,
  bypassTypeToggle = false,
  recordSkipped = true,
}) {
  const [profile, setting] = await Promise.all([
    getOrCreateProfile(userId, user),
    getOrCreateNotificationSetting(userId, user),
  ]);

  const tz = sanitizeTimezone(profile.timezone || user?.timezone || setting?.timezone);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const resolvedInputType = existingNudgeDoc?.nudgeType || nudgeType || 'daily_plan';

  const composed =
    messageText && title
      ? {
          nudgeType: resolvedInputType,
          title: String(title).slice(0, 195),
          messageText: String(messageText).slice(0, 980),
          ctaLabel: String(ctaLabel || 'Start 25m Timer').slice(0, 115),
          ctaAction: ctaAction || { type: 'start_timer', durationMinutes: 25, durationMin: 25 },
        }
      : await composeContextAwareNudge({
          userId,
          nudgeType,
          profile,
          setting,
          nowObj,
          triggerReason,
        });

  const gate = await evaluateNudgeDeliveryGate({
    userId,
    setting,
    nudgeType: composed.nudgeType,
    featureId,
    disabledFeatures,
    nowObj,
    bypassSleepingHours,
    bypassCap,
    bypassMute,
    bypassTypeToggle,
  });

  if (!gate.allowed) {
    if (existingNudgeDoc) {
      existingNudgeDoc.status = gate.skipStatus;
      existingNudgeDoc.readAt = existingNudgeDoc.readAt || new Date(nowObj.epochMs);
      await existingNudgeDoc.save();
      return {
        delivered: false,
        skipped: true,
        skipStatus: gate.skipStatus,
        reason: gate.reason,
        nudge: existingNudgeDoc.toObject(),
        now: nowObj,
      };
    }

    let skippedNudge = null;
    if (recordSkipped) {
      skippedNudge = await CsNudge.create({
        userId,
        nudgeType: composed.nudgeType,
        localDate: nowObj.localDate,
        scheduledFor: new Date(nowObj.epochMs),
        status: gate.skipStatus,
        title: composed.title,
        messageText: composed.messageText,
        ctaLabel: composed.ctaLabel,
        ctaAction: composed.ctaAction,
        readAt: new Date(nowObj.epochMs),
      });
    }

    return {
      delivered: false,
      skipped: true,
      skipStatus: gate.skipStatus,
      reason: gate.reason,
      nudge: skippedNudge ? skippedNudge.toObject() : null,
      now: nowObj,
    };
  }

  let nudgeDoc = existingNudgeDoc;
  if (nudgeDoc) {
    nudgeDoc.status = 'delivered';
    nudgeDoc.snoozedUntil = null;
    nudgeDoc.localDate = nowObj.localDate;
    nudgeDoc.title = nudgeDoc.title || composed.title;
    nudgeDoc.messageText = nudgeDoc.messageText || composed.messageText;
    nudgeDoc.ctaLabel = nudgeDoc.ctaLabel || composed.ctaLabel;
    nudgeDoc.ctaAction = nudgeDoc.ctaAction || composed.ctaAction;
    nudgeDoc.readAt = null;
    await nudgeDoc.save();
  } else {
    nudgeDoc = await CsNudge.create({
      userId,
      nudgeType: composed.nudgeType,
      localDate: nowObj.localDate,
      scheduledFor: new Date(nowObj.epochMs),
      status: 'delivered',
      title: composed.title,
      messageText: composed.messageText,
      ctaLabel: composed.ctaLabel,
      ctaAction: composed.ctaAction,
      readAt: null,
    });
  }

  const thread = await getOrCreatePrimaryThread(userId);
  const cardPayload = buildNudgeCardPayload(nudgeDoc);

  const chatMsg = await CsMentorMessage.create({
    userId,
    threadId: thread._id,
    role: 'assistant',
    content: nudgeDoc.messageText,
    voiceUsed: 'mentor',
    modelUsed: 'proactive-nudge-scheduler',
    nudgeId: nudgeDoc._id,
    cards: [cardPayload],
  });

  await CsMentorThread.updateOne(
    { _id: thread._id },
    {
      $set: { lastMessageAt: new Date(nowObj.epochMs) },
      $inc: { messageCount: 1 },
    }
  );

  let channelResults = [{ channel: 'in_app', status: 'delivered', detail: 'Mentor chat card delivered' }];
  const enabledExternal = ['webPush', 'telegram', 'email', 'whatsapp'].filter((ch) =>
    Boolean(setting?.channels?.[ch]?.enabled)
  );
  const effectiveChannels =
    Array.isArray(requestedChannels) && requestedChannels.length > 0
      ? requestedChannels
      : enabledExternal;

  if (effectiveChannels.length > 0 || (transports && Object.keys(transports).length > 0)) {
    try {
      const dispatchRes = await dispatchThroughProviders({
        userId,
        setting,
        localDate: nowObj.localDate,
        explicitNow: new Date(nowObj.epochMs),
        nudgeId: String(nudgeDoc._id),
        idempotencyKey: `nudge:${String(nudgeDoc._id)}`,
        triggerType: mapNudgeTypeToLogTrigger(composed.nudgeType),
        messagePayload: {
          title: nudgeDoc.title || 'Room Zero CS Check-In',
          body: stripMarkdownForPlainText(nudgeDoc.messageText),
          text: stripMarkdownForPlainText(nudgeDoc.messageText),
          url: '/cs',
        },
        requestedChannels: effectiveChannels.length > 0 ? effectiveChannels : undefined,
        bypassQuietHours: Boolean(bypassSleepingHours),
        transports: transports && typeof transports === 'object' ? transports : {},
      });
      if (Array.isArray(dispatchRes?.results) && dispatchRes.results.length > 0) {
        channelResults = [...channelResults, ...dispatchRes.results];
      }
      if (dispatchRes?.log?._id) {
        await CsNotificationLog.updateOne(
          { _id: dispatchRes.log._id },
          { $set: { readAt: new Date(nowObj.epochMs) } }
        );
      }
    } catch (err) {
      channelResults.push({
        channel: 'external_dispatch',
        status: 'failed',
        detail: err?.message || 'External dispatch skipped',
      });
    }
  }

  nudgeDoc.chatMessageId = chatMsg._id;
  nudgeDoc.channelResults = channelResults;
  await nudgeDoc.save();

  return {
    delivered: true,
    skipped: false,
    skipStatus: null,
    reason: 'delivered',
    nudge: nudgeDoc.toObject(),
    chatMessage: chatMsg.toObject(),
    channelResults,
    now: nowObj,
  };
}

export async function deliverDueScheduledNudgesForUser(userId, user = null, options = {}) {
  const {
    explicitNow = null,
    transports = {},
    featureId = 'cs',
    disabledFeatures = null,
  } = options;
  const profile = await getOrCreateProfile(userId, user);
  const tz = sanitizeTimezone(profile.timezone || user?.timezone);
  const nowObj = getAuthoritativeNow(tz, explicitNow);
  const nowDt = new Date(nowObj.epochMs);

  const dueDocs = await CsNudge.find({
    userId,
    $or: [
      { status: 'pending', scheduledFor: { $lte: nowDt } },
      { status: 'snoozed', snoozedUntil: { $ne: null, $lte: nowDt } },
    ],
  })
    .sort({ scheduledFor: 1, snoozedUntil: 1 })
    .limit(3);

  if (dueDocs.length === 0) {
    return { processed: 0, deliveredCount: 0, results: [] };
  }

  const results = [];
  let deliveredCount = 0;
  for (const doc of dueDocs) {
    const res = await deliverProactiveNudge({
      userId,
      user,
      nudgeType: doc.nudgeType,
      explicitNow: nowDt,
      existingNudgeDoc: doc,
      transports: transports && typeof transports === 'object' ? transports : {},
      featureId,
      disabledFeatures,
    });
    if (res.delivered) deliveredCount += 1;
    results.push(res);
  }

  return { processed: dueDocs.length, deliveredCount, results };
}

export async function runProactiveNudgeSweep({
  nowDate = null,
  transports = {},
  userId = null,
  disabledFeatures = null,
} = {}) {
  const query = userId ? { userId } : {};
  const settings = await CsNotificationSetting.find(query);

  const summary = {
    checkedUsers: settings.length,
    dueDelivered: 0,
    scheduledDelivered: 0,
    skippedCount: 0,
    results: [],
  };

  for (const setting of settings) {
    const uid = setting.userId;
    const dueRes = await deliverDueScheduledNudgesForUser(uid, null, {
      explicitNow: nowDate,
      transports: transports && typeof transports === 'object' ? transports : {},
      disabledFeatures,
    });
    summary.dueDelivered += dueRes.deliveredCount;
    for (const r of dueRes.results) {
      if (r.skipped) summary.skippedCount += 1;
      summary.results.push({ userId: String(uid), ...r });
    }

    const hasStages = await CsStageProgress.exists({ userId: uid });
    if (!hasStages) continue;

    const profile = await getOrCreateProfile(uid);
    const tz = sanitizeTimezone(profile.timezone || setting.timezone);
    const nowObj = getAuthoritativeNow(tz, nowDate);
    const nowMin = parseHHMMToMinutes(nowObj.localTimeHHMM);
    const slots = setting.schedule?.dailyReminderTimes?.length
      ? setting.schedule.dailyReminderTimes
      : ['08:30', '19:00'];

    for (const slotHHMM of slots) {
      const slotMin = parseHHMMToMinutes(slotHHMM);
      if (slotMin === null || nowMin === null) continue;
      const diffMin = nowMin - slotMin;
      if (diffMin < 0 || diffMin > 10) continue;

      const slotKey = `${nowObj.localDate}:proactive:${slotHHMM}`;
      if (setting.lastDispatchedSlots?.get(slotKey)) continue;

      const emitRes = await deliverProactiveNudge({
        userId: uid,
        explicitNow: new Date(nowObj.epochMs),
        transports: transports && typeof transports === 'object' ? transports : {},
        disabledFeatures,
        triggerReason: `Scheduled reminder slot (${slotHHMM})`,
      });

      if (emitRes.delivered) {
        summary.scheduledDelivered += 1;
      } else {
        summary.skippedCount += 1;
      }
      if (setting.lastDispatchedSlots?.set) {
        setting.lastDispatchedSlots.set(slotKey, new Date(nowObj.epochMs).toISOString());
        setting.markModified('lastDispatchedSlots');
        await setting.save();
      }
      summary.results.push({ userId: String(uid), slotKey, ...emitRes });
    }
  }

  return summary;
}

async function syncChatMessageNudgeCardStatus(userId, nudgeId, status) {
  if (!nudgeId) return;
  const msgs = await CsMentorMessage.find({
    userId,
    $or: [{ nudgeId }, { 'cards.nudgeId': String(nudgeId) }],
  }).limit(3);

  for (const msg of msgs) {
    let changed = false;
    const nextCards = (msg.cards || []).map((card) => {
      if (card?.type === 'nudge' && String(card.nudgeId || '') === String(nudgeId)) {
        changed = true;
        return { ...card, status };
      }
      return card;
    });
    if (changed) {
      msg.cards = nextCards;
      msg.markModified('cards');
      await msg.save();
    }
  }
}

export async function handleNudgeUserAction({
  userId,
  nudgeId,
  action = 'dismiss',
  snoozeHours = null,
  muteHours = null,
}) {
  const nowDt = new Date();
  let nextStatus = 'dismissed';
  let update = { status: 'dismissed', readAt: nowDt };
  let mutedUntil = null;

  if (action === 'act') {
    nextStatus = 'acted';
    update = { status: 'acted', readAt: nowDt };
  } else if (action === 'snooze') {
    const hrs = Math.max(1, Math.min(24, Number(snoozeHours) || 1));
    nextStatus = 'snoozed';
    update = {
      status: 'snoozed',
      snoozedUntil: new Date(nowDt.getTime() + hrs * 3600000),
      readAt: nowDt,
    };
  } else if (action === 'mute') {
    const hrs = Math.max(1, Math.min(168, Number(muteHours) || 24));
    mutedUntil = new Date(nowDt.getTime() + hrs * 3600000);
    const setting = await getOrCreateNotificationSetting(userId);
    setting.schedule.mutedUntil = mutedUntil;
    await setting.save();
    nextStatus = 'dismissed';
    update = { status: 'dismissed', readAt: nowDt };
  } else if (action === 'read') {
    update = { readAt: nowDt };
  }

  const nudgeDoc = await CsNudge.findOneAndUpdate(
    { _id: nudgeId, userId },
    { $set: update },
    { new: true }
  );

  if (nudgeDoc && action !== 'read') {
    await syncChatMessageNudgeCardStatus(userId, nudgeDoc._id, nextStatus);
  }

  const unreadNudgeCount = await CsNudge.countDocuments({
    userId,
    status: 'delivered',
    readAt: null,
  });

  return {
    nudge: nudgeDoc ? nudgeDoc.toObject() : null,
    mutedUntil: mutedUntil ? mutedUntil.toISOString() : null,
    unreadNudgeCount,
  };
}

export async function markAllNudgesRead(userId) {
  const nowDt = new Date();
  const [res] = await Promise.all([
    CsNudge.updateMany(
      { userId, status: 'delivered', readAt: null },
      { $set: { readAt: nowDt } }
    ),
    CsNotificationLog.updateMany(
      { userId, readAt: null },
      { $set: { readAt: nowDt } }
    ),
  ]);
  return {
    updatedCount: res.modifiedCount || 0,
    unreadNudgeCount: 0,
  };
}

export function startProactiveNudgeScheduler() {
  if (proactiveSchedulerTimer) return proactiveSchedulerTimer;
  proactiveSchedulerTimer = setInterval(() => {
    runProactiveNudgeSweep().catch((err) => {
      console.error('[csProactiveNudges] Sweep error:', err?.message || err);
    });
  }, SCHEDULER_INTERVAL_MS);
  if (typeof proactiveSchedulerTimer.unref === 'function') {
    proactiveSchedulerTimer.unref();
  }
  return proactiveSchedulerTimer;
}

export function stopProactiveNudgeScheduler() {
  if (proactiveSchedulerTimer) {
    clearInterval(proactiveSchedulerTimer);
    proactiveSchedulerTimer = null;
  }
}
