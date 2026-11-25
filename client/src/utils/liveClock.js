/**
 * Room Zero Authoritative Live Clock Engine
 *
 * CLOCK PATTERN RULE:
 * Never read raw `new Date()` or `Date.now()` directly inside React component render paths.
 * Consume reactive time via `useNow(intervalMs)` (backed by ONE shared ticker + server clock offset),
 * or use `useNowActions().getNowMs()` inside imperative event handlers (clicks/submits).
 */

export const DEFAULT_TIMEZONE = 'Africa/Lagos';
const MIN_INTERVAL_MS = 250;
const SLEEP_JUMP_THRESHOLD_MS = 3000;

export function sanitizeClientTimezone(tz, fallback = DEFAULT_TIMEZONE) {
  const candidate = String(tz || fallback || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date(0));
    return candidate;
  } catch {
    return fallback;
  }
}

export function detectLocaleHour12(locale = undefined) {
  try {
    const resolved = new Intl.DateTimeFormat(locale || undefined, {
      hour: 'numeric',
    }).resolvedOptions();
    if (typeof resolved?.hour12 === 'boolean') {
      return resolved.hour12;
    }
  } catch {
    // Ignore unsupported locale options
  }
  return true;
}

function resolveHour12Option(hour12, locale) {
  if (hour12 === 'auto' || hour12 === undefined || hour12 === null) {
    return detectLocaleHour12(locale);
  }
  return Boolean(hour12);
}

export function formatAuthoritativeClock(
  epochMs,
  {
    timezone = DEFAULT_TIMEZONE,
    locale = undefined,
    hour12 = 'auto',
    includeSeconds = true,
  } = {}
) {
  const ms = Number(epochMs);
  if (!Number.isFinite(ms)) return '';
  const tz = sanitizeClientTimezone(timezone);
  const useHour12 = resolveHour12Option(hour12, locale);

  return new Intl.DateTimeFormat(locale || undefined, {
    timeZone: tz,
    hour: useHour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: useHour12,
  }).format(new Date(ms));
}

export function formatAuthoritativeFull(
  epochMs,
  { timezone = DEFAULT_TIMEZONE, locale = undefined, hour12 = 'auto' } = {}
) {
  const ms = Number(epochMs);
  if (!Number.isFinite(ms)) return '';
  const tz = sanitizeClientTimezone(timezone);
  const dt = new Date(ms);
  const timeStr = formatAuthoritativeClock(ms, {
    timezone: tz,
    locale,
    hour12,
    includeSeconds: true,
  });
  const dateStr = new Intl.DateTimeFormat(locale || 'en-US', {
    timeZone: tz,
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt);
  return `${timeStr} · ${dateStr} [${tz}]`;
}

export function formatLocalDateKey(epochMs, timezone = DEFAULT_TIMEZONE) {
  const ms = Number(epochMs);
  if (!Number.isFinite(ms)) return '';
  const tz = sanitizeClientTimezone(timezone);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

export function formatLocalTimeShort(
  dateInput,
  { timezone = DEFAULT_TIMEZONE, locale = undefined, hour12 = 'auto' } = {}
) {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '';
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const tz = sanitizeClientTimezone(timezone);
  const useHour12 = resolveHour12Option(hour12, locale);

  return new Intl.DateTimeFormat(locale || undefined, {
    timeZone: tz,
    hour: useHour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12: useHour12,
  }).format(dt);
}

export function calendarDayDiff(fromDateKey, toDateKey) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(String(fromDateKey || '')) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(String(toDateKey || ''))
  ) {
    return 0;
  }
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function computeLiveStageTiming(stage, todayLocalDate) {
  if (!stage) {
    return { daysElapsed: 0, plannedDays: 4, overdue: false, daysOverdue: 0 };
  }
  const plannedDays = Math.max(1, Number(stage.plannedDays || 4));
  if (stage.status === 'locked' || stage.status === 'passed') {
    return { daysElapsed: 0, plannedDays, overdue: false, daysOverdue: 0 };
  }
  if (!stage.startedLocalDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(todayLocalDate || ''))) {
    return {
      daysElapsed: stage.daysElapsed ?? 1,
      plannedDays,
      overdue: Boolean(stage.overdue),
      daysOverdue: stage.daysOverdue ?? 0,
    };
  }
  const daysElapsed = Math.max(1, calendarDayDiff(stage.startedLocalDate, todayLocalDate) + 1);
  const isOverdueState = ['active', 'ready_for_test', 'revision', 'testing'].includes(stage.status);
  const overdue = isOverdueState && daysElapsed > plannedDays;
  return {
    daysElapsed,
    plannedDays,
    overdue,
    daysOverdue: overdue ? daysElapsed - plannedDays : 0,
  };
}

export function computeLiveElapsedSec(timer, nowMs) {
  if (!timer) return 0;
  const target = Math.max(0, Number(timer.targetDurationSec) || 0);
  if (timer.status === 'paused' || timer.status === 'stopped') {
    if (typeof timer.elapsedSec === 'number') return Math.max(0, timer.elapsedSec);
    if (typeof timer.remainingSec === 'number' && target > 0) {
      return Math.max(0, target - Math.max(0, timer.remainingSec));
    }
  }
  const startedMs = timer.startedAt ? new Date(timer.startedAt).getTime() : 0;
  const pausedAccum = Number(timer.pausedAccumMs) || 0;
  if (startedMs > 0 && Number.isFinite(nowMs)) {
    const endRef =
      timer.status === 'paused' && timer.pausedAt
        ? new Date(timer.pausedAt).getTime()
        : nowMs;
    return Math.max(0, Math.floor((endRef - startedMs - pausedAccum) / 1000));
  }
  return 0;
}

export function computeLiveRemainingSec(timer, nowMs) {
  if (!timer) return 0;
  const target = Math.max(0, Number(timer.targetDurationSec) || 0);
  if (timer.status === 'paused' || timer.status === 'stopped') {
    if (typeof timer.remainingSec === 'number') return Math.max(0, timer.remainingSec);
  }
  const startedMs = timer.startedAt ? new Date(timer.startedAt).getTime() : 0;
  if (startedMs > 0 && Number.isFinite(nowMs)) {
    const elapsed = computeLiveElapsedSec(timer, nowMs);
    return Math.max(0, target - elapsed);
  }
  return Math.max(0, Number(timer.remainingSec) || 0);
}

function clampInterval(intervalMs) {
  const n = Number(intervalMs);
  if (!Number.isFinite(n) || n <= 0) return 1000;
  return Math.max(MIN_INTERVAL_MS, Math.round(n));
}

export function createClockStore({
  fetchServerTime = null,
  defaultTimezone = DEFAULT_TIMEZONE,
  nowFn = () => Date.now(),
  setTimeoutFn = (...args) => setTimeout(...args),
  clearTimeoutFn = (id) => clearTimeout(id),
} = {}) {
  let offsetMs = 0;
  let synced = false;
  let timeoutId = null;
  let lastTickWallMs = null;
  let inFlightResync = null;
  let destroyed = false;

  const subscribers = new Set();
  const snapshotCache = new Map();

  const getNowMs = () => nowFn() + offsetMs;

  const getActiveStepMs = () => {
    let minStep = Infinity;
    for (const sub of subscribers) {
      if (sub.intervalMs < minStep) minStep = sub.intervalMs;
    }
    return Number.isFinite(minStep) ? minStep : 1000;
  };

  const clearScheduledTimer = () => {
    if (timeoutId !== null) {
      clearTimeoutFn(timeoutId);
      timeoutId = null;
    }
  };

  const getSnapshot = (intervalMs = 1000) => {
    const step = clampInterval(intervalMs);
    const now = getNowMs();
    const bucket = Math.floor(now / step);
    const epochMs = bucket * step;
    const prev = snapshotCache.get(step);
    if (
      prev &&
      prev.bucket === bucket &&
      prev.offsetMs === offsetMs &&
      prev.synced === synced
    ) {
      return prev;
    }
    const next = {
      epochMs,
      bucket,
      offsetMs,
      synced,
      timezone: defaultTimezone,
    };
    snapshotCache.set(step, next);
    return next;
  };

  const notifySubscribers = ({ forceAll = false } = {}) => {
    const now = getNowMs();
    for (const sub of [...subscribers]) {
      const bucket = Math.floor(now / sub.intervalMs);
      if (forceAll || bucket !== sub.lastBucket) {
        sub.lastBucket = bucket;
        sub.listener(now);
      }
    }
  };

  const scheduleNextTick = () => {
    clearScheduledTimer();
    if (destroyed || subscribers.size === 0) return;

    const stepMs = getActiveStepMs();
    const syncedNow = getNowMs();
    const nextBoundaryMs = (Math.floor(syncedNow / stepMs) + 1) * stepMs;
    const delayMs = Math.max(1, nextBoundaryMs - syncedNow);
    lastTickWallMs = nowFn();

    timeoutId = setTimeoutFn(() => {
      timeoutId = null;
      if (destroyed || subscribers.size === 0) return;

      const currentWall = nowFn();
      const elapsedWall = lastTickWallMs !== null ? currentWall - lastTickWallMs : delayMs;
      lastTickWallMs = currentWall;

      const jumped = elapsedWall - delayMs > SLEEP_JUMP_THRESHOLD_MS;
      const nowAfter = getNowMs();

      if (!jumped && nowAfter < nextBoundaryMs) {
        const remaining = Math.max(1, nextBoundaryMs - nowAfter);
        timeoutId = setTimeoutFn(() => {
          timeoutId = null;
          if (destroyed || subscribers.size === 0) return;
          lastTickWallMs = nowFn();
          notifySubscribers();
          scheduleNextTick();
        }, remaining);
        return;
      }

      notifySubscribers();
      scheduleNextTick();

      if (jumped) {
        void resync();
      }
    }, delayMs);
  };

  const applyServerNow = (serverEpochMs, clientReceiptMs = nowFn()) => {
    const serverMs = Number(serverEpochMs);
    const receiptMs = Number(clientReceiptMs);
    if (!Number.isFinite(serverMs) || !Number.isFinite(receiptMs)) return false;

    const nextOffset = Math.round(serverMs - receiptMs);
    const changed = nextOffset !== offsetMs || !synced;
    offsetMs = nextOffset;
    synced = true;

    if (changed) {
      snapshotCache.clear();
      notifySubscribers({ forceAll: true });
      if (subscribers.size > 0) {
        scheduleNextTick();
      }
    }
    return true;
  };

  const resync = async () => {
    if (destroyed || typeof fetchServerTime !== 'function') return null;
    if (inFlightResync) return inFlightResync;

    inFlightResync = (async () => {
      const t0 = nowFn();
      try {
        const raw = await fetchServerTime();
        const t1 = nowFn();
        const serverMs =
          typeof raw === 'number'
            ? raw
            : Number(raw?.epochMs ?? raw?.data?.epochMs);
        if (Number.isFinite(serverMs)) {
          const midpoint = Math.round((t0 + t1) / 2);
          applyServerNow(serverMs, midpoint);
          return offsetMs;
        }
      } catch {
        // Keep running smoothly on client clock offset if offline
      } finally {
        inFlightResync = null;
      }
      return null;
    })();

    return inFlightResync;
  };

  const handleWakeOrVisibility = () => {
    if (destroyed) return;
    lastTickWallMs = nowFn();
    snapshotCache.clear();
    notifySubscribers({ forceAll: true });
    if (subscribers.size > 0) {
      scheduleNextTick();
    }
    void resync();
  };

  const subscribe = (listener, intervalMs = 1000) => {
    if (typeof listener !== 'function' || destroyed) return () => {};
    const step = clampInterval(intervalMs);
    const sub = {
      listener,
      intervalMs: step,
      lastBucket: Math.floor(getNowMs() / step),
    };
    const prevMinStep = getActiveStepMs();
    subscribers.add(sub);
    if (subscribers.size === 1 || step < prevMinStep) {
      scheduleNextTick();
    }
    return () => {
      subscribers.delete(sub);
      if (subscribers.size === 0) {
        clearScheduledTimer();
        lastTickWallMs = null;
      } else if (sub.intervalMs <= getActiveStepMs()) {
        scheduleNextTick();
      }
    };
  };

  const stop = () => {
    clearScheduledTimer();
    lastTickWallMs = null;
    inFlightResync = null;
  };

  const destroy = () => {
    destroyed = true;
    stop();
    subscribers.clear();
    snapshotCache.clear();
  };

  return {
    subscribe,
    getSnapshot,
    getNowMs,
    getOffsetMs: () => offsetMs,
    isSynced: () => synced,
    getSubscriberCount: () => subscribers.size,
    hasActiveTimer: () => timeoutId !== null,
    applyServerNow,
    resync,
    handleWakeOrVisibility,
    stop,
    destroy,
  };
}
