import { ChessGame } from '../models/ChessGame.js';
import { ProgressEvent } from '../models/ProgressEvent.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import { TELEGRAM_COACHING_CONFIG } from '../config/telegramCoaching.config.js';
import { addDaysToLocalDate, formatLocalDateKey, sanitizeTimezone } from './csClock.service.js';

/**
 * Pure rolling 7-day distinct-local-date Chess Habit evaluator (Section 5.5).
 *
 * Window = [today - 6 .. today]. Never resets on Mondays or month ends.
 * P = count of distinct played dates in [today - 6 .. today - 1].
 * T = 1 if today is played, else 0.
 * Compliant iff P + T >= requiredDistinctDays (default 5).
 */
export function evaluateChessWindow({
  playedLocalDates = [],
  todayLocalDate,
  enabledLocalDate = null,
  config = TELEGRAM_COACHING_CONFIG.CHESS_RULE,
} = {}) {
  const windowDays = Math.max(1, Number(config.windowDays ?? 7));
  const requiredDays = Math.max(1, Number(config.requiredDistinctDays ?? 5));
  const warmupAssumePlayed = config.warmupAssumePlayed !== false;
  const chessFunWhenCompliant = Boolean(config.chessFunNudgeWhenCompliant);

  const cleanPlayedSet = new Set(
    (Array.isArray(playedLocalDates) ? playedLocalDates : Array.from(playedLocalDates || []))
      .map((d) => String(d || '').trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
  );

  const windowDates = [];
  for (let offset = -(windowDays - 1); offset <= 0; offset += 1) {
    const dk = addDaysToLocalDate(todayLocalDate, offset);
    const explicitlyPlayed = cleanPlayedSet.has(dk);
    const warmupCredited =
      !explicitlyPlayed &&
      warmupAssumePlayed &&
      Boolean(enabledLocalDate && /^\d{4}-\d{2}-\d{2}$/.test(enabledLocalDate)) &&
      dk < enabledLocalDate;

    windowDates.push({
      date: dk,
      isToday: dk === todayLocalDate,
      played: explicitlyPlayed,
      warmupCredited,
      counted: explicitlyPlayed || warmupCredited,
    });
  }

  const priorDays = windowDates.slice(0, windowDates.length - 1);
  const P = priorDays.filter((d) => d.counted).length;
  const todayEntry = windowDates[windowDates.length - 1];
  const T = todayEntry?.counted ? 1 : 0;
  const totalCount = P + T;
  const compliant = totalCount >= requiredDays;

  let state = 'COMPLIANT';
  let shouldNotify = false;
  let messageTypePrefix = null;
  let allowedLevels = [];

  if (T === 1) {
    state = 'COMPLIANT';
    shouldNotify = false;
    allowedLevels = [];
  } else if (P >= requiredDays) {
    state = 'COMPLIANT';
    shouldNotify = chessFunWhenCompliant;
    messageTypePrefix = chessFunWhenCompliant ? 'CHESS_FUN' : null;
    allowedLevels = chessFunWhenCompliant ? [1] : [];
  } else if (P === requiredDays - 1) {
    state = 'AT_RISK';
    shouldNotify = true;
    messageTypePrefix = 'CHESS_AT_RISK';
    allowedLevels = [1, 2, 3];
  } else {
    state = 'BEHIND';
    shouldNotify = true;
    messageTypePrefix = 'CHESS_BEHIND';
    allowedLevels = [1, 2];
  }

  return {
    todayLocalDate,
    windowDates,
    P,
    T,
    totalCount,
    requiredDays,
    compliant,
    state,
    shouldNotify,
    messageTypePrefix,
    allowedLevels,
    showInMorningTodo: totalCount < requiredDays,
    morningLine: totalCount < requiredDays ? `Chess habit: ${totalCount} of ${requiredDays} required active days played in the last ${windowDays} days` : null,
  };
}

/**
 * Loads distinct local calendar dates with Chess activity for a user
 * (ChessGame creations, ProgressEvent module='chess', or coaching doneFlags/backfills).
 */
export async function loadUserChessHabitState(
  userId,
  { now = new Date(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE, setting = null } = {}
) {
  const tz = sanitizeTimezone(timezone);
  const todayLocalDate = formatLocalDateKey(now, tz);
  const activeSetting = setting || (userId ? await CsNotificationSetting.findOne({ userId }).lean() : null);
  const enabledLocalDate = activeSetting?.coaching?.enabledAt
    ? formatLocalDateKey(activeSetting.coaching.enabledAt, tz)
    : null;

  const minWindowDate = addDaysToLocalDate(todayLocalDate, -10);
  const searchFloorMs = new Date(`${minWindowDate}T00:00:00Z`).getTime() - 24 * 3600000;

  const [games, progressEvents] = userId
    ? await Promise.all([
        ChessGame.find({ userId, createdAt: { $gte: new Date(searchFloorMs) } })
          .select('createdAt')
          .lean(),
        ProgressEvent.find({
          userId,
          module: 'chess',
          createdAt: { $gte: new Date(searchFloorMs) },
        })
          .select('localDate date createdAt')
          .lean(),
      ])
    : [[], []];

  const distinctDates = new Set();
  for (const g of games) {
    if (g?.createdAt) {
      distinctDates.add(formatLocalDateKey(g.createdAt, tz));
    }
  }
  for (const ev of progressEvents) {
    if (ev?.localDate && /^\d{4}-\d{2}-\d{2}$/.test(ev.localDate)) {
      distinctDates.add(ev.localDate);
    } else if (ev?.createdAt) {
      distinctDates.add(formatLocalDateKey(ev.createdAt, tz));
    }
  }
  for (const flag of activeSetting?.coaching?.doneFlags || []) {
    if (flag?.chess && flag?.date && /^\d{4}-\d{2}-\d{2}$/.test(flag.date)) {
      distinctDates.add(flag.date);
    }
  }

  return evaluateChessWindow({
    playedLocalDates: Array.from(distinctDates),
    todayLocalDate,
    enabledLocalDate,
    config: TELEGRAM_COACHING_CONFIG.CHESS_RULE,
  });
}

/**
 * Logs Chess completion for today, 'yesterday', or a YYYY-MM-DD local date within backfillMaxHours (48h).
 * Recomputes rolling window state immediately so pending nudges cancel/adjust right away.
 */
export async function logChessActivityForDate(
  userId,
  dateToken = 'today',
  { now = new Date(), timezone = TELEGRAM_COACHING_CONFIG.TIMEZONE } = {}
) {
  const tz = sanitizeTimezone(timezone);
  const todayLocalDate = formatLocalDateKey(now, tz);
  const cleanTok = String(dateToken || 'today').trim().toLowerCase();

  let targetDate = todayLocalDate;
  if (cleanTok === 'yesterday') {
    targetDate = addDaysToLocalDate(todayLocalDate, -1);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTok)) {
    targetDate = cleanTok;
  } else if (cleanTok && cleanTok !== 'today') {
    return { ok: false, error: 'Use `/chess`, `/chess yesterday`, or `/chess YYYY-MM-DD`.' };
  }

  const maxBackDays = Math.floor(Number(TELEGRAM_COACHING_CONFIG.CHESS_RULE.backfillMaxHours ?? 48) / 24);
  const earliestAllowed = addDaysToLocalDate(todayLocalDate, -maxBackDays);
  if (targetDate > todayLocalDate) {
    return { ok: false, error: `Cannot log future date ${targetDate}.` };
  }
  if (targetDate < earliestAllowed) {
    return {
      ok: false,
      error: `Backfill is allowed within ${TELEGRAM_COACHING_CONFIG.CHESS_RULE.backfillMaxHours}h (${earliestAllowed} .. ${todayLocalDate}).`,
    };
  }

  let setting = await CsNotificationSetting.findOne({ userId });
  if (!setting) {
    setting = await CsNotificationSetting.create({ userId, timezone: tz });
  }
  if (!setting.coaching) setting.coaching = {};
  const flags = Array.isArray(setting.coaching.doneFlags) ? [...setting.coaching.doneFlags] : [];
  const idx = flags.findIndex((f) => f.date === targetDate);
  if (idx >= 0) {
    flags[idx].chess = true;
  } else {
    flags.push({ date: targetDate, workout: false, cs: false, lang: false, chess: true, skippedTypes: [] });
  }
  setting.coaching.doneFlags = flags.slice(-45);
  setting.markModified('coaching');
  await setting.save();

  const updatedState = await loadUserChessHabitState(userId, { now, timezone: tz, setting: setting.toObject() });
  return {
    ok: true,
    loggedDate: targetDate,
    habitState: updatedState,
  };
}

export function formatChessWindowStatusText(habitState) {
  const dayLines = (habitState.windowDates || []).map((d) => {
    const mark = d.played ? '✅ Played' : d.warmupCredited ? '🌱 Warm-up' : '⬜ Rest';
    return `${d.date}${d.isToday ? ' (today)' : ''}: ${mark}`;
  });
  return [
    `Chess 7-Day Rolling Window: ${habitState.totalCount}/${habitState.requiredDays} distinct days`,
    `State: ${habitState.state} (Prior 6 days P=${habitState.P}, Today T=${habitState.T})`,
    '',
    ...dayLines,
  ].join('\n');
}
