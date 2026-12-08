import {
  DEFAULT_TIMEZONE,
  sanitizeTimezone,
  getLocalDateKey,
  getLocalTimeHHMM,
  shiftDateKey,
  isWithinQuietHours,
  formatDurationSec,
} from '@room-zero/shared';

export {
  DEFAULT_TIMEZONE,
  sanitizeTimezone,
  getLocalDateKey,
  getLocalTimeHHMM,
  shiftDateKey,
  isWithinQuietHours,
  formatDurationSec,
};

export function todayLocalDateKey(timezone = DEFAULT_TIMEZONE, now = new Date()): string {
  return getLocalDateKey(now, sanitizeTimezone(timezone));
}
