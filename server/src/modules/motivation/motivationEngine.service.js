import mongoose from 'mongoose';
import { WhyAnchor } from './WhyAnchor.model.js';
import { MotivationMessage } from './MotivationMessage.model.js';
import { MotivationSetting } from './MotivationSetting.model.js';
import { MotivationDelivery } from './MotivationDelivery.model.js';
import { SEED_WHY_ANCHORS, SEED_MOTIVATION_MESSAGES } from './motivationSeed.data.js';
import { User } from '../../models/User.js';
import { WellbeingLog } from '../../models/WellbeingLog.js';
import { CsNotificationSetting } from '../../models/CsNotificationSetting.js';
import { CsStageProgress } from '../../models/CsStageProgress.js';
import { ProgressEvent } from '../../models/ProgressEvent.js';
import { dispatchThroughProviders } from '../../services/csNotifications.service.js';
import { sendModuleTelegramNotification } from '../../services/telegramComposer.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../../services/csClock.service.js';
import { computeStreaksFromDates } from '../../services/progressEvents.service.js';
import { env } from '../../config/env.js';

export const REPEAT_AVOIDANCE_DAYS = 14;
export const REPEAT_AVOIDANCE_MS = REPEAT_AVOIDANCE_DAYS * 24 * 60 * 60 * 1000;
export const NEUTRAL_LOCKSCREEN_TITLE = 'Room Zero';
export const NEUTRAL_LOCKSCREEN_BODY = 'Your why is waiting.';
export const HEAVY_SUPPORT_MESSAGE =
  'Heavy days happen. If they keep coming, tell someone you trust. You do not have to carry it alone.';

const PRIVATE_CONTENT_REGEX =
  /\b(dad|mom|mother|father|illness|sick|heals|hospital|old car|cracked plates|rusty fridge)\b/i;

const MODULE_ROUTE_MAP = Object.freeze({
  all: '/',
  meta_ads: '/conquest',
  cs: '/cs',
  bodyforge: '/bodyweight',
  igbo: '/languages?lang=ig',
  library: '/library',
  treasury: '/treasury',
  scent_lab: '/scent-lab',
});

const TRIGGER_TITLE_MAP = Object.freeze({
  morning: 'Morning Kickoff',
  pre_block: 'Work Block Starting Soon',
  track_step: 'Next Track Step',
  bf_start: 'Body Forge Kickoff',
  bf_mid: 'Body Forge Halfway',
  bf_finish: 'Session Banked',
  bf_missed: 'Back on the Road',
  comeback: 'Fresh Start',
  checkpoint_hit: 'Checkpoint Hit',
  checkpoint_missed: 'Checkpoint Reset',
  friday_checkpoint: 'Friday Checkpoint',
  deposit: 'Milestone Unlocked',
  evening: 'Evening Close',
  igbo: 'Igbo Streak',
  saving_win: 'Saving Win',
  spend_log: 'Spend Logged',
  chapter_done: 'Chapter Complete',
  name: 'Your Name',
  why_dad: "Today's Why",
  why_mom: "Today's Why",
  identity: 'Identity Reminder',
  recovery: 'Recovery Mode',
  heavy_check: 'Checking In On You',
});

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function parseMinutes(hhmm = '00:00') {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function dateKeyToEpochDay(dateKey) {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

/**
 * Pure quiet-hours check supporting both overnight (23:00-06:00) and same-day windows.
 */
export function isMotivationQuietHours(localHHMM = '12:00', quietHours = {}) {
  if (quietHours?.enabled === false) return false;
  const startStr = quietHours?.start || '23:00';
  const endStr = quietHours?.end || '06:00';
  const nowM = parseMinutes(localHHMM);
  const startM = parseMinutes(startStr);
  const endM = parseMinutes(endStr);
  if (nowM === null || startM === null || endM === null || startM === endM) return false;
  if (startM > endM) {
    return nowM >= startM || nowM < endM;
  }
  return nowM >= startM && nowM < endM;
}

/**
 * Pure token interpolator for {name}, {dad}, {mom}, {goal}, {streak}, {next_step}.
 */
export function interpolateMotivationTokens(template = '', tokens = {}) {
  const map = {
    name: String(tokens.name || 'Michael').trim() || 'Michael',
    dad: String(tokens.dad || 'your dad').trim() || 'your dad',
    mom: String(tokens.mom || 'your mom').trim() || 'your mom',
    goal: String(tokens.goal || 'your next milestone').trim() || 'your next milestone',
    streak:
      tokens.streak !== undefined && tokens.streak !== null && String(tokens.streak).trim() !== ''
        ? String(tokens.streak)
        : '0',
    next_step: String(tokens.next_step || 'one focused ten-minute step').trim() || 'one focused ten-minute step',
  };

  return String(template || '').replace(
    /\{(name|dad|mom|goal|streak|next_step)\}/gi,
    (_, key) => map[String(key).toLowerCase()] ?? ''
  );
}

/**
 * Pure check for whether a message or anchor contains private family/illness details.
 */
export function isPrivateMotivationContent({ message = null, renderedText = '', privateAnchorKeys = [] } = {}) {
  if (message?.privacy === 'private') return true;
  const raw = String(message?.text || '');
  const privSet = new Set(privateAnchorKeys || []);
  if ((privSet.has('dad') && /\{dad\}/i.test(raw)) || (privSet.has('mom') && /\{mom\}/i.test(raw))) {
    return true;
  }
  if (PRIVATE_CONTENT_REGEX.test(renderedText) || PRIVATE_CONTENT_REGEX.test(raw)) {
    return true;
  }
  return false;
}

/**
 * Builds separate in-app vs lock-screen payloads.
 * Rule: Lock-screen-safe mode ALWAYS renders neutral copy on external/lock-screen surfaces.
 * Private anchors (family, illness) NEVER appear on the lock screen even if lockscreen_safe is off.
 */
export function buildMotivationDeliveryPayloads({
  message,
  renderedText,
  trigger = 'morning',
  module = 'all',
  lockscreenSafe = true,
  privateAnchorKeys = [],
  targetUrl = null,
} = {}) {
  const isPrivate = isPrivateMotivationContent({ message, renderedText, privateAnchorKeys });
  const inAppTitle = TRIGGER_TITLE_MAP[trigger] || "Today's Why";
  const inAppBody = String(renderedText || message?.text || '').trim();
  const mustMaskLockScreen = Boolean(lockscreenSafe) || isPrivate;

  return {
    inAppTitle,
    inAppBody,
    lockScreenTitle: mustMaskLockScreen ? NEUTRAL_LOCKSCREEN_TITLE : inAppTitle,
    lockScreenBody: mustMaskLockScreen ? NEUTRAL_LOCKSCREEN_BODY : inAppBody,
    isPrivate,
    targetUrl: targetUrl || MODULE_ROUTE_MAP[module] || '/',
  };
}

/**
 * Pure rest-aware and 3-consecutive-heavy check-in detector reading WellbeingLog rows.
 * - Strained day: exhaustion (energy <= 2), short sleep (< 6h), heavy mood (mood <= 2), or mandatory_rest.
 * - Heavy day: mood <= 2 or safetyEscalation === true.
 * - 3 consecutive strained days + restAware ON -> recoveryMode = true & frequency cut in half.
 * - 3 consecutive heavy days -> gentle single suggestion to talk to someone trusted.
 */
export function evaluateRestAndHeavyState(
  wellbeingLogs = [],
  { restAware = true, maxPerDay = 4 } = {}
) {
  const baseMax = clamp(Number(maxPerDay) || 4, 1, 12);
  const byDate = new Map();
  for (const log of Array.isArray(wellbeingLogs) ? wellbeingLogs : []) {
    if (!log?.date) continue;
    const dayNum = dateKeyToEpochDay(log.date);
    if (dayNum === null) continue;
    if (!byDate.has(log.date)) {
      byDate.set(log.date, { ...log, _dayNum: dayNum });
    }
  }

  const sorted = Array.from(byDate.values()).sort((a, b) => b._dayNum - a._dayNum);

  const isStrainedDay = (l) =>
    Number(l.energy) <= 2 ||
    Number(l.sleepHours) < 6 ||
    Number(l.mood) <= 2 ||
    l.sessionAdjustment === 'mandatory_rest';

  const isHeavyDay = (l) => Number(l.mood) <= 2 || Boolean(l.safetyEscalation);

  let consecutiveStrainedDays = 0;
  let consecutiveHeavyDays = 0;

  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i - 1]._dayNum - sorted[i]._dayNum !== 1) break;
    if (isStrainedDay(sorted[i])) {
      consecutiveStrainedDays += 1;
    } else {
      break;
    }
  }

  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i - 1]._dayNum - sorted[i]._dayNum !== 1) break;
    if (isHeavyDay(sorted[i])) {
      consecutiveHeavyDays += 1;
    } else {
      break;
    }
  }

  const recoveryMode = Boolean(restAware) && consecutiveStrainedDays >= 3;
  const effectiveMaxPerDay = recoveryMode ? Math.max(1, Math.floor(baseMax / 2)) : baseMax;
  const shouldSuggestTrustedPerson = consecutiveHeavyDays >= 3;
  const latestHeavyDate = sorted[0]?.date || '';

  return {
    recoveryMode,
    consecutiveStrainedDays,
    consecutiveHeavyDays,
    shouldSuggestTrustedPerson,
    latestHeavyDate,
    effectiveMaxPerDay,
    baseMaxPerDay: baseMax,
  };
}

/**
 * Pure effective selection weight taking feedback & "more like this" into account.
 */
export function computeMessageSelectionWeight(
  msg,
  { moduleWeights = {}, triggerWeights = {}, activeTrigger = '' } = {}
) {
  const base = clamp(Number(msg?.weight ?? 1.0) || 1.0, 0.1, 5.0);
  const up = Number(msg?.thumbs_up || 0);
  const down = Number(msg?.thumbs_down || 0);
  const more = Number(msg?.more_like_this_count || 0);
  const feedbackAdjusted = clamp(base + up * 0.25 + more * 0.35 - down * 0.35, 0.1, 6.0);
  const modFactor = clamp(Number(moduleWeights?.[msg?.module] ?? 1.0) || 1.0, 0.25, 4.0);
  const trigFactor = clamp(Number(triggerWeights?.[activeTrigger] ?? 1.0) || 1.0, 0.25, 4.0);
  return Number((feedbackAdjusted * modFactor * trigFactor).toFixed(4));
}

function getMatchingTriggers(trigger) {
  if (trigger === 'friday_checkpoint') {
    return ['friday_checkpoint', 'checkpoint_hit', 'checkpoint_missed', 'track_step'];
  }
  if (trigger === 'comeback') {
    return ['comeback', 'bf_missed'];
  }
  return [trigger];
}

/**
 * Pure selector: picks a message by trigger + module + intensity, strictly avoiding
 * any repeat within 14 days, honoring recovery-pool switching and feedback weights.
 */
export function selectMotivationMessage({
  messages = [],
  trigger = 'morning',
  module = 'all',
  intensity = 2,
  now = new Date(),
  forceRecovery = false,
  moduleWeights = {},
  triggerWeights = {},
  rng = Math.random,
} = {}) {
  const nowMs = new Date(now).getTime();
  const targetIntensity = clamp(Number(intensity) || 2, 1, 3);

  const eligible = (Array.isArray(messages) ? messages : []).filter((m) => {
    if (!m || m.enabled === false) return false;
    if (m.last_shown_at) {
      const elapsed = nowMs - new Date(m.last_shown_at).getTime();
      if (elapsed < REPEAT_AVOIDANCE_MS) return false;
    }
    return true;
  });

  if (eligible.length === 0) return null;

  const effectiveTrigger = forceRecovery ? 'recovery' : trigger;
  const acceptedTriggers = new Set(getMatchingTriggers(effectiveTrigger));

  const triggerMatched = eligible.filter(
    (m) => Array.isArray(m.triggers) && m.triggers.some((t) => acceptedTriggers.has(t))
  );
  if (triggerMatched.length === 0) return null;

  // Prefer exact module match first when module !== 'all', else fall back to 'all'
  let modulePool = triggerMatched;
  if (!forceRecovery && module && module !== 'all') {
    const exactModule = triggerMatched.filter((m) => m.module === module);
    const generalModule = triggerMatched.filter((m) => m.module === 'all');
    modulePool = exactModule.length > 0 ? exactModule : generalModule;
  } else {
    const allModule = triggerMatched.filter((m) => m.module === 'all');
    if (allModule.length > 0) modulePool = allModule;
  }
  if (modulePool.length === 0) return null;

  // Intensity tier preference (calm mode never escalates to intensity 3 fire)
  let intensityPool = modulePool.filter((m) => Number(m.intensity) === targetIntensity);
  if (intensityPool.length === 0) {
    if (targetIntensity === 1) {
      intensityPool = modulePool.filter((m) => Number(m.intensity) <= 2);
    } else if (targetIntensity === 2) {
      intensityPool = modulePool.filter((m) => Number(m.intensity) <= 2);
      if (intensityPool.length === 0) intensityPool = modulePool;
    } else {
      intensityPool = modulePool.filter((m) => Number(m.intensity) === 2);
      if (intensityPool.length === 0) intensityPool = modulePool;
    }
  }
  if (intensityPool.length === 0) return null;

  const weighted = intensityPool.map((m) => ({
    item: m,
    w: computeMessageSelectionWeight(m, {
      moduleWeights,
      triggerWeights,
      activeTrigger: effectiveTrigger,
    }),
  }));

  const totalWeight = weighted.reduce((acc, entry) => acc + entry.w, 0);
  if (totalWeight <= 0) return weighted[0].item;

  const roll = clamp(Number(rng()), 0, 0.999999) * totalWeight;
  let cursor = 0;
  for (const entry of weighted) {
    cursor += entry.w;
    if (roll <= cursor) return entry.item;
  }
  return weighted[weighted.length - 1].item;
}

function weightArrayToMap(arr = []) {
  const out = {};
  for (const row of Array.isArray(arr) ? arr : []) {
    if (row?.key) out[row.key] = Number(row.weight || 1.0);
  }
  return out;
}

/**
 * Idempotently seeds settings, 6 anchors, and all 40 curated messages for a user.
 */
export async function ensureUserMotivationSeeded(userId, { timezone = null } = {}) {
  if (!userId || !mongoose.isValidObjectId(String(userId))) {
    throw new Error('Valid userId is required');
  }

  let setting = await MotivationSetting.findOne({ userId });
  if (!setting) {
    setting = await MotivationSetting.create({
      userId,
      enabled: true,
      intensity: 2,
      max_per_day: 4,
      quiet_hours: { enabled: true, start: '23:00', end: '06:00' },
      lockscreen_safe: true,
      rest_aware: true,
      channels: { inApp: true, webPush: true, telegram: false },
      timezone: sanitizeTimezone(timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo'),
    });
  }

  const existingAnchorCount = await WhyAnchor.countDocuments({ userId });
  if (existingAnchorCount === 0) {
    const anchorOps = SEED_WHY_ANCHORS.map((a) => ({
      updateOne: {
        filter: { userId, key: a.key },
        update: {
          $setOnInsert: {
            userId,
            key: a.key,
            title: a.title,
            text: a.text,
            privacy: a.privacy,
            enabled: a.enabled,
            isSeed: true,
          },
        },
        upsert: true,
      },
    }));
    await WhyAnchor.bulkWrite(anchorOps, { ordered: false }).catch(() => {});
  }

  const existingSeedMessages = await MotivationMessage.countDocuments({ userId, isSeed: true });
  if (existingSeedMessages < SEED_MOTIVATION_MESSAGES.length) {
    const msgOps = SEED_MOTIVATION_MESSAGES.map((m) => ({
      updateOne: {
        filter: { userId, seedKey: m.seedKey },
        update: {
          $setOnInsert: {
            userId,
            seedKey: m.seedKey,
            text: m.text,
            triggers: m.triggers,
            module: m.module,
            intensity: m.intensity,
            privacy: m.privacy,
            enabled: true,
            weight: 1.0,
            last_shown_at: null,
            thumbs_up: 0,
            thumbs_down: 0,
            more_like_this_count: 0,
            isSeed: true,
          },
        },
        upsert: true,
      },
    }));
    await MotivationMessage.bulkWrite(msgOps, { ordered: false }).catch(() => {});
  }

  return setting;
}

/**
 * Resolves live personal token context for interpolation without logging any personal values.
 */
export async function resolveUserTokenContext(userId, overrides = {}, { timezone = null } = {}) {
  const [user, anchors, activeStage, recentEvents] = await Promise.all([
    User.findById(userId).select('name timezone').lean().catch(() => null),
    WhyAnchor.find({ userId, enabled: true }).lean().catch(() => []),
    CsStageProgress.findOne({ userId, status: { $in: ['in_progress', 'ready_for_test'] } })
      .sort({ order: 1 })
      .lean()
      .catch(() => null),
    ProgressEvent.find({ userId }).sort({ date: -1 }).limit(120).select('localDate').lean().catch(() => []),
  ]);

  const tz = sanitizeTimezone(timezone || user?.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz);
  const streaks = computeStreaksFromDates(
    recentEvents.map((e) => e.localDate),
    nowObj.localDate
  );

  const byKey = new Map(anchors.map((a) => [a.key, a]));
  const firstName = String(user?.name || env.USER_NAME || 'Michael')
    .trim()
    .split(/\s+/)[0];

  const privateAnchorKeys = anchors
    .filter((a) => a.privacy === 'private')
    .map((a) => a.key);

  const tokens = {
    name: overrides.name || firstName || 'Michael',
    dad: overrides.dad || byKey.get('dad')?.text || 'provide for my dad',
    mom: overrides.mom || byKey.get('mom')?.text || "my mom's recovery and strength",
    goal: overrides.goal || activeStage?.title || 'your next milestone',
    streak: overrides.streak ?? streaks.currentStreak ?? 0,
    next_step:
      overrides.next_step ||
      (activeStage?.title ? `Stage: ${activeStage.title}` : 'open your active track and take one step'),
  };

  return { tokens, privateAnchorKeys, anchors, timezone: tz };
}

/**
 * Primary entry point for triggering a Motivation Engine notification across in-app, Web Push, and Telegram.
 * Plugs cleanly into existing notification channels without modifying existing notifications.
 */
export async function triggerMotivationEvent({
  userId,
  trigger = 'morning',
  module = 'all',
  context = {},
  now = new Date(),
  bypassQuietHours = false,
  bypassCap = false,
  idempotencyKey = null,
  requestedChannels = null,
  transports = {},
  rng = Math.random,
} = {}) {
  const setting = await ensureUserMotivationSeeded(userId);

  if (!setting.enabled) {
    return { delivered: false, reason: 'engine_disabled', delivery: null };
  }

  const tz = sanitizeTimezone(setting.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, now);

  if (!bypassQuietHours && isMotivationQuietHours(nowObj.localTimeHHMM, setting.quiet_hours)) {
    return { delivered: false, reason: 'quiet_hours', delivery: null };
  }

  if (idempotencyKey) {
    const existing = await MotivationDelivery.findOne({ userId, idempotencyKey }).lean();
    if (existing) {
      return { delivered: false, reason: 'deduplicated', delivery: existing };
    }
  }

  // Evaluate wellbeing logs for rest-aware recovery switching and 3-consecutive-heavy support
  const recentWellbeing = await WellbeingLog.find({ userId })
    .sort({ date: -1 })
    .limit(7)
    .lean();
  const wellbeingState = evaluateRestAndHeavyState(recentWellbeing, {
    restAware: setting.rest_aware,
    maxPerDay: setting.max_per_day,
  });

  // Daily cap enforcement (halved automatically during rest-aware recovery mode)
  const sentToday = await MotivationDelivery.countDocuments({
    userId,
    localDate: nowObj.localDate,
  });
  if (!bypassCap && sentToday >= wellbeingState.effectiveMaxPerDay) {
    return {
      delivered: false,
      reason: 'daily_cap_reached',
      sentToday,
      effectiveMaxPerDay: wellbeingState.effectiveMaxPerDay,
      recoveryMode: wellbeingState.recoveryMode,
      delivery: null,
    };
  }

  const [messages, tokenCtx, notifSetting] = await Promise.all([
    MotivationMessage.find({ userId, enabled: true }).lean(),
    resolveUserTokenContext(userId, context, { timezone: tz }),
    CsNotificationSetting.findOne({ userId }).lean(),
  ]);

  // If 3 consecutive heavy check-ins occurred and we haven't shown the gentle support once yet, prioritize it
  const emitHeavySupportNow =
    wellbeingState.shouldSuggestTrustedPerson &&
    wellbeingState.latestHeavyDate &&
    setting.lastHeavySupportShownDate !== wellbeingState.latestHeavyDate;

  let chosen = null;
  let effectiveTrigger = trigger;
  let isHeavySupport = false;

  if (emitHeavySupportNow) {
    chosen =
      selectMotivationMessage({
        messages,
        trigger: 'heavy_check',
        module: 'all',
        intensity: 1,
        now,
        forceRecovery: false,
        rng,
      }) || {
        _id: null,
        text: HEAVY_SUPPORT_MESSAGE,
        triggers: ['heavy_check'],
        module: 'all',
        intensity: 1,
        privacy: 'private',
      };
    effectiveTrigger = 'heavy_check';
    isHeavySupport = true;
  } else {
    chosen = selectMotivationMessage({
      messages,
      trigger,
      module,
      intensity: setting.intensity,
      now,
      forceRecovery: wellbeingState.recoveryMode,
      moduleWeights: weightArrayToMap(setting.moduleWeights),
      triggerWeights: weightArrayToMap(setting.triggerWeights),
      rng,
    });
    if (wellbeingState.recoveryMode) {
      effectiveTrigger = 'recovery';
    }
  }

  if (!chosen) {
    return {
      delivered: false,
      reason: 'no_eligible_message_within_14d',
      recoveryMode: wellbeingState.recoveryMode,
      delivery: null,
    };
  }

  const renderedText = interpolateMotivationTokens(chosen.text, tokenCtx.tokens);
  const payloads = buildMotivationDeliveryPayloads({
    message: chosen,
    renderedText,
    trigger: effectiveTrigger,
    module: chosen.module || module,
    lockscreenSafe: setting.lockscreen_safe,
    privateAnchorKeys: tokenCtx.privateAnchorKeys,
  });

  // Mark message shown now (enforces 14-day no-repeat window)
  if (chosen._id) {
    await MotivationMessage.updateOne(
      { _id: chosen._id, userId },
      { $set: { last_shown_at: new Date(now) } }
    );
  }
  if (isHeavySupport && wellbeingState.latestHeavyDate) {
    await MotivationSetting.updateOne(
      { userId },
      { $set: { lastHeavySupportShownDate: wellbeingState.latestHeavyDate } }
    );
  }

  // Channel delivery: In-App + Web Push (VAPID via existing provider) + Optional Telegram
  const channelsAttempted = [];
  const wantsInApp = requestedChannels
    ? requestedChannels.includes('inApp')
    : setting.channels?.inApp !== false;
  const wantsWebPush = requestedChannels
    ? requestedChannels.includes('webPush')
    : Boolean(setting.channels?.webPush);
  const wantsTelegram = requestedChannels
    ? requestedChannels.includes('telegram')
    : Boolean(setting.channels?.telegram);

  if (wantsInApp) {
    channelsAttempted.push({
      channel: 'inApp',
      status: 'delivered',
      detail: 'Stored in In-App Notification Center',
    });
  } else {
    channelsAttempted.push({
      channel: 'inApp',
      status: 'skipped_disabled',
      detail: 'In-app motivation channel disabled',
    });
  }

  if (wantsWebPush) {
    if (notifSetting?.channels?.webPush?.subscriptions?.length || transports.sendWebPush) {
      const pushRes = await dispatchThroughProviders({
        userId,
        setting: notifSetting || {
          timezone: tz,
          channels: { webPush: { enabled: true, subscriptions: [] } },
          schedule: {
            quietHoursStart: setting.quiet_hours?.start || '23:00',
            quietHoursEnd: setting.quiet_hours?.end || '06:00',
          },
        },
        localDate: nowObj.localDate,
        triggerType: `motivation_${effectiveTrigger}`,
        requestedChannels: ['webPush'],
        bypassQuietHours: true, // Already enforced by Motivation Engine quiet_hours above
        skipCsLog: true, // Motivation Engine persists its own MotivationDelivery log
        explicitNow: now,
        messagePayload: {
          title: payloads.inAppTitle,
          body: payloads.inAppBody,
          pushTitle: payloads.lockScreenTitle,
          pushBody: payloads.lockScreenBody,
          url: payloads.targetUrl,
          tag: 'r0-motivation',
        },
        transports,
      });
      channelsAttempted.push(...(pushRes?.results || []));
    } else {
      channelsAttempted.push({
        channel: 'webPush',
        status: 'unconfigured',
        detail: 'No browser push subscription registered yet',
      });
    }
  }

  if (wantsTelegram) {
    if (transports.sendTelegram) {
      await transports.sendTelegram({
        title: payloads.lockScreenTitle,
        body: payloads.lockScreenBody,
        url: payloads.targetUrl,
      });
      channelsAttempted.push({
        channel: 'telegram',
        status: 'sent',
        detail: 'Sent via Motivation Telegram transport',
      });
    } else {
      const tgRes = await sendModuleTelegramNotification({
        userId,
        source: 'motivation',
        type: `MOTIVATION_${effectiveTrigger.toUpperCase()}`,
        title: payloads.lockScreenTitle,
        text: payloads.lockScreenBody,
        deepLinkPath: payloads.targetUrl,
        idempotencyKey: idempotencyKey ? `mot:${idempotencyKey}` : null,
        bypassQuietHours: true, // Already enforced above
        bypassCap: true, // Motivation has its own daily max_per_day cap
        bypassSourceToggle: true,
        now: new Date(now),
      });
      channelsAttempted.push({
        channel: 'telegram',
        status: tgRes.ok ? 'sent' : tgRes.skipped ? 'skipped' : 'failed',
        detail: tgRes.reason || tgRes.code || 'Telegram processed',
      });
    }
  }

  const delivery = await MotivationDelivery.create({
    userId,
    localDate: nowObj.localDate,
    messageId: chosen._id || null,
    trigger: effectiveTrigger,
    module: chosen.module || module,
    intensity: chosen.intensity || setting.intensity,
    inAppTitle: payloads.inAppTitle,
    inAppBody: payloads.inAppBody,
    lockScreenTitle: payloads.lockScreenTitle,
    lockScreenBody: payloads.lockScreenBody,
    targetUrl: payloads.targetUrl,
    isPrivate: payloads.isPrivate,
    isRecoveryMode: wellbeingState.recoveryMode,
    isHeavySupport,
    channelsAttempted,
    idempotencyKey: idempotencyKey || undefined,
  });

  return {
    delivered: true,
    reason: 'delivered',
    recoveryMode: wellbeingState.recoveryMode,
    shouldSuggestTrustedPerson: wellbeingState.shouldSuggestTrustedPerson,
    delivery: delivery.toJSON(),
  };
}

/**
 * Applies thumbs up, thumbs down, or "more like this" weight adjustments cleanly.
 */
export async function recordMotivationFeedback(userId, messageId, { action, deliveryId = null } = {}) {
  const msg = await MotivationMessage.findOne({ _id: messageId, userId });
  if (!msg) return null;

  const setting = await ensureUserMotivationSeeded(userId);

  if (action === 'up') {
    msg.thumbs_up = (msg.thumbs_up || 0) + 1;
    msg.weight = clamp(Number((msg.weight + 0.25).toFixed(2)), 0.1, 5.0);
  } else if (action === 'down') {
    msg.thumbs_down = (msg.thumbs_down || 0) + 1;
    msg.weight = clamp(Number((msg.weight - 0.35).toFixed(2)), 0.1, 5.0);
  } else if (action === 'more_like_this') {
    msg.more_like_this_count = (msg.more_like_this_count || 0) + 1;
    msg.weight = clamp(Number((msg.weight + 0.4).toFixed(2)), 0.1, 5.0);

    // Boost affinity for this module and primary trigger in motivation_settings
    const bumpWeight = (arr, key, delta) => {
      if (!key) return arr;
      const list = Array.isArray(arr) ? arr.map((r) => ({ key: r.key, weight: r.weight })) : [];
      const found = list.find((r) => r.key === key);
      if (found) {
        found.weight = clamp(Number((found.weight + delta).toFixed(2)), 0.2, 4.0);
      } else {
        list.push({ key, weight: clamp(Number((1.0 + delta).toFixed(2)), 0.2, 4.0) });
      }
      return list;
    };

    setting.moduleWeights = bumpWeight(setting.moduleWeights, msg.module, 0.25);
    const primaryTrig = msg.triggers?.[0];
    if (primaryTrig) {
      setting.triggerWeights = bumpWeight(setting.triggerWeights, primaryTrig, 0.25);
    }
    await setting.save();
  }

  await msg.save();

  if (deliveryId && mongoose.isValidObjectId(String(deliveryId))) {
    await MotivationDelivery.updateOne(
      { _id: deliveryId, userId },
      { $set: { feedback: action } }
    );
  }

  return {
    message: msg.toJSON(),
    moduleWeights: setting.moduleWeights,
    triggerWeights: setting.triggerWeights,
  };
}

/**
 * Returns Dashboard "Today's why" card data (including recovery & heavy-support state).
 */
export async function getTodaysWhyPayload(userId, { refresh = false, now = new Date() } = {}) {
  const setting = await ensureUserMotivationSeeded(userId);
  if (!setting.enabled) {
    return {
      enabled: false,
      todayWhy: null,
      recoveryMode: false,
      heavySupportBanner: null,
      unreadCount: 0,
      settings: setting.toJSON(),
    };
  }

  const tz = sanitizeTimezone(setting.timezone || env.DEFAULT_TZ || 'Africa/Porto-Novo');
  const nowObj = getAuthoritativeNow(tz, now);

  const [recentWellbeing, unreadCount, existingToday] = await Promise.all([
    WellbeingLog.find({ userId }).sort({ date: -1 }).limit(7).lean(),
    MotivationDelivery.countDocuments({ userId, readAt: null }),
    MotivationDelivery.findOne({ userId, localDate: nowObj.localDate })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const wellbeingState = evaluateRestAndHeavyState(recentWellbeing, {
    restAware: setting.rest_aware,
    maxPerDay: setting.max_per_day,
  });

  let todayDelivery = existingToday;
  if (!todayDelivery || refresh) {
    const hour = Number(nowObj.localTimeHHMM.split(':')[0] || 9);
    const defaultTrigger = wellbeingState.recoveryMode
      ? 'recovery'
      : hour < 12
      ? 'morning'
      : hour >= 20
      ? 'evening'
      : 'name';

    const triggered = await triggerMotivationEvent({
      userId,
      trigger: defaultTrigger,
      module: 'all',
      now,
      bypassQuietHours: true, // User explicitly opened Dashboard / requested "Today's why" inside app
      bypassCap: Boolean(refresh || !existingToday),
      requestedChannels: ['inApp'], // Dashboard load never fires push/Telegram spam
    });
    if (triggered?.delivery) {
      todayDelivery = triggered.delivery;
    }
  }

  const heavySupportBanner = wellbeingState.shouldSuggestTrustedPerson
    ? {
        message: HEAVY_SUPPORT_MESSAGE,
        consecutiveHeavyDays: wellbeingState.consecutiveHeavyDays,
      }
    : null;

  return {
    enabled: true,
    todayWhy: todayDelivery
      ? {
          deliveryId: String(todayDelivery._id || todayDelivery.id),
          messageId: todayDelivery.messageId ? String(todayDelivery.messageId) : null,
          title: todayDelivery.inAppTitle,
          text: todayDelivery.inAppBody,
          trigger: todayDelivery.trigger,
          module: todayDelivery.module,
          intensity: todayDelivery.intensity,
          isPrivate: Boolean(todayDelivery.isPrivate),
          isRecoveryMode: Boolean(todayDelivery.isRecoveryMode),
          feedback: todayDelivery.feedback || 'none',
          lockScreenPreview: {
            title: todayDelivery.lockScreenTitle,
            body: todayDelivery.lockScreenBody,
          },
        }
      : null,
    recoveryMode: wellbeingState.recoveryMode,
    consecutiveStrainedDays: wellbeingState.consecutiveStrainedDays,
    effectiveMaxPerDay: wellbeingState.effectiveMaxPerDay,
    heavySupportBanner,
    unreadCount,
    settings: setting.toJSON(),
  };
}
