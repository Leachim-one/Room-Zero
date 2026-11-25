/**
 * Program Generator & Auto-Difficulty Configuration (BF-5)
 * All thresholds, benchmarks, rest limits, coverage requirements, and voice matrices live here.
 */

export const PROGRAM_CONFIG = {
  // Volume Scaling & Adaptation Safety
  VOLUME_GROWTH_WEEKLY_CAP_PERCENT: 10, // Max 10% volume growth per week
  VOLUME_SCALE_MIN: 0.75,
  VOLUME_SCALE_MAX: 1.8,
  VOLUME_STEP_UP: 0.05, // 5% step up when targets hit
  VOLUME_STEP_DOWN: 0.05, // 5% step down on fatigue or high exertion
  DELOAD_VOLUME_REDUCTION_PERCENT: 15, // 15% reduction for deload week
  DELOAD_CADENCE_SESSIONS: 16, // Lighter week every 16 sessions (~4th week)
  HIGH_EXERTION_RPE_THRESHOLD: 9.5, // Triggers deload / volume ease

  // Consistency Scoring (Planned vs Completed over 3-4 weeks)
  CONSISTENCY: {
    HIGH_THRESHOLD_PERCENT: 80, // >= 80% consistency eligible for overload
    MIN_CONSECUTIVE_WEEKS: 2,
    MAX_RPE_FOR_OVERLOAD: 7, // Must have reserve (RPE <= 7) to overload
    MISSED_SESSIONS_HOLD_THRESHOLD: 3, // >= 3 missed sessions holds or eases volume
  },

  // Rest Times by Exercise Movement Category (in seconds)
  REST_TIMES_SEC: {
    compound_push: 90,
    compound_pull: 90,
    legs_compound: 90,
    shoulders_overhead: 75,
    core_isometric: 60,
    core_dynamic: 60,
    isolation_arms: 60,
    conditioning: 45,
    mobility: 30,
    default: 60,
  },

  // Tempo Presets (Eccentric - Isometric - Concentric - Reset)
  TEMPO_PRESETS: {
    standard: '2-0-2-0',
    hypertrophy: '3-1-2-0',
    isometric_hold: 'Hold 30-45s',
    explosive_conditioning: '1-0-1-0',
    skill_stability: '3-1-1-1',
  },

  // Weekly Muscle Group Coverage Requirements (number of weekly working sets)
  MUSCLE_COVERAGE: {
    OPTIMAL_MIN_SETS: 6,
    ADEQUATE_MIN_SETS: 3, // Below this is flagged as 'neglected'
    MIN_WEEKLY_FREQUENCY_PER_GROUP: 2, // Every major muscle group trained >= 2x/week
    TRACKED_GROUPS: [
      'chest',
      'back',
      'shoulders',
      'biceps',
      'triceps',
      'legs',
      'glutes',
      'abs',
      'conditioning',
      'mobility',
    ],
  },

  // Comprehensive 8-Joint Contraindication Matrix (never train through pain)
  INJURY_CONTRAINDICATIONS: {
    wrists: ['diamond_pushup', 'pseudo_planche_pushup', 'pseudo_planche_lean_hold', 'tiger_bend_pushup', 'wall_handstand_pushup', 'freestanding_handstand_hold', 'handstand_shoulder_taps', 'wall_walks', 'bench_dips'],
    shoulders: ['pike_pushup', 'elevated_pike_pushup', 'decline_pike_pushup', 'wall_handstand_pushup', 'freestanding_handstand_hold', 'handstand_shoulder_taps', 'wall_walks', 'bench_dips', 'wide_pushup', 'dive_bomber_pushup'],
    elbows: ['one_arm_pushup', 'tiger_bend_pushup', 'bodyweight_triceps_extension', 'diamond_pushup', 'chin_up_strict', 'archer_pull_up'],
    lower_back: ['superman_hold', 'single_leg_rdl', 'good_morning_bodyweight', 'dragon_flag_negatives', 'v_up', 'burpee_broad_jump'],
    knees: ['pistol_squat_progression', 'cossack_squat', 'jump_squat', 'split_squat_jump', 'bulgarian_split_squat', 'shrimp_squat', 'sissy_squat'],
    ankles: ['jump_squat', 'split_squat_jump', 'burpee_broad_jump', 'high_knees_sprint', 'mountain_climber_fast', 'calf_raise_single_leg'],
    neck: ['wall_handstand_pushup', 'freestanding_handstand_hold', 'pike_pushup', 'decline_pike_pushup'],
    hips: ['cossack_squat', 'pistol_squat_progression', 'hanging_knee_raise', 'v_up', 'fire_hydrants', 'curtsy_lunge'],
  },

  // Full-Body / Hybrid >=2x/Week Slot Blueprint (Preserves Mon/Wed/Fri 30-35m Internship + Sun Rest)
  FULL_BODY_DAY_SLOTS: {
    1: ['chest', 'triceps', 'shoulders', 'abs'], // Monday (Internship 30m: Push + Triceps + Delts + Core)
    2: ['back', 'biceps', 'legs', 'glutes'], // Tuesday (Deep 45m: Pull + Biceps + Quads + Glutes)
    3: ['shoulders', 'chest', 'triceps', 'legs'], // Wednesday (Internship 35m: V-Taper Delts + Upper Chest + Triceps + Legs)
    4: ['back', 'biceps', 'glutes', 'abs'], // Thursday (Deep 45m: Lat Width + Biceps + Posterior Hinge + Core)
    5: ['chest', 'shoulders', 'triceps', 'biceps'], // Friday (Internship 30m: Upper Aesthetic Density — Chest/Shoulders/Arms)
    6: ['conditioning', 'legs', 'glutes', 'abs'], // Saturday (40m: Athletic Conditioning + Lower & Core Definition)
    0: [], // Sunday (Mandatory Active Rest & Mobility)
  },

  // Goal-Specific Conditioning & Mobility Blocks Blueprint
  GOAL_BLUEPRINTS: {
    bulk: {
      cardioIntensity: 'low',
      cardioDurationMin: 10,
      cardioSessionsPerWeek: 1,
      conditioningFocus: 'Light aerobic flush & active recovery',
      mobilityDailyMin: 10,
      volumeMultiplier: 1.15,
      description: 'Caloric surplus priority: maximal mechanical tension with minimized aerobic depletion.',
    },
    lean_bulk: {
      cardioIntensity: 'moderate',
      cardioDurationMin: 15,
      cardioSessionsPerWeek: 2,
      conditioningFocus: 'Targeted interval flush maintaining metabolic flexibility',
      mobilityDailyMin: 12,
      volumeMultiplier: 1.05,
      description: 'Controlled hypertrophy balance: high calisthenic volume with lean conditioning intervals.',
    },
    lose_weight: {
      cardioIntensity: 'high',
      cardioDurationMin: 20,
      cardioSessionsPerWeek: 3,
      conditioningFocus: 'High-density calisthenic circuits and interval endurance',
      mobilityDailyMin: 15,
      volumeMultiplier: 0.95,
      description: 'Conditioning overload: preserving motor unit recruitment while amplifying caloric expenditure.',
    },
    improve_cardio: {
      cardioIntensity: 'high',
      cardioDurationMin: 25,
      cardioSessionsPerWeek: 4,
      conditioningFocus: 'Aerobic threshold work, continuous burpee sets, and interval pacing',
      mobilityDailyMin: 15,
      volumeMultiplier: 0.9,
      description: 'Endurance capacity focus: stamina, VO2 resilience, and swift lactate clearance.',
    },
    strength_calisthenics: {
      cardioIntensity: 'low',
      cardioDurationMin: 10,
      cardioSessionsPerWeek: 1,
      conditioningFocus: 'Neuromuscular tendon conditioning and wrist / shoulder prehab',
      mobilityDailyMin: 20,
      volumeMultiplier: 1.1,
      description: 'Gymnastic mastery: progressive leverage scaling, hollow tension, and pure strength expression.',
    },
    superhuman: {
      cardioIntensity: 'moderate_high',
      cardioDurationMin: 18,
      cardioSessionsPerWeek: 3,
      conditioningFocus: 'White Room unified athletic matrix: strength, explosive power, stamina, and agility',
      mobilityDailyMin: 15,
      volumeMultiplier: 1.0,
      description: 'The Crucible way: uncompromising hybrid physical readiness across all movement planes.',
    },
  },

  // Weekly Review Voice Tone Lines
  INSTRUCTOR_REVIEW_VOICES: {
    mentor: {
      consistent: 'Solid consistency across the internship split. Small, disciplined repetitions compound into unbreakable movement capacity. Keep showing up 1% better.',
      deload: 'Deload week activated. True athletic maturity knows when to ease tension so tendons and the central nervous system rebuild stronger. Honor the recovery.',
      progression: 'Your biomechanics adapted smoothly to the baseline demands. We are nudging the leverage forward. Precision over ego.',
      pain_caution: 'We observed discomfort in recent sessions. The Crucible programs around your long-term durability, never through pain. Rest, breathe, and let the tissues heal.',
    },
    drillInstructor: {
      consistent: 'Cadence maintained. You showed up, locked in, and executed the targets. We maintain standard. No slack.',
      deload: 'Deload protocol ordered. Rest with the same discipline you bring to your reps. Prepare your mind for the next cycle.',
      progression: 'Leverage graduated. You earned the progression chain advance. Tighten your core and own every single millimeter.',
      silent: null, // Drill instructor stays completely silent when pain, distress, or low check-ins occur
    },
  },
};
