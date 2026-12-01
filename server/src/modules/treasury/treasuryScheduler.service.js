import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryTransaction } from './TreasuryTransaction.model.js';
import { generateAndStoreReview, getTreasuryOverview } from './treasury.service.js';
import {
  resolveMaskPreference,
  sweepExpiredTreasuryReveals,
} from './treasuryTelegram.service.js';
import { formatTelegramMoney } from './treasuryMoneyFormatter.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';
import { sendModuleTelegramNotification } from '../../services/telegramComposer.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { User } from '../../models/User.js';
import { env } from '../../config/env.js';

let treasuryTimer = null;

function buildMaskedReviewNotice(label, overview, extraLine = '') {
  const met = overview?.metrics?.month || {};
  const cats = Object.entries(met.byCategory || {})
    .filter(([k, v]) => k !== 'Income' && Number(v || 0) > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k, v]) => `• ${k}: ${formatTelegramMoney(v, { masked: true })}`)
    .join('\n');

  return (
    `${label} (Mask Mode ON)\n` +
    `Month spent: ${formatTelegramMoney(met.totalExpense || 0, { masked: true })} · ` +
    `Earned: ${formatTelegramMoney(met.totalIncome || 0, { masked: true })} · ` +
    `Saved/Invested: ${formatTelegramMoney(met.savingsAndInvestmentTotal || 0, { masked: true })}` +
    (extraLine ? `\n${extraLine}` : '') +
    (cats ? `\n\nTop categories:\n${cats}` : '') +
    `\n\nSend /finance show anytime for a 60s revealed snapshot.`
  );
}

/**
 * Checks whether a user has 0 Treasury entries for today by evening and sends
 * the gentle check-in ("Anything I missed today? Log it or say none").
 */
export async function runTreasuryDailyCheckForUser(
  userId,
  { now = new Date(), sendImpl = sendModuleTelegramNotification } = {}
) {
  const enabled = await isModuleEnabledForUser(userId, 'treasury');
  if (!enabled) return { skipped: true, reason: 'module_disabled' };

  const [user, state] = await Promise.all([
    User.findById(userId).select('timezone').lean(),
    TreasuryChatState.findOne({ userId }),
  ]);
  if (!user || !state) return { skipped: true, reason: 'uninitialized' };

  const masked = resolveMaskPreference(state);
  const tz = sanitizeTimezone(user.timezone || env.DEFAULT_TZ || 'Africa/Lagos');
  const nowObj = getAuthoritativeNow(tz, now);
  const todayKey = nowObj.localDate;
  const hhmm = nowObj.localTimeHHMM;

  const actions = [];

  // 1. Evening missing-entries prompt (default 20:30)
  const promptTime = state.missingEntriesPromptTime || '20:30';
  if (hhmm >= promptTime && state.lastMissingPromptDate !== todayKey) {
    const todayCount = await TreasuryTransaction.countDocuments({ userId, date: todayKey });
    if (todayCount === 0) {
      await sendImpl({
        userId,
        source: 'treasury',
        type: 'TREASURY_MISSED_EXPENSE_CHECK',
        title: 'Quick Evening Check',
        text: 'Anything I missed today? Reply with "/finance bought ..." to log it, or "/finance none" if it was a zero-spend day.',
        deepLinkPath: '/treasury',
        idempotencyKey: `treasury:missed:${todayKey}`,
      });
      state.lastMissingPromptDate = todayKey;
      await state.save();
      actions.push('missing_prompt');
    }
  }

  // 2. Nightly summary (default 21:00)
  const nightlyTime = state.nightlySummaryTime || '21:00';
  if (hhmm >= nightlyTime && state.lastNightlySummaryDate !== todayKey) {
    const [review, overview] = await Promise.all([
      generateAndStoreReview(userId, 'nightly_summary', { now }),
      getTreasuryOverview(userId, { period: 'month', now }),
    ]);
    const text = masked
      ? buildMaskedReviewNotice(`Nightly Treasury Summary (${todayKey})`, overview)
      : review.body;
    await sendImpl({
      userId,
      source: 'treasury',
      type: 'TREASURY_NIGHTLY_SUMMARY',
      title: 'Nightly Summary',
      text,
      deepLinkPath: '/treasury',
      idempotencyKey: `treasury:nightly:${todayKey}`,
    });
    state.lastNightlySummaryDate = todayKey;
    await state.save();
    actions.push('nightly_summary');
  }

  // 3. Weekly review on Sundays after nightlyTime
  const weekKey = `${todayKey.slice(0, 4)}-W${Math.ceil(Number(todayKey.slice(8, 10)) / 7)}-${todayKey.slice(5, 7)}`;
  if (nowObj.weekday === 'Sunday' && hhmm >= nightlyTime && state.lastWeeklyReviewKey !== weekKey) {
    const [weekly, overview] = await Promise.all([
      generateAndStoreReview(userId, 'weekly_review', { now }),
      getTreasuryOverview(userId, { period: 'week', now }),
    ]);
    const text = masked
      ? buildMaskedReviewNotice(
          `Weekly Treasury Review (${overview.weekStart} to ${todayKey})`,
          overview
        )
      : weekly.body;
    await sendImpl({
      userId,
      source: 'treasury',
      type: 'TREASURY_WEEKLY_REVIEW',
      title: 'Weekly Review',
      text,
      deepLinkPath: '/treasury',
      idempotencyKey: `treasury:weekly:${weekKey}`,
    });
    state.lastWeeklyReviewKey = weekKey;
    await state.save();
    actions.push('weekly_review');
  }

  return { skipped: false, actions, date: todayKey };
}

export async function runStartupTreasuryRevealSweep(now = new Date()) {
  if (env.NODE_ENV === 'test' || env.TELEGRAM_DRY_RUN) {
    return { skipped: true, sweptCount: 0, rearmedCount: 0, failedCount: 0 };
  }
  return sweepExpiredTreasuryReveals({ now });
}

export async function runTreasurySchedulerTick(now = new Date()) {
  if (env.NODE_ENV === 'test' || env.TELEGRAM_DRY_RUN) return { skipped: true };
  await sweepExpiredTreasuryReveals({ now }).catch(() => {});
  const states = await TreasuryChatState.find({}).select('userId').lean();
  let processed = 0;
  for (const st of states) {
    await runTreasuryDailyCheckForUser(st.userId, { now }).catch(() => {});
    processed += 1;
  }
  return { skipped: false, processed };
}

export function startTreasuryScheduler() {
  if (treasuryTimer || env.NODE_ENV === 'test') return;
  treasuryTimer = setInterval(() => {
    runTreasurySchedulerTick().catch(() => {});
  }, 15 * 60 * 1000);
  if (typeof treasuryTimer.unref === 'function') treasuryTimer.unref();
}

export function stopTreasuryScheduler() {
  if (treasuryTimer) {
    clearInterval(treasuryTimer);
    treasuryTimer = null;
  }
}
