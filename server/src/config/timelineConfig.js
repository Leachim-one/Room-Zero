/**
 * Body Forge v2 - Deterministic Timeline & Safety Configuration (BF-3)
 * Every threshold, benchmark, rate, and safety boundary lives here.
 */

export const TIMELINE_CONFIG = {
  // Weekly rate boundaries (in kg per week)
  RATES: {
    // Weight Loss (Strictly capped at ~1% of body weight per week)
    WEIGHT_LOSS: {
      FAST_MAX_PERCENT_BODYWEIGHT: 0.01, // Max 1.0% of total bodyweight / week
      SLOW_KG_PER_WEEK: 0.25,
      LIKELY_KG_PER_WEEK: 0.5,
      FAST_KG_PER_WEEK: 0.75, // Capped if 0.75 > 1% of body weight
    },
    // Hypertrophy / Muscle Gain (by training experience)
    MUSCLE_GAIN: {
      BEGINNER: {
        SLOW_KG_PER_WEEK: 0.15,
        LIKELY_KG_PER_WEEK: 0.25,
        FAST_KG_PER_WEEK: 0.35,
      },
      INTERMEDIATE: {
        SLOW_KG_PER_WEEK: 0.1,
        LIKELY_KG_PER_WEEK: 0.18,
        FAST_KG_PER_WEEK: 0.25,
      },
      ADVANCED: {
        SLOW_KG_PER_WEEK: 0.05,
        LIKELY_KG_PER_WEEK: 0.1,
        FAST_KG_PER_WEEK: 0.15,
      },
    },
    // Lean Bulk (Clean recomp with minimal fat accrual)
    LEAN_BULK: {
      SLOW_KG_PER_WEEK: 0.08,
      LIKELY_KG_PER_WEEK: 0.15,
      FAST_KG_PER_WEEK: 0.22,
    },
    // Skill / Calisthenics Tier Progression (weeks required per tier jump based on training days/wk)
    CALISTHENICS_TIER_WEEKS: {
      DAYS_1_TO_2: { slow: 16, likely: 14, fast: 12 },
      DAYS_3_TO_4: { slow: 12, likely: 10, fast: 8 },
      DAYS_5_PLUS: { slow: 10, likely: 8, fast: 6 },
    },
  },

  // Milestones interval (in weeks)
  MILESTONE_INTERVAL_WEEKS: 4,

  // Multi-year transformation boundary: split into phased chapters if timeline > 52 weeks
  MULTI_YEAR_THRESHOLD_WEEKS: 52,
  EXTENDED_STAGE_WEEKS: 104,

  // Safety boundaries & nutrition guardrails
  SAFETY: {
    MIN_HEALTHY_BMI: 18.5,
    MAX_HEALTHY_BMI: 35.0,
    // Absolute minimum caloric and protein floors
    CALORIE_FLOORS: {
      MALE: 1500,
      FEMALE: 1200,
      GENERAL: 1350,
    },
    PROTEIN_RANGES_G_PER_KG: {
      MIN: 1.4,
      OPTIMAL: 1.8,
      MAX: 2.2,
    },
    UNDERWEIGHT_MESSAGE:
      'Your target weight indicates a BMI below the standard healthy clinical threshold (< 18.5). We care about your health and longevity above all else: numeric weight loss targets are paused. Please consult a doctor or nutritionist before pursuing weight loss.',
  },

  // Goal descriptors and initial focus mappings
  GOALS: {
    bulk: {
      id: 'bulk',
      label: 'Bulk',
      subtitle: 'Maximize muscle mass and raw bodyweight power',
      focus: 'hypertrophy',
      recommendedDays: 4,
    },
    lean_bulk: {
      id: 'lean_bulk',
      label: 'Lean Bulk',
      subtitle: 'Controlled surplus prioritizing lean tissue with minimal fat accrual',
      focus: 'lean_mass',
      recommendedDays: 4,
    },
    lose_weight: {
      id: 'lose_weight',
      label: 'Lose Weight',
      subtitle: 'Steady fat reduction while preserving functional muscle density',
      focus: 'fat_loss',
      recommendedDays: 4,
    },
    improve_cardio: {
      id: 'improve_cardio',
      label: 'Improve Cardio & Endurance',
      subtitle: 'Enhance aerobic capacity, work stamina, and recovery kinetics',
      focus: 'conditioning',
      recommendedDays: 4,
    },
    strength_calisthenics: {
      id: 'strength_calisthenics',
      label: 'Strength & Calisthenics Skills',
      subtitle: 'Master advanced bodyweight levers, pushups, handstands, and pulls',
      focus: 'skills',
      recommendedDays: 4,
    },
    superhuman: {
      id: 'superhuman',
      label: 'Superhuman',
      subtitle: 'The White Room protocol: complete development of strength, endurance, power, mobility, and balance',
      focus: 'all_around',
      recommendedDays: 5,
    },
  },

  // Focus areas for body-map picker
  BODY_AREAS: [
    { id: 'chest', label: 'Chest', category: 'upper_push' },
    { id: 'shoulders', label: 'Shoulders', category: 'upper_push' },
    { id: 'arms', label: 'Arms (Triceps & Biceps)', category: 'arms' },
    { id: 'back', label: 'Back & Lats', category: 'upper_pull' },
    { id: 'abs', label: 'Abs & Core', category: 'core' },
    { id: 'legs', label: 'Legs & Quads', category: 'lower' },
    { id: 'glutes', label: 'Glutes & Hamstrings', category: 'lower' },
  ],

  // Joint & limitation body areas (used to filter out stressing exercises)
  LIMITATION_AREAS: [
    { id: 'wrists', label: 'Wrists' },
    { id: 'shoulders', label: 'Shoulders' },
    { id: 'elbows', label: 'Elbows' },
    { id: 'lower_back', label: 'Lower Back' },
    { id: 'knees', label: 'Knees' },
    { id: 'ankles', label: 'Ankles' },
    { id: 'neck', label: 'Neck' },
    { id: 'hips', label: 'Hips' },
  ],
};
