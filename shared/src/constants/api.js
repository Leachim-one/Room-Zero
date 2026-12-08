export const DEFAULT_CHANNEL_PREFS = Object.freeze({
  training: 'both',
  calendar: 'both',
  prayer: 'both',
  birthdays: 'both',
  motivation: 'telegram',
  chess: 'telegram',
  treasury: 'both',
  languages: 'both',
  csTrack: 'both',
});

export const PUSH_TYPE_KEYS = Object.freeze(Object.keys(DEFAULT_CHANNEL_PREFS));

export const ANDROID_NOTIFICATION_CHANNELS = Object.freeze([
  { id: 'training', name: 'Training & Body Forge', importance: 'HIGH' },
  { id: 'calendar', name: 'Calendar & Birthdays', importance: 'HIGH' },
  { id: 'prayer', name: 'Prayer & Rosary', importance: 'HIGH' },
  { id: 'reminders', name: 'General Reminders', importance: 'DEFAULT' },
  { id: 'motivation', name: 'Motivation & Reflection', importance: 'LOW' },
]);

export const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
export const OSM_ATTRIBUTION = '© OpenStreetMap contributors, © OpenMapTiles';

export const SYNC_COLLECTIONS = Object.freeze([
  'dayLogs',
  'workouts',
  'cardioRuns',
  'calendarEvents',
  'treasuryTransactions',
  'treasuryGoals',
  'treasuryBudgets',
  'whyAnchors',
]);
