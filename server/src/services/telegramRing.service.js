import { TelegramRingAlert } from '../models/TelegramRingAlert.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { sendModuleTelegramNotification } from './telegramComposer.service.js';

export const RING_HONESTY_DISCLOSURE = Object.freeze({
  summary:
    'Telegram bots cannot directly trigger or create native Android/iOS OS Alarm Clock entries. Room Zero Ring Mode simulates an escalating alarm by re-sending non-silent Telegram alerts on your chosen interval until you tap Done, Snooze, or Stop Ring.',
  steps: Object.freeze([
    'Android: Open Telegram chat with your Room Zero bot -> Tap bot header -> Notifications -> Customize -> Set Sound to a loud alarm ringtone and enable Override Do Not Disturb (if desired).',
    'iOS: Open Telegram -> Notifications & Sounds -> Set Message Notifications sound to a loud alert tone and ensure Room Zero bot chat is Unmuted.',
    'Optional Phone Alarm Bridge: Apps like Android MacroDroid or Tasker can watch notifications from your Room Zero bot containing "[RING" and play a continuous device alarm until dismissed.',
  ]),
});

const RING_SCHEDULER_INTERVAL_MS = 30 * 1000;
let ringSchedulerTimer = null;

function buildRingReplyMarkup(alertId) {
  const id = String(alertId);
  return {
    inline_keyboard: [
      [
        { text: '✅ Done', callback_data: `ring:done:${id}` },
        { text: '💤 Snooze 10m', callback_data: `ring:snooze:${id}:10` },
      ],
      [{ text: '🔕 Stop Ring', callback_data: `ring:stop:${id}` }],
    ],
  };
}

export async function startRingAlert({
  userId,
  source = 'cs_track',
  title = 'Urgent Reminder',
  body = 'Time for your scheduled Room Zero action.',
  deepLinkPath = '/',
  intervalMinutes = null,
  maxRings = null,
  referenceKey = '',
  fetchImpl = fetch,
  skipRatePace = false,
  bypassQuietHours = true,
  tokenOverride = null,
  now = new Date(),
} = {}) {
  const setting = await CsNotificationSetting.findOne({ userId }).lean();
  const tg = setting?.channels?.telegram || {};
  const chatId = String(tg.chatId || '').trim();
  const ringCfg = tg.ringMode || {};

  const resolvedInterval = Math.max(
    1,
    Math.min(30, Number(intervalMinutes ?? ringCfg.intervalMinutes ?? 2))
  );
  const resolvedMaxRings = Math.max(
    1,
    Math.min(10, Number(maxRings ?? ringCfg.maxRings ?? 5))
  );

  if (!tg.enabled || !chatId) {
    return {
      ok: false,
      code: 'telegram_unconfigured',
      message: 'Telegram is not enabled or linked with a valid Chat ID.',
      alert: null,
    };
  }

  const nowDate = new Date(now);
  const alert = await TelegramRingAlert.create({
    userId,
    source,
    title: String(title || 'Urgent Reminder').slice(0, 160),
    body: String(body || 'Room Zero Ring alert triggered.').slice(0, 2000),
    chatId,
    deepLinkPath,
    referenceKey,
    intervalMinutes: resolvedInterval,
    maxRings: resolvedMaxRings,
    ringsSent: 0,
    status: 'active',
    nextRingAt: nowDate,
  });

  const ringTitle = `🔔 RING 1/${resolvedMaxRings}: ${alert.title}`;
  const ringText =
    `${alert.body}\n\n` +
    `Tap Done or Stop Ring below to silence further escalations (every ${resolvedInterval} min, up to ${resolvedMaxRings}x).`;

  const sendRes = await sendModuleTelegramNotification({
    userId,
    source,
    title: ringTitle,
    text: ringText,
    deepLinkPath,
    replyMarkup: buildRingReplyMarkup(alert._id),
    disableNotification: false,
    bypassQuietHours,
    bypassCap: true,
    bypassSourceToggle: false,
    fetchImpl,
    skipRatePace,
    tokenOverride,
    now: nowDate,
  });

  alert.ringsSent = sendRes.ok ? 1 : 0;
  alert.lastMessageId = sendRes.messageIds?.[0] || '';
  if (resolvedMaxRings <= 1) {
    alert.status = sendRes.ok ? 'completed' : 'cancelled';
    alert.nextRingAt = null;
  } else {
    alert.nextRingAt = new Date(nowDate.getTime() + resolvedInterval * 60000);
  }
  await alert.save();

  return {
    ok: Boolean(sendRes.ok),
    code: sendRes.code || 'sent',
    message: sendRes.message || '',
    alert: alert.toObject(),
    sendResult: sendRes,
  };
}

export async function processDueRingAlerts({
  now = new Date(),
  fetchImpl = fetch,
  skipRatePace = false,
  tokenOverride = null,
} = {}) {
  const nowDate = new Date(now);
  const dueAlerts = await TelegramRingAlert.find({
    status: { $in: ['active', 'snoozed'] },
    nextRingAt: { $ne: null, $lte: nowDate },
  })
    .sort({ nextRingAt: 1 })
    .limit(20);

  const processed = [];
  for (const alert of dueAlerts) {
    if (alert.ringsSent >= alert.maxRings) {
      alert.status = 'completed';
      alert.nextRingAt = null;
      await alert.save();
      processed.push({ alertId: String(alert._id), status: 'completed', ringsSent: alert.ringsSent });
      continue;
    }

    const nextCount = alert.ringsSent + 1;
    const sendRes = await sendModuleTelegramNotification({
      userId: alert.userId,
      source: alert.source,
      title: `🔔 RING ${nextCount}/${alert.maxRings}: ${alert.title}`,
      text: `${alert.body}\n\n(Repeat alert ${nextCount} of ${alert.maxRings}. Tap Done or Stop Ring to silence.)`,
      deepLinkPath: alert.deepLinkPath || '/',
      replyMarkup: buildRingReplyMarkup(alert._id),
      disableNotification: false,
      bypassQuietHours: true,
      bypassCap: true,
      bypassSourceToggle: false,
      fetchImpl,
      skipRatePace,
      tokenOverride,
      now: nowDate,
    });

    if (sendRes.ok) {
      alert.ringsSent = nextCount;
      alert.lastMessageId = sendRes.messageIds?.[0] || alert.lastMessageId;
      alert.status = nextCount >= alert.maxRings ? 'completed' : 'active';
      alert.nextRingAt =
        nextCount >= alert.maxRings
          ? null
          : new Date(nowDate.getTime() + alert.intervalMinutes * 60000);
    } else if (sendRes.code === 'source_disabled' || sendRes.code === 'telegram_unconfigured') {
      alert.status = 'cancelled';
      alert.nextRingAt = null;
    } else {
      alert.nextRingAt = new Date(nowDate.getTime() + alert.intervalMinutes * 60000);
    }

    await alert.save();
    processed.push({
      alertId: String(alert._id),
      status: alert.status,
      ringsSent: alert.ringsSent,
      ok: Boolean(sendRes.ok),
    });
  }

  return {
    checked: dueAlerts.length,
    processed,
  };
}

export async function handleRingAction({
  userId,
  alertId,
  action = 'done',
  snoozeMinutes = 10,
  now = new Date(),
} = {}) {
  const alert = await TelegramRingAlert.findOne({ _id: alertId, userId });
  if (!alert) {
    return { ok: false, reason: 'Ring alert not found.', alert: null };
  }

  const nowDate = new Date(now);
  const cleanAction = String(action || '').toLowerCase();

  if (cleanAction === 'done' || cleanAction === 'acknowledge') {
    alert.status = 'acknowledged';
    alert.nextRingAt = null;
    alert.acknowledgedAt = nowDate;
  } else if (cleanAction === 'snooze') {
    const mins = Math.max(1, Math.min(120, Number(snoozeMinutes) || 10));
    alert.status = 'snoozed';
    alert.snoozedUntil = new Date(nowDate.getTime() + mins * 60000);
    alert.nextRingAt = alert.snoozedUntil;
  } else if (cleanAction === 'stop' || cleanAction === 'cancel') {
    alert.status = 'cancelled';
    alert.nextRingAt = null;
    alert.acknowledgedAt = nowDate;
  } else {
    return { ok: false, reason: `Unknown ring action: ${cleanAction}`, alert: null };
  }

  await alert.save();
  return {
    ok: true,
    action: cleanAction,
    alert: alert.toObject(),
  };
}

export async function listActiveRingAlerts(userId) {
  return TelegramRingAlert.find({
    userId,
    status: { $in: ['active', 'snoozed'] },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
}

export function startTelegramRingScheduler() {
  if (ringSchedulerTimer) return ringSchedulerTimer;
  ringSchedulerTimer = setInterval(() => {
    processDueRingAlerts().catch((err) => {
      console.error('[telegramRing] Scheduler tick error:', err?.message || err);
    });
  }, RING_SCHEDULER_INTERVAL_MS);
  if (typeof ringSchedulerTimer.unref === 'function') {
    ringSchedulerTimer.unref();
  }
  return ringSchedulerTimer;
}

export function stopTelegramRingScheduler() {
  if (ringSchedulerTimer) {
    clearInterval(ringSchedulerTimer);
    ringSchedulerTimer = null;
  }
}
