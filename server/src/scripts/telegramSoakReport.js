import mongoose from 'mongoose';
import { pathToFileURL } from 'url';
import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TelegramDelivery } from '../models/TelegramDelivery.js';
import { TelegramBotState } from '../models/TelegramBotState.js';

function percentile(sortedNums = [], p = 95) {
  if (!sortedNums.length) return null;
  const idx = Math.min(sortedNums.length - 1, Math.max(0, Math.ceil((p / 100) * sortedNums.length) - 1));
  return sortedNums[idx];
}

/**
 * Generates an audit summary over the trailing N hours from TelegramDelivery (notification_log):
 * scheduled vs sent vs failed, send latency (sentAt - scheduledFor), and duplicate counts.
 */
export async function generateTelegramSoakReport({
  userId = null,
  hours = 48,
  now = new Date(),
} = {}) {
  const tsNow = now instanceof Date ? now : new Date(now);
  const cutoff = new Date(tsNow.getTime() - Math.max(1, Number(hours) || 48) * 3600000);

  const query = {
    isDryRun: { $ne: true },
    createdAt: { $gte: cutoff },
  };
  if (userId) query.userId = userId;

  const [rows, botState] = await Promise.all([
    TelegramDelivery.find(query)
      .select('userId idempotencyKey type status scheduledFor sentAt isLateCatchUp createdAt errorCode')
      .sort({ createdAt: 1 })
      .lean(),
    TelegramBotState.findOne({ key: 'primary' }).lean(),
  ]);

  const scheduledRows = rows.filter((r) => String(r.idempotencyKey || '').startsWith('coach:'));
  const manualOrOtherRows = rows.filter((r) => !String(r.idempotencyKey || '').startsWith('coach:'));

  const sent = scheduledRows.filter((r) => r.status === 'sent');
  const failed = scheduledRows.filter((r) => r.status === 'failed');
  const skipped = scheduledRows.filter((r) => r.status === 'skipped');

  const keyCounts = new Map();
  for (const r of scheduledRows) {
    const k = `${String(r.userId)}::${String(r.idempotencyKey)}`;
    keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
  }
  const duplicateKeys = Array.from(keyCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([key, count]) => ({ key, count }));

  const onTimeLatenciesSec = [];
  let catchUpCount = 0;
  for (const r of sent) {
    if (r.isLateCatchUp) catchUpCount += 1;
    if (!r.isLateCatchUp && r.scheduledFor && r.sentAt) {
      const diffSec = Math.round((new Date(r.sentAt).getTime() - new Date(r.scheduledFor).getTime()) / 1000);
      onTimeLatenciesSec.push(diffSec);
    }
  }
  onTimeLatenciesSec.sort((a, b) => a - b);

  const avgLatencySec =
    onTimeLatenciesSec.length > 0
      ? Math.round((onTimeLatenciesSec.reduce((a, b) => a + b, 0) / onTimeLatenciesSec.length) * 10) / 10
      : null;

  return {
    windowHours: hours,
    generatedAt: tsNow.toISOString(),
    cutoffIso: cutoff.toISOString(),
    scheduledTotal: scheduledRows.length,
    sentCount: sent.length,
    failedCount: failed.length,
    skippedCount: skipped.length,
    catchUpCount,
    interactiveAndTestCount: manualOrOtherRows.length,
    duplicateCount: duplicateKeys.length,
    duplicateKeys,
    latencySec: {
      sampleCount: onTimeLatenciesSec.length,
      min: onTimeLatenciesSec[0] ?? null,
      avg: avgLatencySec,
      p95: percentile(onTimeLatenciesSec, 95),
      max: onTimeLatenciesSec[onTimeLatenciesSec.length - 1] ?? null,
    },
    schedulerState: {
      enabledInEnv: Boolean(env.TELEGRAM_SCHEDULER_ENABLED),
      lastTickAt: botState?.lastTickAt ? new Date(botState.lastTickAt).toISOString() : null,
      consecutiveFailures: Number(botState?.consecutiveFailures || 0),
    },
  };
}

async function runCli() {
  const hoursArg = Number(process.argv.find((a) => a.startsWith('--hours='))?.slice('--hours='.length)) || 48;
  await connectDB();
  try {
    const setting = env.TELEGRAM_CHAT_ID
      ? await CsNotificationSetting.findOne({ 'channels.telegram.chatId': String(env.TELEGRAM_CHAT_ID).trim() }).lean()
      : await CsNotificationSetting.findOne({ 'channels.telegram.enabled': true }).lean();
    const userId = setting?.userId || (await User.findOne().sort({ createdAt: 1 }).lean())?._id || null;
    const report = await generateTelegramSoakReport({ userId, hours: hoursArg });
    console.log('\n==============================================================');
    console.log(`ROOM ZERO — ${hoursArg}H TELEGRAM SOAK REPORT`);
    console.log('==============================================================');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli().catch((err) => {
    console.error('❌ Soak report error:', err);
    process.exit(1);
  });
}
