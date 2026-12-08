import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { DayLog } from '../models/DayLog.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { CardioRun } from '../models/CardioRun.js';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { CalendarReminder } from '../models/CalendarReminder.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { SyncTombstone } from '../models/SyncTombstone.js';
import { TreasuryTransaction } from '../modules/treasury/TreasuryTransaction.model.js';
import { TreasuryGoal } from '../modules/treasury/TreasuryGoal.model.js';
import { TreasuryBudget } from '../modules/treasury/TreasuryBudget.model.js';
import { WhyAnchor } from '../modules/motivation/WhyAnchor.model.js';
import {
  decryptTransactionDoc,
  decryptGoalDoc,
  decryptBudgetDoc,
  getUserTodayKey,
} from '../modules/treasury/treasury.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import { addDaysToDateKey } from './calendarObservances.service.js';
import { DEFAULT_CHANNEL_PREFS, PUSH_TYPE_KEYS } from './pushNotification.service.js';

function splitDelta(docs = [], tombstones = [], sinceDate = null, transformFn = (d) => d) {
  const sinceMs = sinceDate ? sinceDate.getTime() : 0;
  const created = [];
  const updated = [];
  const deletedSet = new Set((tombstones || []).map((t) => String(t.entityId)));

  for (const doc of docs) {
    const idStr = String(doc._id || doc.id || '');
    if (doc.deletedAt) {
      if (idStr) deletedSet.add(idStr);
      continue;
    }
    const item = transformFn(doc);
    const createdMs = doc.createdAt ? new Date(doc.createdAt).getTime() : 0;
    if (!sinceDate || createdMs > sinceMs) {
      created.push(item);
    } else {
      updated.push(item);
    }
  }

  return {
    created,
    updated,
    deleted: [...deletedSet],
  };
}

/**
 * Delta sync feed for mobile & web clients (`GET /api/v1/sync/changes?since=<ISO>`).
 */
export async function getUserSyncChanges(userId, { since = null, limit = 200, now = new Date() } = {}) {
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200));
  let sinceDate = null;
  if (since) {
    const parsed = new Date(since);
    if (!Number.isNaN(parsed.getTime())) sinceDate = parsed;
  }

  const user = await User.findById(userId).select('timezone').lean();
  const tz = sanitizeTimezone(user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  const todayKey = await getUserTodayKey(userId, now);

  const queryFilter = sinceDate ? { userId, updatedAt: { $gt: sinceDate } } : { userId };
  const cardioFilter = sinceDate ? { user: userId, updatedAt: { $gt: sinceDate } } : { user: userId };
  const tombstoneFilter = sinceDate ? { userId, deletedAt: { $gt: sinceDate } } : { userId };

  const [
    dayLogs,
    workouts,
    cardioRuns,
    calendarEvents,
    treasuryTx,
    treasuryGoals,
    treasuryBudgets,
    whyAnchors,
    notifSetting,
    tombstones,
  ] = await Promise.all([
    DayLog.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    WorkoutSession.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    CardioRun.find(cardioFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    CalendarEvent.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    TreasuryTransaction.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    TreasuryGoal.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    TreasuryBudget.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    WhyAnchor.find(queryFilter).sort({ updatedAt: 1 }).limit(safeLimit + 1).lean(),
    CsNotificationSetting.findOne({ userId }).lean(),
    SyncTombstone.find(tombstoneFilter).sort({ deletedAt: 1 }).lean(),
  ]);

  const trim = (arr) => arr.slice(0, safeLimit);
  const hasMore = [
    dayLogs,
    workouts,
    cardioRuns,
    calendarEvents,
    treasuryTx,
    treasuryGoals,
    treasuryBudgets,
    whyAnchors,
  ].some((arr) => arr.length > safeLimit);

  const tombByType = (entityType) => tombstones.filter((t) => t.entityType === entityType);

  return {
    serverTime: now.toISOString(),
    timezone: tz,
    localDate: todayKey,
    since: sinceDate ? sinceDate.toISOString() : null,
    hasMore,
    changes: {
      dayLogs: splitDelta(trim(dayLogs), tombByType('dayLog'), sinceDate),
      workouts: splitDelta(trim(workouts), tombByType('workout'), sinceDate),
      cardioRuns: splitDelta(trim(cardioRuns), tombByType('cardioRun'), sinceDate),
      calendarEvents: splitDelta(trim(calendarEvents), tombByType('calendarEvent'), sinceDate),
      treasuryTransactions: splitDelta(
        trim(treasuryTx),
        tombByType('treasuryTransaction'),
        sinceDate,
        decryptTransactionDoc
      ),
      treasuryGoals: splitDelta(
        trim(treasuryGoals),
        tombByType('treasuryGoal'),
        sinceDate,
        (g) => decryptGoalDoc(g, todayKey)
      ),
      treasuryBudgets: splitDelta(
        trim(treasuryBudgets),
        tombByType('treasuryBudget'),
        sinceDate,
        decryptBudgetDoc
      ),
      whyAnchors: splitDelta(trim(whyAnchors), tombByType('whyAnchor'), sinceDate),
    },
    notificationPreferences: notifSetting
      ? {
          updatedAt: notifSetting.updatedAt,
          quietHoursStart: notifSetting.schedule?.quietHoursStart || '22:00',
          quietHoursEnd: notifSetting.schedule?.quietHoursEnd || '06:30',
          mobilePushEnabled: notifSetting.channels?.mobilePush?.enabled !== false,
        }
      : null,
  };
}

/**
 * Computes upcoming N-day reminder schedule in user's local timezone (Africa/Porto-Novo)
 * so Android can mirror time-critical backup local alarms alongside server push + Telegram.
 */
export async function getUserNotificationSchedule(userId, { days = 7, now = new Date() } = {}) {
  const horizonDays = Math.max(1, Math.min(14, Number(days) || 7));
  const [user, setting, reminders] = await Promise.all([
    User.findById(userId).select('timezone').lean(),
    CsNotificationSetting.findOne({ userId }).lean(),
    CalendarReminder.find({
      userId,
      status: { $in: ['pending', 'snoozed'] },
      triggerAt: {
        $gte: now,
        $lte: new Date(now.getTime() + horizonDays * 86400 * 1000),
      },
    })
      .sort({ triggerAt: 1 })
      .limit(100)
      .lean(),
  ]);

  const tz = sanitizeTimezone(setting?.timezone || user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, now);
  const quietStart = setting?.schedule?.quietHoursStart || '22:00';
  const quietEnd = setting?.schedule?.quietHoursEnd || '06:30';
  const wakeHHMM = setting?.routine?.wakeTimeHHMM || '06:30';
  const bedtimeHHMM = setting?.routine?.bedtimeHHMM || '22:30';
  const trainingMorning = setting?.channels?.telegram?.bodyForgeSchedule?.morningTime || '07:30';
  const trainingEvening = setting?.channels?.telegram?.bodyForgeSchedule?.eveningCheckTime || '19:30';

  const stored = setting?.channels?.mobilePush?.perTypeChannel || {};
  const perTypeChannel = {};
  for (const k of PUSH_TYPE_KEYS) {
    perTypeChannel[k] = stored[k] || DEFAULT_CHANNEL_PREFS[k];
  }

  const dailySlots = [];
  for (let offset = 0; offset < horizonDays; offset += 1) {
    const dateKey = addDaysToDateKey(nowObj.localDate, offset);
    dailySlots.push(
      {
        id: `training_am_${dateKey}`,
        typeKey: 'training',
        dateKey,
        localTimeHHMM: trainingMorning,
        title: 'Body Forge Morning Check',
        deepLinkPath: '/bodyweight/workout',
        channelId: 'training',
      },
      {
        id: `training_pm_${dateKey}`,
        typeKey: 'training',
        dateKey,
        localTimeHHMM: trainingEvening,
        title: 'Body Forge Session Check',
        deepLinkPath: '/bodyweight/workout',
        channelId: 'training',
      },
      {
        id: `prayer_morning_${dateKey}`,
        typeKey: 'prayer',
        dateKey,
        localTimeHHMM: wakeHHMM,
        title: 'Morning Prayer & Rosary',
        deepLinkPath: '/calendar',
        channelId: 'prayer',
      },
      {
        id: `bedtime_${dateKey}`,
        typeKey: 'training',
        dateKey,
        localTimeHHMM: bedtimeHHMM,
        title: 'Bedtime Shutdown',
        deepLinkPath: '/',
        channelId: 'reminders',
      }
    );
  }

  return {
    timezone: tz,
    generatedAt: now.toISOString(),
    quietHours: { start: quietStart, end: quietEnd },
    perTypeChannel,
    calendarReminders: reminders.map((r) => ({
      id: String(r._id),
      eventId: String(r.eventId || ''),
      triggerAt: r.triggerAt,
      title: r.title || 'Calendar Reminder',
      category: r.category || 'general',
      channelId: 'calendar',
      deepLinkPath: '/calendar',
    })),
    dailySlots,
  };
}
