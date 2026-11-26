/**
 * Room Zero — Unified Telegram Notification & Coaching Configuration
 *
 * Single editable source of truth for timeline slots, timezone, weekly Body Forge mapping,
 * NORTH_STAR push-up standard, rolling 7-day Chess rule, quiet hours, Rosary & Parish events.
 */

export const NORTH_STAR = Object.freeze({
  reps_per_round: 100,
  round_time_limit_s: 60,
  rest_between_rounds_s: 60,
  rest_tolerance_s: 15,
  rounds: 10,
  total_reps: 1000,
  rep_standard: 'full range of motion, body in a straight line, arms fully extended at the top',
});

export const TELEGRAM_COACHING_CONFIG = {
  TIMEZONE: 'Africa/Porto-Novo', // UTC+1, explicit IANA timezone (no DST)
  USER_NAME: 'Oji Michael',

  QUIET_HOURS: {
    start: '23:00',
    end: '06:00',
  },

  DAILY_BUDGET: 20,
  GRACE_WINDOW_MINUTES: 180, // 3h restart-safe catch-up window (labelled "(late)")
  VARIANT_NO_REPEAT_DAYS: 14,
  TIMED_EVENT_LEAD_MINUTES: [60, 15],

  // Priority order when trimming to DAILY_BUDGET (lower index = higher priority)
  PRIORITY_GROUPS: [
    'events',     // calendar soon + next-day notices
    'birthdays',  // birthday tomorrow / today
    'prayer',     // evening prayer + rosary mystery
    'training',   // training today, rest day, workout nudges, daily challenge, benchmark, milestones
    'cs',         // CS Track daily reminders
    'languages',  // Languages daily reminders
    'chess',      // Chess AT_RISK / BEHIND rolling-window nudges
    'motivation', // motivational / weekly summary
  ],

  NORTH_STAR,
  NORTH_STAR_STAGES: {
    paceMilestones: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    enduranceMilestones: [2, 4, 6, 8, 10],
    benchmarkIntervalDays: 14,
  },

  // Weekly session-type template ONLY — actual exercises come dynamically from active Body Forge program at user level
  WEEKLY_TRAINING_TEMPLATE: {
    1: { dayName: 'Monday', dayType: 'upper', label: 'Upper', isRest: false },
    2: { dayName: 'Tuesday', dayType: 'lower_core', label: 'Lower+Core', isRest: false },
    3: { dayName: 'Wednesday', dayType: 'cardio_mobility', label: 'Cardio+Mobility', isRest: false },
    4: { dayName: 'Thursday', dayType: 'upper', label: 'Upper', isRest: false },
    5: { dayName: 'Friday', dayType: 'lower_core', label: 'Lower+Core', isRest: false },
    6: { dayName: 'Saturday', dayType: 'active', label: 'Active', isRest: false },
    0: { dayName: 'Sunday', dayType: 'rest', label: 'Rest', isRest: true },
  },

  CHESS_RULE: {
    windowDays: 7,
    requiredDistinctDays: 5,
    warmupAssumePlayed: true,
    chessFunNudgeWhenCompliant: false,
    backfillMaxHours: 48,
  },

  ROSARY: {
    seasonalSundayOverride: false, // When true: Joyful on Advent/Christmas Sundays, Sorrowful on Lent Sundays
  },

  CUSTOM_PARISH_EVENTS: [
    // Example: { observanceKey: 'parish_retreat', title: 'Parish Feast Day', date: '2026-12-08', note: 'Parish observance.' }
  ],

  // Daily schedule (local Africa/Porto-Novo HH:MM)
  TIMELINE: [
    { slot: '06:30', timeHHMM: '06:30', type: 'MORNING_GREETING', priorityGroup: 'training', deepLinkPath: '/dashboard' },
    { slot: '07:30', timeHHMM: '07:30', type: 'TRAINING_OR_REST', priorityGroup: 'training', deepLinkPath: '/bodyweight/workout' },
    { slot: '10:30', timeHHMM: '10:30', type: 'TRAINING_NUDGE_1', priorityGroup: 'training', deepLinkPath: '/bodyweight/workout' },
    { slot: '12:00', timeHHMM: '12:00', type: 'CS_TRACK', priorityGroup: 'cs', deepLinkPath: '/cs' },
    { slot: '13:00', timeHHMM: '13:00', type: 'LANGUAGES', priorityGroup: 'languages', deepLinkPath: '/languages' },
    { slot: '15:00', timeHHMM: '15:00', type: 'DAILY_CHALLENGE', priorityGroup: 'training', deepLinkPath: '/bodyweight/workout' },
    { slot: '16:00', timeHHMM: '16:00', type: 'CHESS_1', priorityGroup: 'chess', deepLinkPath: '/chess' },
    { slot: '17:00', timeHHMM: '17:00', type: 'TRAINING_NUDGE_2', priorityGroup: 'training', deepLinkPath: '/bodyweight/workout' },
    { slot: '18:30_cs', timeHHMM: '18:30', type: 'CS_TRACK_2', priorityGroup: 'cs', deepLinkPath: '/cs' },
    { slot: '18:30_lang', timeHHMM: '18:30', type: 'LANGUAGES_2', priorityGroup: 'languages', deepLinkPath: '/languages' },
    { slot: '19:00', timeHHMM: '19:00', type: 'TOMORROW_NOTICES', priorityGroup: 'events', deepLinkPath: '/calendar' },
    { slot: '19:30', timeHHMM: '19:30', type: 'CHESS_2', priorityGroup: 'chess', deepLinkPath: '/chess' },
    { slot: '20:00_sun', timeHHMM: '20:00', type: 'WEEKLY_SUMMARY', weekdayOnly: 0, priorityGroup: 'motivation', deepLinkPath: '/dashboard' },
    { slot: '20:30', timeHHMM: '20:30', type: 'TRAINING_NUDGE_3', priorityGroup: 'training', deepLinkPath: '/bodyweight/workout' },
    { slot: '21:00', timeHHMM: '21:00', type: 'CHESS_3', priorityGroup: 'chess', deepLinkPath: '/chess' },
    { slot: '21:45', timeHHMM: '21:45', type: 'BEDTIME_REMINDER', priorityGroup: 'prayer', deepLinkPath: '/settings' },
    { slot: '22:15', timeHHMM: '22:15', type: 'GOODNIGHT', priorityGroup: 'prayer', deepLinkPath: '/dashboard' },
    { slot: '22:20', timeHHMM: '22:20', type: 'PRAYER_ROSARY', priorityGroup: 'prayer', deepLinkPath: '/dashboard' },
  ],
};

export function resolvePriorityWeight(priorityGroup = 'motivation', subType = '') {
  const idx = TELEGRAM_COACHING_CONFIG.PRIORITY_GROUPS.indexOf(priorityGroup);
  const base = idx >= 0 ? idx * 10 : 80;
  if (subType === 'BIRTHDAY') return 11;
  if (subType === 'CALENDAR_SOON') return 1;
  if (subType === 'CATHOLIC_EVENT') return 5;
  if (subType === 'PRAYER_ROSARY') return 20;
  if (subType === 'MOTIVATION') return 75;
  return base;
}
