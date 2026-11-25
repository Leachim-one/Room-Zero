/**
 * Crucible Pressure Index Configuration (Phase A7 / M14).
 * Weights sum to 1.00 across all modules and renormalize automatically when toggleable modules are disabled.
 */

export const CRUCIBLE_MODULE_DEFINITIONS = Object.freeze([
  {
    key: 'cs',
    featureId: null, // core non-toggleable
    label: 'CS Track',
    baseWeight: 0.28,
    accentColor: 'sky',
    description: 'Stage pace vs plan, overdue stages, test revisions, and study hours.',
  },
  {
    key: 'drills',
    featureId: 'drills',
    label: 'Cognitive Drills',
    baseWeight: 0.16,
    accentColor: 'amber',
    description: 'Adaptive clock tightness (pressure vs 100% baseline) and drill frequency.',
  },
  {
    key: 'languages',
    featureId: 'languages',
    label: 'Languages',
    baseWeight: 0.16,
    accentColor: 'indigo',
    description: 'French/English/Igbo clock tightness, missed SRS words, and narration load.',
  },
  {
    key: 'bodyweight',
    featureId: 'bodyweight',
    label: 'Body Forge',
    baseWeight: 0.16,
    accentColor: 'orange',
    description: 'Weekly workout session volume, hypertrophy/cardio effort, and recovery load.',
  },
  {
    key: 'chess',
    featureId: 'chess',
    label: 'Chess Lab',
    baseWeight: 0.12,
    accentColor: 'emerald',
    description: 'Matches played, tactical puzzle cadence, and rating push.',
  },
  {
    key: 'calendar',
    featureId: null, // core non-toggleable
    label: 'Calendar Load',
    baseWeight: 0.12,
    accentColor: 'rose',
    description: 'Upcoming events in the next 72 hours and scheduled commitments.',
  },
]);

export const CRUCIBLE_PRESSURE_BANDS = Object.freeze([
  {
    key: 'underloaded',
    label: 'Underloaded',
    min: 0,
    max: 34,
    tone: 'sky',
    advice: 'Light load today. Good room to complete one solid focused block or clear a pending habit.',
  },
  {
    key: 'balanced',
    label: 'Balanced',
    min: 35,
    max: 64,
    tone: 'emerald',
    advice: 'Healthy sweet spot. Steady challenge matches your current capacity — stay consistent.',
  },
  {
    key: 'high',
    label: 'High',
    min: 65,
    max: 82,
    tone: 'amber',
    advice: 'You are carrying a strong push across modules. Keep breaks honest and protect >=7h sleep.',
  },
  {
    key: 'overload',
    label: 'Overload',
    min: 83,
    max: 100,
    tone: 'rose',
    advice: 'System load is peaking. Trim optional extras, finish only #1 core priority, and prioritize rest.',
  },
]);

export const CRUCIBLE_RECOVERY_RULES = Object.freeze({
  minHealthySleepHours: 7,
  highSorenessThreshold: 7,
  lowMoodKeywords: ['exhausted', 'hopeless', 'overwhelmed', 'drained', 'burnt out', 'burnout', 'low', 'sad', 'sick'],
  guardrailAdvice:
    'Recovery signal active (low sleep, soreness, or fatigue logged) — do NOT add extra pressure today. Keep effort gentle and protect >=7h sleep tonight.',
});
