/**
 * Room Zero - Centralized Engine & Rules Configuration
 * All tunable parameters, thresholds, unlock schedules, and constants live here.
 */

export const ENGINE_CONFIG = {
  // Time scale & adaptation multipliers
  ADAPTATION: {
    MIN_TIME_SCALE: 0.5,
    MAX_TIME_SCALE: 1.2,
    INITIAL_TIME_SCALE: 1.0,
    INITIAL_LEVEL: 1,
    BASELINE_TIME_PRESSURE_PCT: 100,
    MAX_TIME_PRESSURE_PCT: 200,

    // Accuracy thresholds
    ACCURACY_THRESHOLD_UP: 0.9,
    ACCURACY_THRESHOLD_HOLD_TIGHT: 0.8,
    ACCURACY_THRESHOLD_DOWN: 0.55,

    // Time scale multipliers
    TS_FACTOR_UP: 0.95,
    TS_FACTOR_HOLD_TIGHT: 0.92,
    TS_FACTOR_DOWN: 1.08,
    TS_FACTOR_HOLD: 1.03,

    // Target average threshold multiplier (60% of question time limit)
    TARGET_AVG_RATIO: 0.6,
  },

  // CS Track & Daily Quota
  CS: {
    INITIAL_DAILY_QUOTA: 2,
    MIN_DAILY_QUOTA: 1,
    STREAK_FOR_INCREASE: 3,
    QUOTA_INCREASE_STEP: 1,
    QUOTA_DECREASE_STEP: 1,
  },

  // Mental Maths Track Config
  MATHS: {
    QUESTIONS_PER_SESSION: 10,
    BASE_SECONDS_BY_LEVEL: {
      1: 6,
      2: 6,
      3: 8,
      4: 10,
      5: 10,
      6: 12,
      7: 18,
      8: 15,
      9: 30,
      10: 45,
    },
    LEVEL_TABLE: {
      1: { aMin: 10, aMax: 99, op: '+', bMin: 10, bMax: 99 },
      2: { aMin: 10, aMax: 99, op: '-', bMin: 10, bMax: 99 },
      3: { aMin: 11, aMax: 99, op: '*', bMin: 2, bMax: 9 },
      4: { aMin: 100, aMax: 999, op: '+', bMin: 10, bMax: 99 },
      5: { aMin: 100, aMax: 999, op: '-', bMin: 100, bMax: 999 },
      6: { aMin: 12, aMax: 99, op: '*', bMin: 11, bMax: 19 },
      7: { aMin: 10, aMax: 99, op: '*', bMin: 10, bMax: 99 },
      8: { aMin: 100, aMax: 999, op: '*', bMin: 2, bMax: 9 },
      9: { aMin: 100, aMax: 999, op: '*', bMin: 11, bMax: 99 },
      10: { aMin: 100, aMax: 999, op: '*', bMin: 100, bMax: 999 },
    },
  },

  // French Spelling Track Config
  FRENCH_SPELLING: {
    STARTING_LEVEL: 2,
    WORDS_PER_SESSION: 8,
    MAX_RECYCLED_MISSES: 3,
    BASE_TIME_OFFSET: 12,
    TIME_PER_LETTER: 1.2,
  },

  // French Writing Track Config
  FRENCH_WRITING: {
    LEVELS: {
      1: {
        minWords: 15,
        requiredWords: [],
        tenseKey: 'present',
        tenseLabel: 'Présent de l’indicatif',
        tenseHintEn: 'Narrate your current day using the present tense (e.g., je travaille, je vais).',
      },
      2: {
        minWords: 50,
        requiredWords: [],
        tenseKey: 'passe_compose',
        tenseLabel: 'Passé composé',
        tenseHintEn: 'Narrate completed events from today or yesterday using passé composé (avoir/être + past participle).',
      },
      3: {
        minWords: 120,
        requiredWords: ['parce que', 'apprends'],
        tenseKey: 'imparfait_passe_compose',
        tenseLabel: 'Imparfait + Passé composé',
        tenseHintEn: 'Combine scene-setting descriptions in imparfait with specific actions in passé composé.',
      },
      4: {
        minWords: 250,
        requiredWords: [],
        tenseKey: 'passe_present_futur',
        tenseLabel: 'Passé, Présent + Futur simple',
        tenseHintEn: 'Connect what happened today/yesterday, current reflections, and clear next plans in futur simple.',
      },
      5: {
        minWords: 400,
        requiredWords: [],
        tenseKey: 'conditionnel_subjonctif',
        tenseLabel: 'Conditionnel + Subjonctif',
        tenseHintEn: 'Weave nuanced reflection across tenses, including conditionnel and subjonctif clauses.',
      },
    },
    DETERMINISTIC_WEIGHT: 0.5,
    AI_WEIGHT: 0.5,
    TARGET_SECONDS_PER_WORD: 6,
    CHECK_WEIGHTS: {
      WORD_COUNT: 0.25,
      REQUIRED_WORDS: 0.25,
      CAPITALIZATION: 0.25,
      PUNCTUATION: 0.25,
    },
  },

  // Track Unlock Schedule (Days since user signup, 1-indexed)
  UNLOCK_SCHEDULE: {
    1: ['cs', 'maths', 'working_memory', 'logic', 'processing_speed', 'english_spelling', 'bodyweight'],
    4: ['french_spelling'],
    8: ['chess'],
    11: ['french_writing'],
    15: ['biology'],
  },

  // Safety & Ethical Hard Limits enforced by both instructors
  SAFETY_LIMITS: {
    MIN_SLEEP_HOURS: 7,
    DISALLOW_PAIN_OR_DIZZINESS_PUSH: true,
    FORBIDDEN_MEAL_SKIPPING: true,
    SACRED_DOWNTIME: ['Sunday rest', 'Girlfriend time'],
  },
};
