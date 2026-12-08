import { z } from 'zod';
import { CalendarEvent } from '../models/CalendarEvent.js';
import { CalendarReminder } from '../models/CalendarReminder.js';
import { CalendarSubscription } from '../models/CalendarSubscription.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { recordSyncTombstone } from '../models/SyncTombstone.js';
import { User } from '../models/User.js';
import { formatLocalDateKey, formatLocalTimeHHMM, getAuthoritativeNow, sanitizeTimezone } from './csClock.service.js';
import {
  addDaysToDateKey,
  getSubscribedObservancesInRange,
  isNoveltyObservance,
} from './calendarObservances.service.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';
import { startRingAlert } from './telegramRing.service.js';
import { callGroqJson } from './groqService.js';

export const CALENDAR_TEMPLATES = Object.freeze({
  document_expiry: {
    key: 'document_expiry',
    label: 'Document Expiry (Passport / Visa / ID)',
    category: 'document_expiry',
    recurrence: { freq: 'none', interval: 1 },
    reminders: [
      { unit: 'months', value: 6, channel: 'both', ringMode: false },
      { unit: 'months', value: 3, channel: 'both', ringMode: false },
      { unit: 'months', value: 1, channel: 'both', ringMode: false },
      { unit: 'weeks', value: 1, channel: 'both', ringMode: false },
      { unit: 'days', value: 1, channel: 'both', ringMode: true },
    ],
  },
  birthday: {
    key: 'birthday',
    label: 'Friend / Family Birthday',
    category: 'birthday',
    recurrence: { freq: 'yearly', interval: 1 },
    reminders: [
      { unit: 'weeks', value: 1, channel: 'both', ringMode: false },
      { unit: 'days', value: 1, channel: 'both', ringMode: false },
    ],
  },
  catholic: {
    key: 'catholic',
    label: 'Catholic Feast / Parish Event',
    category: 'catholic',
    recurrence: { freq: 'yearly', interval: 1 },
    reminders: [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
  },
  custom: {
    key: 'custom',
    label: 'Custom Event / Milestone',
    category: 'custom',
    recurrence: { freq: 'none', interval: 1 },
    reminders: [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
  },
});

const MONTH_INDEX_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const nlEventSchema = z.object({
  title: z.string().min(2).max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  category: z.enum([
    'custom',
    'document_expiry',
    'birthday',
    'catholic',
    'muslim',
    'milestone',
    'appointment',
  ]).optional(),
});

let calendarSchedulerTimer = null;

export function localDateTimeToUtcDate(dateKey, timeHHMM = '09:00', timezone = 'Africa/Lagos') {
  const tz = sanitizeTimezone(timezone);
  const [y, m, d] = String(dateKey || '2026-01-01').split('-').map(Number);
  const [hh, mm] = String(timeHHMM || '09:00').split(':').map(Number);
  const targetUtc = Date.UTC(
    y,
    (m || 1) - 1,
    d || 1,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0
  );

  let guess = targetUtc;
  for (let i = 0; i < 2; i += 1) {
    const dt = new Date(guess);
    const localDate = formatLocalDateKey(dt, tz);
    const localTime = formatLocalTimeHHMM(dt, tz);
    const [ly, lm, ld] = localDate.split('-').map(Number);
    const [lhh, lmm] = localTime.split(':').map(Number);
    const displayedAsUtc = Date.UTC(ly, lm - 1, ld, lhh, lmm, 0);
    guess += targetUtc - displayedAsUtc;
  }
  return new Date(guess);
}

export function subtractMonthsClamped(dateKey, monthsToSubtract = 1) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) - Number(monthsToSubtract || 0);
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthZero = ((totalMonths % 12) + 12) % 12;
  const targetMonth = targetMonthZero + 1;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const clampedDay = Math.min(d, daysInTargetMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function formatLeadLabel(unit = 'days', value = 1) {
  const n = Math.max(0, Number(value) || 0);
  if (n === 0) return 'At event time';
  const singularMap = {
    minutes: 'minute',
    hours: 'hour',
    days: 'day',
    weeks: 'week',
    months: 'month',
  };
  const base = singularMap[unit] || 'day';
  return `${n} ${base}${n === 1 ? '' : 's'} before`;
}

export function computeReminderTriggerDate({
  eventDate,
  eventTime = '09:00',
  timezone = 'Africa/Lagos',
  unit = 'days',
  value = 1,
}) {
  const n = Math.max(0, Number(value) || 0);
  const cleanTime = /^\d{1,2}:\d{2}$/.test(String(eventTime || '')) ? eventTime.padStart(5, '0') : '09:00';

  if (unit === 'months') {
    const targetDate = subtractMonthsClamped(eventDate, n);
    return localDateTimeToUtcDate(targetDate, cleanTime, timezone);
  }
  if (unit === 'weeks') {
    const targetDate = addDaysToDateKey(eventDate, -(n * 7));
    return localDateTimeToUtcDate(targetDate, cleanTime, timezone);
  }
  if (unit === 'days') {
    const targetDate = addDaysToDateKey(eventDate, -n);
    return localDateTimeToUtcDate(targetDate, cleanTime, timezone);
  }

  const eventUtc = localDateTimeToUtcDate(eventDate, cleanTime, timezone);
  if (unit === 'hours') {
    return new Date(eventUtc.getTime() - n * 3600000);
  }
  if (unit === 'minutes') {
    return new Date(eventUtc.getTime() - n * 60000);
  }
  return eventUtc;
}

export function expandEventOccurrencesInRange(eventDoc, fromKey, toKey) {
  const baseDate = String(eventDoc.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return [];

  const freq = eventDoc.recurrence?.freq || 'none';
  const interval = Math.max(1, Number(eventDoc.recurrence?.interval || 1));
  const endDate = eventDoc.recurrence?.endDate || null;
  const effectiveTo = endDate && endDate < toKey ? endDate : toKey;

  if (baseDate > effectiveTo) return [];

  const occDates = [];
  if (freq === 'none') {
    if (baseDate >= fromKey && baseDate <= effectiveTo) {
      occDates.push(baseDate);
    }
  } else if (freq === 'yearly') {
    const [by, bm, bd] = baseDate.split('-').map(Number);
    const startYear = Math.max(by, Number(fromKey.slice(0, 4)));
    const endYear = Number(effectiveTo.slice(0, 4));
    for (let y = by; y <= endYear; y += interval) {
      if (y < startYear) continue;
      const daysInM = new Date(Date.UTC(y, bm, 0)).getUTCDate();
      const clampedD = Math.min(bd, daysInM);
      const dk = `${y}-${String(bm).padStart(2, '0')}-${String(clampedD).padStart(2, '0')}`;
      if (dk >= baseDate && dk >= fromKey && dk <= effectiveTo) {
        occDates.push(dk);
      }
    }
  } else if (freq === 'monthly') {
    const [by, bm, bd] = baseDate.split('-').map(Number);
    let step = 0;
    while (step < 120) {
      const total = by * 12 + (bm - 1) + step * interval;
      const y = Math.floor(total / 12);
      const m = (total % 12) + 1;
      const daysInM = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const dk = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(bd, daysInM)).padStart(2, '0')}`;
      if (dk > effectiveTo) break;
      if (dk >= fromKey && dk >= baseDate) occDates.push(dk);
      step += 1;
    }
  } else if (freq === 'weekly') {
    let cur = baseDate;
    let guard = 0;
    while (cur <= effectiveTo && guard < 200) {
      if (cur >= fromKey) occDates.push(cur);
      cur = addDaysToDateKey(cur, 7 * interval);
      guard += 1;
    }
  }

  return occDates.map((occurrenceDate) => ({
    ...(eventDoc.toObject ? eventDoc.toObject() : eventDoc),
    id: String(eventDoc._id || eventDoc.id),
    occurrenceDate,
    isRecurringInstance: freq !== 'none',
  }));
}

export async function getOrCreateCalendarSubscription(userId) {
  let sub = await CalendarSubscription.findOne({ userId });
  if (!sub) {
    sub = await CalendarSubscription.create({
      userId,
      cbcnHolyDays: true,
      catholicMajorFeasts: true,
      muslimFestivals: true,
      nigerianPublicHolidays: false,
      showInCalendarGrid: true,
      notifyOnSubscribed: true,
      defaultLeadDays: 1,
      mutedObservanceKeys: [],
    });
  }
  return sub;
}

export async function syncRemindersForEvent(eventDoc, { now = new Date() } = {}) {
  const eventId = eventDoc._id;
  if (!eventId) return 0;

  if (eventDoc.completed) {
    await CalendarReminder.deleteMany({ userId: eventDoc.userId, eventId, status: 'pending' });
    return 0;
  }

  const tz = sanitizeTimezone(eventDoc.timezone || 'Africa/Lagos');
  const todayKey = formatLocalDateKey(now, tz);
  const fromKey = addDaysToDateKey(todayKey, -2);
  const toKey = addDaysToDateKey(todayKey, 370);
  const occurrences = expandEventOccurrencesInRange(eventDoc, fromKey, toKey).slice(0, 12);

  const rules =
    Array.isArray(eventDoc.reminders) && eventDoc.reminders.length > 0
      ? eventDoc.reminders
      : [{ unit: 'days', value: 1, channel: 'both', ringMode: false }];

  const minWindowMs = now.getTime() - 48 * 3600000;
  const keepKeys = [];

  for (const occ of occurrences) {
    for (let idx = 0; idx < rules.length; idx += 1) {
      const r = rules[idx];
      const occurrenceKey = `ev:${String(eventId)}:${occ.occurrenceDate}:${idx}:${r.unit}:${r.value}`;
      const scheduledFor = computeReminderTriggerDate({
        eventDate: occ.occurrenceDate,
        eventTime: eventDoc.time || '09:00',
        timezone: tz,
        unit: r.unit,
        value: r.value,
      });

      if (scheduledFor.getTime() < minWindowMs) continue;
      keepKeys.push(occurrenceKey);

      const existing = await CalendarReminder.findOne({
        userId: eventDoc.userId,
        occurrenceKey,
      }).lean();

      if (existing && (existing.status === 'sent' || existing.status === 'dismissed')) {
        continue;
      }

      await CalendarReminder.findOneAndUpdate(
        { userId: eventDoc.userId, occurrenceKey },
        {
          $set: {
            eventId,
            title: eventDoc.title,
            category: eventDoc.category || 'custom',
            eventDate: occ.occurrenceDate,
            eventTime: eventDoc.time || '09:00',
            leadLabel: formatLeadLabel(r.unit, r.value),
            scheduledFor,
            channel: r.channel || 'both',
            ringMode: Boolean(r.ringMode),
            status: 'pending',
            errorMessage: '',
          },
        },
        { upsert: true, new: true }
      );
    }
  }

  await CalendarReminder.deleteMany({
    userId: eventDoc.userId,
    eventId,
    status: 'pending',
    occurrenceKey: { $nin: keepKeys },
  });

  return keepKeys.length;
}

export async function syncObservanceRemindersForUser(
  userId,
  { timezone = 'Africa/Lagos', now = new Date(), horizonDays = 45 } = {}
) {
  const sub = await getOrCreateCalendarSubscription(userId);
  if (!sub.notifyOnSubscribed) {
    await CalendarReminder.deleteMany({
      userId,
      eventId: null,
      status: 'pending',
      occurrenceKey: { $regex: /^obs:/ },
    });
    return 0;
  }

  const tz = sanitizeTimezone(timezone);
  const todayKey = formatLocalDateKey(now, tz);
  const toKey = addDaysToDateKey(todayKey, horizonDays);
  const obsList = getSubscribedObservancesInRange({
    fromKey: todayKey,
    toKey,
    subscription: sub.toObject ? sub.toObject() : sub,
  });

  const leadDays = Math.max(0, Math.min(30, Number(sub.defaultLeadDays ?? 1)));
  const minWindowMs = now.getTime() - 48 * 3600000;
  const keepKeys = [];

  for (const obs of obsList) {
    if (isNoveltyObservance(obs.title)) continue;
    const occurrenceKey = `obs:${obs.observanceKey}:${obs.date}:${leadDays}d`;
    const scheduledFor = computeReminderTriggerDate({
      eventDate: obs.date,
      eventTime: '08:00',
      timezone: tz,
      unit: 'days',
      value: leadDays,
    });
    if (scheduledFor.getTime() < minWindowMs) continue;
    keepKeys.push(occurrenceKey);

    const existing = await CalendarReminder.findOne({ userId, occurrenceKey }).lean();
    if (existing && (existing.status === 'sent' || existing.status === 'dismissed')) continue;

    await CalendarReminder.findOneAndUpdate(
      { userId, occurrenceKey },
      {
        $set: {
          eventId: null,
          title: obs.title,
          category: obs.category,
          eventDate: obs.date,
          eventTime: '08:00',
          leadLabel: formatLeadLabel('days', leadDays),
          scheduledFor,
          channel: 'both',
          ringMode: Boolean(obs.isObligation),
          status: 'pending',
          errorMessage: '',
        },
      },
      { upsert: true, new: true }
    );
  }

  await CalendarReminder.deleteMany({
    userId,
    eventId: null,
    status: 'pending',
    occurrenceKey: { $regex: /^obs:/, $nin: keepKeys },
  });

  return keepKeys.length;
}

export async function processDueCalendarReminders({
  userId = null,
  now = new Date(),
  fetchImpl = fetch,
  tokenOverride = null,
  skipRatePace = false,
} = {}) {
  const staleCutoff = new Date(now.getTime() - 48 * 3600000);
  const scopeFilter = userId ? { userId } : {};
  await CalendarReminder.updateMany(
    { ...scopeFilter, status: 'pending', scheduledFor: { $lt: staleCutoff } },
    { $set: { status: 'skipped', errorMessage: 'Skipped stale reminder older than 48h' } }
  );

  const dueList = await CalendarReminder.find({
    ...scopeFilter,
    status: 'pending',
    scheduledFor: { $lte: now, $gte: staleCutoff },
  })
    .sort({ scheduledFor: 1 })
    .limit(50);

  let sentCount = 0;
  let skippedCount = 0;

  for (const rem of dueList) {
    if (isNoveltyObservance(rem.title)) {
      rem.status = 'skipped';
      rem.errorMessage = 'Excluded novelty observance';
      await rem.save();
      skippedCount += 1;
      continue;
    }

    if (rem.channel === 'in_app') {
      rem.status = 'sent';
      rem.sentAt = now;
      await rem.save();
      sentCount += 1;
      continue;
    }

    const bodyText =
      `Event: ${rem.title}\n` +
      `Timing: ${rem.leadLabel}\n` +
      `Scheduled Date: ${rem.eventDate}${rem.eventTime ? ` at ${rem.eventTime}` : ''}`;

    let tgRes = null;
    if (rem.ringMode) {
      tgRes = await startRingAlert({
        userId: rem.userId,
        source: 'calendar',
        title: `${rem.title} (${rem.leadLabel})`,
        body: bodyText,
        deepLinkPath: '/calendar',
        now,
        fetchImpl,
        tokenOverride,
        skipRatePace,
      });
    } else {
      tgRes = await sendModuleTelegramNotification({
        userId: rem.userId,
        source: 'calendar',
        title: `${rem.title} (${rem.leadLabel})`,
        text: bodyText,
        deepLinkPath: '/calendar',
        idempotencyKey: `calrem:${rem.occurrenceKey}`,
        now,
        fetchImpl,
        tokenOverride,
        skipRatePace,
      });
    }

    if (tgRes?.ok || tgRes?.deduplicated) {
      rem.status = 'sent';
      rem.sentAt = now;
      rem.errorMessage = '';
      sentCount += 1;
    } else if (rem.channel === 'both') {
      rem.status = 'sent';
      rem.sentAt = now;
      rem.errorMessage = tgRes?.reason || tgRes?.message || 'In-app delivered (Telegram skipped/unlinked)';
      sentCount += 1;
    } else if (tgRes?.skipped) {
      rem.status = 'skipped';
      rem.errorMessage = tgRes?.reason || tgRes?.code || 'Telegram skipped';
      skippedCount += 1;
    } else {
      rem.status = 'failed';
      rem.errorMessage = tgRes?.message || 'Telegram delivery failed';
    }
    await rem.save();
  }

  return { checked: dueList.length, sentCount, skippedCount };
}

export async function runCalendarObservanceRefreshAllUsers({ now = new Date() } = {}) {
  const settings = await CsNotificationSetting.find({ 'channels.telegram.enabled': true })
    .select('userId timezone')
    .lean();
  for (const st of settings) {
    await syncObservanceRemindersForUser(st.userId, { timezone: st.timezone || 'Africa/Lagos', now });
  }
}

export function startCalendarReminderScheduler() {
  if (calendarSchedulerTimer) return;
  const tick = async () => {
    try {
      await runCalendarObservanceRefreshAllUsers();
      await processDueCalendarReminders();
    } catch (err) {
      console.error('[calendarScheduler] Sweep failed:', err?.message || err);
    }
  };

  setTimeout(tick, 3000).unref?.();
  calendarSchedulerTimer = setInterval(tick, 60000);
  calendarSchedulerTimer.unref?.();
}

export function stopCalendarReminderScheduler() {
  if (calendarSchedulerTimer) {
    clearInterval(calendarSchedulerTimer);
    calendarSchedulerTimer = null;
  }
}

export async function getCalendarBundleForRange({ userId, fromKey, toKey, timezone = 'Africa/Lagos' }) {
  const tz = sanitizeTimezone(timezone);
  const todayKey = formatLocalDateKey(new Date(), tz);
  const effFrom = fromKey || addDaysToDateKey(todayKey, -30);
  const effTo = toKey || addDaysToDateKey(todayKey, 180);

  const [events, sub, recentReminders] = await Promise.all([
    CalendarEvent.find({ userId }).sort({ date: 1, time: 1 }),
    getOrCreateCalendarSubscription(userId),
    CalendarReminder.find({ userId, status: { $in: ['pending', 'sent'] } })
      .sort({ scheduledFor: 1 })
      .limit(100)
      .lean(),
  ]);

  const occurrences = [];
  for (const ev of events) {
    occurrences.push(...expandEventOccurrencesInRange(ev, effFrom, effTo));
  }

  const observances = getSubscribedObservancesInRange({
    fromKey: effFrom,
    toKey: effTo,
    subscription: sub.toObject ? sub.toObject() : sub,
  });

  const dueInAppReminders = recentReminders.filter(
    (r) =>
      r.status === 'sent' &&
      !r.readAt &&
      (r.channel === 'in_app' || r.channel === 'both')
  );

  return {
    events: events.map((e) => e.toJSON()),
    occurrences,
    observances,
    subscription: sub.toJSON(),
    reminders: recentReminders,
    dueInAppReminders,
    templates: Object.values(CALENDAR_TEMPLATES),
  };
}

export async function createCalendarEventForUser(userId, payload, user = null) {
  const tz = sanitizeTimezone(payload.timezone || user?.timezone || 'Africa/Lagos');
  const template = payload.templateKey ? CALENDAR_TEMPLATES[payload.templateKey] : null;
  const reminders =
    Array.isArray(payload.reminders) && payload.reminders.length > 0
      ? payload.reminders
      : template?.reminders || [{ unit: 'days', value: 1, channel: 'both', ringMode: false }];

  const ev = await CalendarEvent.create({
    userId,
    title: String(payload.title || '').trim(),
    description: String(payload.description || '').trim(),
    category: payload.category || template?.category || 'custom',
    date: payload.date,
    time: payload.time || '09:00',
    allDay: payload.allDay !== undefined ? Boolean(payload.allDay) : true,
    timezone: tz,
    recurrence: payload.recurrence || template?.recurrence || { freq: 'none', interval: 1 },
    reminders,
    source: payload.source || 'user',
    templateKey: payload.templateKey || '',
  });

  await syncRemindersForEvent(ev);
  return ev;
}

export async function updateCalendarEventForUser(userId, eventId, patch = {}) {
  const ev = await CalendarEvent.findOne({ _id: eventId, userId });
  if (!ev) return null;

  for (const key of ['title', 'description', 'category', 'date', 'time', 'allDay', 'timezone']) {
    if (patch[key] !== undefined) ev[key] = patch[key];
  }
  if (patch.recurrence) {
    ev.recurrence = { ...(ev.recurrence?.toObject?.() || ev.recurrence || {}), ...patch.recurrence };
  }
  if (Array.isArray(patch.reminders) && patch.reminders.length > 0) {
    ev.reminders = patch.reminders;
  }
  if (typeof patch.completed === 'boolean') {
    ev.completed = patch.completed;
    ev.completedAt = patch.completed ? new Date() : null;
  }

  await ev.save();
  await syncRemindersForEvent(ev);
  return ev;
}

export async function deleteCalendarEventForUser(userId, eventId) {
  const deleted = await CalendarEvent.findOneAndDelete({ _id: eventId, userId });
  if (!deleted) return false;
  await Promise.all([
    CalendarReminder.deleteMany({ userId, eventId }),
    recordSyncTombstone(userId, 'calendarEvent', deleted._id),
  ]);
  return true;
}

export async function parseNaturalLanguageEvent(
  rawText = '',
  { timezone = 'Africa/Lagos', now = new Date(), llmImpl = null } = {}
) {
  const text = String(rawText || '').trim();
  const tz = sanitizeTimezone(timezone);
  const nowObj = getAuthoritativeNow(tz, now);
  const todayKey = nowObj.localDate;
  const curYear = Number(todayKey.slice(0, 4));

  // Category detection
  let category = 'custom';
  if (/\b(passport|visa|license|licence|id card|nin|bvn|renew|expiry|expires|expiration)\b/i.test(text)) {
    category = 'document_expiry';
  } else if (/\b(birthday|bday)\b/i.test(text)) {
    category = 'birthday';
  } else if (/\b(mass|confession|feast|novena|parish|catholic|holy day)\b/i.test(text)) {
    category = 'catholic';
  } else if (/\b(eid|ramadan|jumuah|muslim)\b/i.test(text)) {
    category = 'muslim';
  }

  // Deterministic time detection
  let time = '09:00';
  const timeMatch = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) || text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (timeMatch) {
    let h = Number(timeMatch[1]);
    const m = Number(timeMatch[2] || 0);
    const mer = timeMatch[3]?.toLowerCase();
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }

  // Deterministic date extraction
  let dateKey = null;
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const inDaysMatch = text.match(/\bin\s+(\d+)\s+(day|days|week|weeks)\b/i);
  const namedMonthMatch = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i
  );

  if (isoMatch) {
    dateKey = isoMatch[1];
  } else if (/\btomorrow\b/i.test(text)) {
    dateKey = addDaysToDateKey(todayKey, 1);
  } else if (/\btoday\b/i.test(text)) {
    dateKey = todayKey;
  } else if (inDaysMatch) {
    const qty = Number(inDaysMatch[1]) * (/week/i.test(inDaysMatch[2]) ? 7 : 1);
    dateKey = addDaysToDateKey(todayKey, qty);
  } else if (namedMonthMatch) {
    const m = MONTH_INDEX_MAP[namedMonthMatch[1].toLowerCase()];
    const d = Math.min(31, Math.max(1, Number(namedMonthMatch[2])));
    let y = namedMonthMatch[3] ? Number(namedMonthMatch[3]) : curYear;
    const candidate = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!namedMonthMatch[3] && candidate < todayKey) {
      y += 1;
    }
    dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // Optional Groq LLM fallback ONLY when deterministic parser could not extract a date
  if (!dateKey) {
    try {
      const sysPrompt =
        `Extract a single calendar event from the user message.\n` +
        `Today in user timezone (${tz}) is ${todayKey}.\n` +
        `Return ONLY strict JSON: {"title":"...","date":"YYYY-MM-DD","time":"HH:MM","category":"custom|document_expiry|birthday|catholic|muslim|milestone|appointment"}`;
      const raw = llmImpl
        ? await llmImpl({ systemPrompt: sysPrompt, userPrompt: text })
        : await callGroqJson({
            feature: 'general_json',
            systemPrompt: sysPrompt,
            userPrompt: text,
            temperature: 0.1,
            maxTokens: 200,
            timeoutMs: 5000,
            skipCache: true,
          });
      const parsed = nlEventSchema.safeParse(raw);
      if (parsed.success) {
        return {
          title: parsed.data.title.trim(),
          date: parsed.data.date,
          time: parsed.data.time || time,
          category: parsed.data.category || category,
          recurrence:
            (parsed.data.category || category) === 'birthday'
              ? { freq: 'yearly', interval: 1 }
              : { freq: 'none', interval: 1 },
          reminders:
            (parsed.data.category || category) === 'document_expiry'
              ? CALENDAR_TEMPLATES.document_expiry.reminders
              : [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
        };
      }
    } catch {
      // Deterministic fallback below
    }
  }

  const resolvedDate = dateKey || addDaysToDateKey(todayKey, 1);
  let title = text
    .replace(/^\/?(cal|events)\s+(add|remind|create)\s*/i, '')
    .replace(/\b(remind me to|remind me|add event|schedule|create event)\b/gi, '')
    .replace(/\b(20\d{2}-\d{2}-\d{2}|tomorrow|today)\b/gi, '')
    .replace(/\bon\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s*20\d{2})?\b/gi, '')
    .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!title || title.length < 2) {
    title = category === 'document_expiry' ? 'Document Expiry Renewal' : 'Scheduled Calendar Reminder';
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  return {
    title: title.slice(0, 120),
    date: resolvedDate,
    time,
    category,
    recurrence: category === 'birthday' ? { freq: 'yearly', interval: 1 } : { freq: 'none', interval: 1 },
    reminders:
      category === 'document_expiry'
        ? CALENDAR_TEMPLATES.document_expiry.reminders
        : category === 'birthday'
        ? CALENDAR_TEMPLATES.birthday.reminders
        : [{ unit: 'days', value: 1, channel: 'both', ringMode: false }],
  };
}
