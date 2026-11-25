import { CS_CONFIG } from '../config/csConfig.js';

let clockOverride = null;

/**
 * Allows deterministic unit tests or frozen-clock E2E hooks to pin time cleanly.
 */
export function setClockOverride(value) {
  clockOverride = value || null;
}

export function resetClockOverride() {
  clockOverride = null;
}

export function getNowDate(explicitDate = null) {
  if (explicitDate instanceof Date && !Number.isNaN(explicitDate.getTime())) {
    return explicitDate;
  }
  if (typeof explicitDate === 'string' || typeof explicitDate === 'number') {
    const parsed = new Date(explicitDate);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (typeof clockOverride === 'function') {
    const d = new Date(clockOverride());
    if (!Number.isNaN(d.getTime())) return d;
  }
  if (clockOverride instanceof Date && !Number.isNaN(clockOverride.getTime())) {
    return new Date(clockOverride.getTime());
  }
  if (typeof clockOverride === 'string' || typeof clockOverride === 'number') {
    const parsed = new Date(clockOverride);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function sanitizeTimezone(tz = CS_CONFIG.DEFAULT_TZ) {
  const candidate = String(tz || CS_CONFIG.DEFAULT_TZ).trim() || CS_CONFIG.DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return CS_CONFIG.DEFAULT_TZ;
  }
}

export function formatLocalDateKey(dateInput = new Date(), timezone = CS_CONFIG.DEFAULT_TZ) {
  const dt = getNowDate(dateInput);
  const tz = sanitizeTimezone(timezone);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

export function formatLocalTimeHHMM(dateInput = new Date(), timezone = CS_CONFIG.DEFAULT_TZ) {
  const dt = getNowDate(dateInput);
  const tz = sanitizeTimezone(timezone);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}

/**
 * Authoritative server clock payload injected into every Mentor turn & get_now tool.
 */
export function getAuthoritativeNow(timezone = CS_CONFIG.DEFAULT_TZ, explicitDate = null) {
  const dt = getNowDate(explicitDate);
  const tz = sanitizeTimezone(timezone);
  const localDate = formatLocalDateKey(dt, tz);
  const localTimeHHMM = formatLocalTimeHHMM(dt, tz);

  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'long',
  }).format(dt);

  const localTime12h = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(dt);

  return {
    utcIso: dt.toISOString(),
    epochMs: dt.getTime(),
    timezone: tz,
    localDate,
    localTimeHHMM,
    localTime12h,
    weekday,
    formattedDate,
    formattedFull: `${localTimeHHMM} (${localTime12h}) · ${weekday}, ${formattedDate} [${tz}]`,
  };
}

/**
 * Returns integer calendar days (toDateKey - fromDateKey).
 */
export function calendarDayDiff(fromDateKey, toDateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromDateKey || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toDateKey || ''))) {
    return 0;
  }
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function addDaysToLocalDate(dateKey, deltaDays = 0) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) {
    return formatLocalDateKey(new Date());
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + Number(deltaDays || 0) * 86400000).toISOString().slice(0, 10);
}
