/**
 * Unified Calisthenics Progression DAG & Movement Ladders (R4 SSoT)
 *
 * Maps 7 fundamental calisthenic movement patterns from Novice (Level 1) to Elite,
 * enforces intra-ladder & cross-pattern DAG prerequisites, minimum exposure/time gates,
 * and links all 69 Body Forge catalogue exercises so zero exercises are orphaned.
 */

export const PROGRESSION_GATES = {
  MIN_WEEKS_ON_RUNG: 2,
  MIN_VERIFIED_EXPOSURES: 4,
  MAX_WEEKLY_VOLUME_GROWTH_PCT: 10,
  DELOAD_INTERVAL_WEEKS: 4,
  DELOAD_VOLUME_MULTIPLIER: 0.85,
  HIGH_FATIGUE_RPE: 9.5,
  STRUGGLE_REGRESSION_THRESHOLD: 2,
};

export const MOVEMENT_LADDERS = {
  horizontal_push: {
    patternId: 'horizontal_push',
    name: 'Horizontal Push',
    description: 'Pectoral, anterior deltoid, and triceps pressing mechanics.',
    muscleGroups: ['chest', 'triceps', 'shoulders'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'wall_pushup',
        name: 'Wall Push-Up',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'beginner',
        exerciseKey: 'incline_pushup',
        name: 'Incline Push-Up',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'horizontal_push', level: 1, exerciseKey: 'wall_pushup', label: 'Wall Push-Up Mastery' }],
      },
      {
        level: 3,
        tier: 'beginner',
        exerciseKey: 'knee_pushup',
        name: 'Knee Push-Up',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'horizontal_push', level: 2, exerciseKey: 'incline_pushup', label: 'Incline Push-Up Mastery' }],
      },
      {
        level: 4,
        tier: 'intermediate',
        exerciseKey: 'standard_pushup',
        name: 'Standard Push-Up',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'horizontal_push', level: 3, exerciseKey: 'knee_pushup', label: 'Knee Push-Up Mastery' },
          { patternId: 'anterior_core', level: 1, exerciseKey: 'plank_hold', label: 'Plank Trunk Bracing (Core Lv 1)' },
        ],
      },
      {
        level: 5,
        tier: 'intermediate',
        exerciseKey: 'diamond_pushup',
        name: 'Diamond Push-Up',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 12,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'horizontal_push', level: 4, exerciseKey: 'standard_pushup', label: 'Standard Push-Up Mastery' }],
      },
      {
        level: 6,
        tier: 'advanced',
        exerciseKey: 'archer_pushup',
        name: 'Archer Push-Up',
        targetSets: 3,
        entryReps: 5,
        masteryReps: 10,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'horizontal_push', level: 5, exerciseKey: 'diamond_pushup', label: 'Diamond Push-Up Mastery' },
          { patternId: 'anterior_core', level: 3, exerciseKey: 'bench_seated_knee_tuck', label: 'Core Compression Lv 3' },
        ],
      },
      {
        level: 7,
        tier: 'advanced',
        exerciseKey: 'pseudo_planche_pushup',
        name: 'Pseudo Planche Push-Up',
        targetSets: 3,
        entryReps: 5,
        masteryReps: 10,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'horizontal_push', level: 6, exerciseKey: 'archer_pushup', label: 'Archer Push-Up Mastery' },
          { patternId: 'anterior_core', level: 4, exerciseKey: 'lying_leg_raise', label: 'Core Control Lv 4' },
        ],
      },
      {
        level: 8,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'one_arm_pushup',
        name: 'One-Arm Push-Up',
        targetSets: 3,
        entryReps: 3,
        masteryReps: 8,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'horizontal_push', level: 7, exerciseKey: 'pseudo_planche_pushup', label: 'Pseudo Planche Push-Up Mastery' },
          { patternId: 'anterior_core', level: 5, exerciseKey: 'hollow_body_hold', label: 'Hollow Body Anti-Rotation (Core Lv 5)' },
        ],
      },
    ],
  },

  vertical_push: {
    patternId: 'vertical_push',
    name: 'Vertical Push',
    description: 'Shoulder stability, overhead pressing mechanics, and handstands.',
    muscleGroups: ['shoulders', 'triceps'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'pike_pushup',
        name: 'Floor Pike Push-Up',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 12,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'intermediate',
        exerciseKey: 'elevated_pike_pushup',
        name: 'Elevated Pike Push-Up',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 9,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_push', level: 1, exerciseKey: 'pike_pushup', label: 'Floor Pike Push-Up Mastery' },
          { patternId: 'horizontal_push', level: 3, exerciseKey: 'knee_pushup', label: 'Pressing Base (H-Push Lv 3)' },
        ],
      },
      {
        level: 3,
        tier: 'advanced',
        exerciseKey: 'wall_handstand_hold',
        name: 'Wall Handstand Hold',
        targetSets: 3,
        isIsometric: true,
        entryHoldSec: 15,
        masteryHoldSec: 25,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_push', level: 2, exerciseKey: 'elevated_pike_pushup', label: 'Elevated Pike Push-Up Mastery' },
          { patternId: 'anterior_core', level: 3, exerciseKey: 'bench_seated_knee_tuck', label: 'Overhead Hollow Line (Core Lv 3)' },
        ],
      },
      {
        level: 4,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'wall_handstand_pushup',
        name: 'Wall Handstand Push-Up',
        targetSets: 3,
        entryReps: 3,
        masteryReps: 8,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_push', level: 3, exerciseKey: 'wall_handstand_hold', label: 'Wall Handstand Hold Mastery' },
          { patternId: 'anterior_core', level: 4, exerciseKey: 'lying_leg_raise', label: 'Core Stability Lv 4' },
        ],
      },
      {
        level: 5,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'freestanding_handstand_hold',
        name: 'Freestanding Handstand Hold',
        targetSets: 3,
        isIsometric: true,
        entryHoldSec: 10,
        masteryHoldSec: 30,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_push', level: 4, exerciseKey: 'wall_handstand_pushup', label: 'Wall Handstand Push-Up Mastery' },
          { patternId: 'anterior_core', level: 5, exerciseKey: 'hollow_body_hold', label: 'Hollow Body Line Control (Core Lv 5)' },
        ],
      },
    ],
  },

  horizontal_pull: {
    patternId: 'horizontal_pull',
    name: 'Horizontal Pull',
    description: 'Rhomboid, middle trap, rear delt, and horizontal rowing.',
    muscleGroups: ['back', 'biceps'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'doorframe_row',
        name: 'Doorframe Row',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'intermediate',
        exerciseKey: 'towel_door_row',
        name: 'Towel Door Row',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'horizontal_pull', level: 1, exerciseKey: 'doorframe_row', label: 'Doorframe Row Mastery' }],
      },
      {
        level: 3,
        tier: 'intermediate',
        exerciseKey: 'table_inverted_row',
        name: 'Table Inverted Row',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 12,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'horizontal_pull', level: 2, exerciseKey: 'towel_door_row', label: 'Towel Door Row Mastery' }],
      },
      {
        level: 4,
        tier: 'advanced',
        isEliteTarget: true,
        exerciseKey: 'supinated_inverted_row_elevated',
        name: 'Feet-Elevated Inverted Row',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 12,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'horizontal_pull', level: 3, exerciseKey: 'table_inverted_row', label: 'Table Inverted Row Mastery' },
          { patternId: 'anterior_core', level: 3, exerciseKey: 'bench_seated_knee_tuck', label: 'Rigid Plank Line (Core Lv 3)' },
        ],
      },
    ],
  },

  vertical_pull: {
    patternId: 'vertical_pull',
    name: 'Vertical Pull',
    description: 'Latissimus dorsi, teres major, and elbow flexor pulling.',
    muscleGroups: ['back', 'biceps'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'doorframe_row_curl',
        name: 'Doorframe Row-to-Curl',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 15,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'intermediate',
        exerciseKey: 'chinup_negatives',
        name: 'Eccentric Chin-Up Negatives',
        targetSets: 3,
        entryReps: 5,
        masteryReps: 10,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_pull', level: 1, exerciseKey: 'doorframe_row_curl', label: 'Doorframe Row-to-Curl Mastery' },
          { patternId: 'horizontal_pull', level: 2, exerciseKey: 'towel_door_row', label: 'Scapular Pulling Base (H-Pull Lv 2)' },
        ],
      },
      {
        level: 3,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'chin_up_strict',
        name: 'Strict Bodyweight Chin-Up',
        targetSets: 3,
        entryReps: 3,
        masteryReps: 10,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'vertical_pull', level: 2, exerciseKey: 'chinup_negatives', label: 'Chin-Up Negatives Mastery' },
          { patternId: 'horizontal_pull', level: 3, exerciseKey: 'table_inverted_row', label: 'Inverted Row Pulling Base (H-Pull Lv 3)' },
        ],
      },
    ],
  },

  squat_single_leg: {
    patternId: 'squat_single_leg',
    name: 'Squat & Single-Leg',
    description: 'Quadriceps, knee tracking, and pistol squat progression.',
    muscleGroups: ['legs'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'bodyweight_squat',
        name: 'Bodyweight Air Squat',
        targetSets: 3,
        entryReps: 12,
        masteryReps: 18,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'beginner',
        exerciseKey: 'reverse_lunge',
        name: 'Reverse Lunge',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 12,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'squat_single_leg', level: 1, exerciseKey: 'bodyweight_squat', label: 'Bodyweight Squat Mastery' }],
      },
      {
        level: 3,
        tier: 'intermediate',
        exerciseKey: 'bulgarian_split_squat',
        name: 'Bulgarian Split Squat',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 10,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'squat_single_leg', level: 2, exerciseKey: 'reverse_lunge', label: 'Reverse Lunge Mastery' }],
      },
      {
        level: 4,
        tier: 'advanced',
        exerciseKey: 'step_ups_explosive',
        name: 'Explosive Step-Ups',
        targetSets: 3,
        entryReps: 5,
        masteryReps: 8,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'squat_single_leg', level: 3, exerciseKey: 'bulgarian_split_squat', label: 'Bulgarian Split Squat Mastery' },
          { patternId: 'hinge_glute', level: 2, exerciseKey: 'frog_pumps', label: 'Hip Drive Stability (Hinge Lv 2)' },
        ],
      },
      {
        level: 5,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'pistol_squat_progression',
        name: 'Pistol Squat Progression',
        targetSets: 3,
        entryReps: 3,
        masteryReps: 8,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'squat_single_leg', level: 4, exerciseKey: 'step_ups_explosive', label: 'Explosive Step-Ups Mastery' },
          { patternId: 'anterior_core', level: 4, exerciseKey: 'lying_leg_raise', label: 'Hip-Flexor Compression (Core Lv 4)' },
        ],
      },
    ],
  },

  hinge_glute: {
    patternId: 'hinge_glute',
    name: 'Hinge & Posterior Chain',
    description: 'Glutes, hamstrings, and hip-hinge stabilization.',
    muscleGroups: ['glutes', 'legs'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'glute_bridge',
        name: 'Glute Bridge',
        targetSets: 3,
        entryReps: 12,
        masteryReps: 20,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'beginner',
        exerciseKey: 'frog_pumps',
        name: 'Frog Pumps',
        targetSets: 3,
        entryReps: 14,
        masteryReps: 22,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'hinge_glute', level: 1, exerciseKey: 'glute_bridge', label: 'Glute Bridge Mastery' }],
      },
      {
        level: 3,
        tier: 'intermediate',
        exerciseKey: 'single_leg_glute_bridge',
        name: 'Single-Leg Glute Bridge',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 14,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'hinge_glute', level: 2, exerciseKey: 'frog_pumps', label: 'Frog Pumps Mastery' }],
      },
      {
        level: 4,
        tier: 'intermediate',
        exerciseKey: 'elevated_hip_thrust',
        name: 'Elevated Hip Thrust',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 14,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'hinge_glute', level: 3, exerciseKey: 'single_leg_glute_bridge', label: 'Single-Leg Glute Bridge Mastery' }],
      },
      {
        level: 5,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'single_leg_rdl',
        name: 'Single-Leg Romanian Deadlift',
        targetSets: 3,
        entryReps: 6,
        masteryReps: 12,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'hinge_glute', level: 4, exerciseKey: 'elevated_hip_thrust', label: 'Elevated Hip Thrust Mastery' },
          { patternId: 'squat_single_leg', level: 2, exerciseKey: 'reverse_lunge', label: 'Single-Leg Balance (Squat Lv 2)' },
        ],
      },
    ],
  },

  anterior_core: {
    patternId: 'anterior_core',
    name: 'Anterior Core & Compression',
    description: 'Abdominals, hollow body bracing, and lever compression.',
    muscleGroups: ['abs'],
    rungs: [
      {
        level: 1,
        tier: 'beginner',
        exerciseKey: 'plank_hold',
        name: 'Plank Hold',
        targetSets: 3,
        isIsometric: true,
        entryHoldSec: 25,
        masteryHoldSec: 45,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [],
      },
      {
        level: 2,
        tier: 'beginner',
        exerciseKey: 'deadbug',
        name: 'Deadbug',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 14,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'anterior_core', level: 1, exerciseKey: 'plank_hold', label: 'Plank Hold Mastery' }],
      },
      {
        level: 3,
        tier: 'intermediate',
        exerciseKey: 'bench_seated_knee_tuck',
        name: 'Bench Seated Knee Tuck',
        targetSets: 3,
        entryReps: 10,
        masteryReps: 16,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'anterior_core', level: 2, exerciseKey: 'deadbug', label: 'Deadbug Mastery' }],
      },
      {
        level: 4,
        tier: 'intermediate',
        exerciseKey: 'lying_leg_raise',
        name: 'Lying Leg Raise with Hip Lift',
        targetSets: 3,
        entryReps: 8,
        masteryReps: 14,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'anterior_core', level: 3, exerciseKey: 'bench_seated_knee_tuck', label: 'Seated Knee Tuck Mastery' }],
      },
      {
        level: 5,
        tier: 'advanced',
        exerciseKey: 'hollow_body_hold',
        name: 'Gymnastic Hollow Body Hold',
        targetSets: 3,
        isIsometric: true,
        entryHoldSec: 20,
        masteryHoldSec: 35,
        masteryRpe: 8,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [{ patternId: 'anterior_core', level: 4, exerciseKey: 'lying_leg_raise', label: 'Lying Leg Raise Mastery' }],
      },
      {
        level: 6,
        tier: 'advanced',
        exerciseKey: 'lsit_floor',
        name: 'Floor L-Sit Progression',
        targetSets: 3,
        isIsometric: true,
        entryHoldSec: 12,
        masteryHoldSec: 24,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'anterior_core', level: 5, exerciseKey: 'hollow_body_hold', label: 'Hollow Body Hold Mastery' },
          { patternId: 'horizontal_push', level: 4, exerciseKey: 'standard_pushup', label: 'Scapular Depression Strength (H-Push Lv 4)' },
        ],
      },
      {
        level: 7,
        tier: 'elite',
        isEliteTarget: true,
        exerciseKey: 'dragon_flag_negatives',
        name: 'Dragon Flag Negatives',
        targetSets: 3,
        entryReps: 3,
        masteryReps: 8,
        masteryRpe: 8.5,
        minWeeksOnRung: 2,
        minVerifiedExposures: 4,
        prerequisites: [
          { patternId: 'anterior_core', level: 6, exerciseKey: 'lsit_floor', label: 'Floor L-Sit Mastery' },
          { patternId: 'horizontal_pull', level: 3, exerciseKey: 'table_inverted_row', label: 'Anchor Grip & Lat Bracing (H-Pull Lv 3)' },
        ],
      },
    ],
  },
};

/**
 * Explicit DAG parent mappings for the remaining 32 catalogue exercises (warmups,
 * triceps/biceps accessories, mobility/scapular prep, and conditioning drills),
 * ensuring all 69 Body Forge exercises sit inside the progression graph with zero orphans.
 */
export const ACCESSORY_DAG_LINKS = {
  // Warmup / Scapular Prep / Rehab
  arm_circles_warmup: {
    patternId: 'vertical_push',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: [],
    unlockHint: 'Baseline shoulder capsule prep (always unlocked)',
  },
  scapular_wall_slides: {
    patternId: 'vertical_push',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['arm_circles_warmup'],
    unlockHint: 'Baseline upward rotation drill',
  },
  scapular_pushup: {
    patternId: 'horizontal_push',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['wall_pushup'],
    unlockHint: 'Builds serratus protraction for Push-Up Lv 2+',
  },
  prone_cobra: {
    patternId: 'horizontal_pull',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['doorframe_row'],
    unlockHint: 'Thoracic extension & mid-trap activation',
  },
  prone_ytw_raises: {
    patternId: 'horizontal_pull',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['prone_cobra'],
    unlockHint: 'Lower-trap & rear-delt stability accessory',
  },
  floor_lat_pulldown: {
    patternId: 'vertical_pull',
    role: 'warmup_mobility',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['doorframe_row'],
    unlockHint: 'Scapular depression & lat activation floor drill',
  },

  // Horizontal Push & Triceps Accessories
  bench_dips: {
    patternId: 'horizontal_push',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['incline_pushup'],
    unlockHint: 'Unlocks at Horizontal Push Lv 2 (Incline Push-Up)',
  },
  bodyweight_triceps_extension: {
    patternId: 'horizontal_push',
    role: 'accessory',
    requiredPatternLevel: 4,
    prerequisiteKeys: ['standard_pushup'],
    unlockHint: 'Unlocks at Horizontal Push Lv 4 (Standard Push-Up)',
  },
  tiger_bend_pushup: {
    patternId: 'horizontal_push',
    role: 'accessory',
    requiredPatternLevel: 5,
    prerequisiteKeys: ['diamond_pushup', 'bodyweight_triceps_extension'],
    unlockHint: 'Unlocks at Horizontal Push Lv 5 (Diamond Push-Up)',
  },
  dive_bomber_pushup: {
    patternId: 'horizontal_push',
    role: 'accessory',
    requiredPatternLevel: 4,
    prerequisiteKeys: ['standard_pushup', 'pike_pushup'],
    unlockHint: 'Unlocks with Standard Push-Up & Floor Pike Push-Up',
  },
  pseudo_planche_lean_hold: {
    patternId: 'horizontal_push',
    role: 'accessory',
    requiredPatternLevel: 6,
    prerequisiteKeys: ['archer_pushup'],
    unlockHint: 'Straight-arm protraction bridge toward Pseudo Planche Push-Up (Lv 7)',
  },

  // Vertical Push / Overhead Accessories
  decline_pike_pushup: {
    patternId: 'vertical_push',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['elevated_pike_pushup'],
    unlockHint: 'Unlocks at Vertical Push Lv 2 (Elevated Pike Push-Up)',
  },
  wall_walks: {
    patternId: 'vertical_push',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['elevated_pike_pushup'],
    unlockHint: 'Prepares shoulder endurance for Wall Handstand Hold (Lv 3)',
  },
  handstand_shoulder_taps: {
    patternId: 'vertical_push',
    role: 'accessory',
    requiredPatternLevel: 3,
    prerequisiteKeys: ['wall_handstand_hold'],
    unlockHint: 'Unlocks at Vertical Push Lv 3 (Wall Handstand Hold)',
  },

  // Pulling & Biceps Accessories
  towel_isometric_curl: {
    patternId: 'vertical_pull',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['doorframe_row_curl'],
    unlockHint: 'Tendon-friendly biceps isometric accessory (Lv 1)',
  },
  doorframe_biceps_curl: {
    patternId: 'vertical_pull',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['doorframe_row_curl'],
    unlockHint: 'Entry elbow flexor pulling drill (Lv 1)',
  },
  seated_towel_hammer_curl: {
    patternId: 'vertical_pull',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['doorframe_row_curl'],
    unlockHint: 'Brachialis & forearm pulling accessory (Lv 1)',
  },
  table_underhand_curl: {
    patternId: 'horizontal_pull',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['towel_door_row'],
    unlockHint: 'Unlocks at Horizontal Pull Lv 2 (Towel Door Row)',
  },
  close_grip_table_row: {
    patternId: 'horizontal_pull',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['towel_door_row'],
    unlockHint: 'Unlocks at Horizontal Pull Lv 2 (Towel Door Row)',
  },
  backpack_biceps_curl: {
    patternId: 'vertical_pull',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['chinup_negatives'],
    unlockHint: 'Unlocks at Vertical Pull Lv 2 (Chin-Up Negatives)',
  },
  slow_eccentric_table_curl: {
    patternId: 'horizontal_pull',
    role: 'accessory',
    requiredPatternLevel: 3,
    prerequisiteKeys: ['table_inverted_row'],
    unlockHint: 'Unlocks at Horizontal Pull Lv 3 (Table Inverted Row)',
  },
  towel_door_hammer_row: {
    patternId: 'horizontal_pull',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['towel_door_row'],
    unlockHint: 'Neutral-grip horizontal row variation (H-Pull Lv 2)',
  },

  // Lower Body & Glute Accessories
  cossack_squat: {
    patternId: 'squat_single_leg',
    role: 'accessory',
    requiredPatternLevel: 3,
    prerequisiteKeys: ['bulgarian_split_squat'],
    unlockHint: 'Lateral ankle & hip mobility bridge to Pistol Squat (Squat Lv 3)',
  },
  curtsy_lunge: {
    patternId: 'squat_single_leg',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['reverse_lunge'],
    unlockHint: 'Glute medius frontal-plane knee stability (Squat Lv 2)',
  },
  glute_march: {
    patternId: 'hinge_glute',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['glute_bridge'],
    unlockHint: 'Anti-rotation bridge transition toward Single-Leg Glute Bridge (Hinge Lv 1)',
  },
  donkey_kicks: {
    patternId: 'hinge_glute',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['glute_bridge'],
    unlockHint: 'Isolated hip extension accessory (Hinge Lv 1)',
  },
  fire_hydrants: {
    patternId: 'hinge_glute',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['glute_bridge'],
    unlockHint: 'Hip abductor / external rotator accessory (Hinge Lv 1)',
  },
  side_lying_leg_raise: {
    patternId: 'hinge_glute',
    role: 'accessory',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['glute_bridge'],
    unlockHint: 'Pelvic stabilization accessory for single-leg hinges (Hinge Lv 1)',
  },

  // Core & Conditioning
  plank_shoulder_taps: {
    patternId: 'anterior_core',
    role: 'accessory',
    requiredPatternLevel: 2,
    prerequisiteKeys: ['plank_hold'],
    unlockHint: 'Anti-rotation trunk stability drill (Core Lv 2)',
  },
  mountain_climbers: {
    patternId: 'anterior_core',
    role: 'conditioning',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['plank_hold'],
    unlockHint: 'Conditioning & dynamic plank endurance (Core Lv 1)',
  },
  burpee_no_pushup: {
    patternId: 'squat_single_leg',
    role: 'conditioning',
    requiredPatternLevel: 1,
    prerequisiteKeys: ['bodyweight_squat', 'plank_hold'],
    unlockHint: 'Full-body conditioning drill (Squat Lv 1 + Core Lv 1)',
  },
  skater_jumps: {
    patternId: 'squat_single_leg',
    role: 'conditioning',
    requiredPatternLevel: 3,
    prerequisiteKeys: ['bulgarian_split_squat'],
    unlockHint: 'Lateral single-leg plyometric power (Squat Lv 3)',
  },
};

export const PATTERN_ORDER = Object.keys(MOVEMENT_LADDERS);

export function getRung(patternId, level) {
  const ladder = MOVEMENT_LADDERS[patternId];
  if (!ladder) return null;
  return ladder.rungs.find((r) => r.level === level) || ladder.rungs[ladder.rungs.length - 1];
}

export function getLadderForExercise(exerciseKey) {
  for (const ladder of Object.values(MOVEMENT_LADDERS)) {
    const rung = ladder.rungs.find((r) => r.exerciseKey === exerciseKey);
    if (rung) return { ladder, rung };
  }
  return null;
}

/**
 * Resolves any of the 69 catalogue exercises into its DAG node descriptor.
 */
export function getExerciseDagNode(exerciseKey) {
  const primary = getLadderForExercise(exerciseKey);
  if (primary) {
    return {
      exerciseKey,
      patternId: primary.ladder.patternId,
      patternName: primary.ladder.name,
      role: 'primary_rung',
      level: primary.rung.level,
      requiredPatternLevel: primary.rung.level,
      tier: primary.rung.tier,
      isEliteTarget: Boolean(primary.rung.isEliteTarget),
      prerequisites: primary.rung.prerequisites || [],
      prerequisiteKeys: (primary.rung.prerequisites || []).map((p) => p.exerciseKey),
      rung: primary.rung,
    };
  }

  const acc = ACCESSORY_DAG_LINKS[exerciseKey];
  if (acc) {
    const ladder = MOVEMENT_LADDERS[acc.patternId];
    return {
      exerciseKey,
      patternId: acc.patternId,
      patternName: ladder?.name || acc.patternId,
      role: acc.role,
      level: acc.requiredPatternLevel,
      requiredPatternLevel: acc.requiredPatternLevel,
      tier: acc.requiredPatternLevel >= 4 ? 'advanced' : acc.requiredPatternLevel >= 2 ? 'intermediate' : 'beginner',
      isEliteTarget: false,
      prerequisites: [
        {
          patternId: acc.patternId,
          level: acc.requiredPatternLevel,
          exerciseKey: ladder?.rungs?.[acc.requiredPatternLevel - 1]?.exerciseKey || acc.prerequisiteKeys[0],
          label: acc.unlockHint,
        },
      ],
      prerequisiteKeys: acc.prerequisiteKeys || [],
      unlockHint: acc.unlockHint,
    };
  }

  return null;
}

/**
 * Checks whether all intra-ladder & cross-pattern DAG prerequisites are satisfied.
 * @param {Object|Map} patternLevelsMap - e.g. { horizontal_push: 5, anterior_core: 3 } or Map/state objects
 * @param {Set|Array} masteredKeys - exerciseKeys already mastered
 * @param {string} targetExerciseKey
 */
export function arePrerequisitesMet(patternLevelsMap = {}, masteredKeys = [], targetExerciseKey) {
  const masteredSet = masteredKeys instanceof Set ? masteredKeys : new Set(masteredKeys || []);
  const getPatternLvl = (pid) => {
    if (patternLevelsMap instanceof Map) {
      const val = patternLevelsMap.get(pid);
      return typeof val === 'object' ? Number(val?.currentLevel || 1) : Number(val || 1);
    }
    const val = patternLevelsMap?.[pid];
    return typeof val === 'object' ? Number(val?.currentLevel || 1) : Number(val || 1);
  };

  const node = getExerciseDagNode(targetExerciseKey);
  if (!node) {
    return { met: true, unmet: [] };
  }

  const unmet = [];
  if (node.role === 'primary_rung') {
    for (const prereq of node.prerequisites || []) {
      const userLvl = getPatternLvl(prereq.patternId);
      // Intra-ladder prerequisite: currentLevel >= prereq.level means trainee has unlocked/passed into or mastered prereq
      // Cross-pattern prerequisite: requires target pattern to have reached at least prereq.level (or mastered prereq.exerciseKey)
      const satisfied =
        prereq.patternId === node.patternId
          ? userLvl >= prereq.level || masteredSet.has(prereq.exerciseKey)
          : userLvl >= prereq.level || masteredSet.has(prereq.exerciseKey);

      if (!satisfied) {
        unmet.push({
          ...prereq,
          currentPatternLevel: userLvl,
        });
      }
    }
  } else {
    const userLvl = getPatternLvl(node.patternId);
    if (userLvl < node.requiredPatternLevel) {
      unmet.push({
        patternId: node.patternId,
        level: node.requiredPatternLevel,
        currentPatternLevel: userLvl,
        label: node.unlockHint,
      });
    }
  }

  return {
    met: unmet.length === 0,
    unmet,
  };
}

/**
 * Validates structural DAG invariants:
 * 1. Acyclicity across all primary rungs + accessory prerequisite edges (Kahn / DFS).
 * 2. Every elite skill in MOVEMENT_LADDERS is reachable from Level 1 roots.
 * 3. Optional catalogue completeness check against expected exercise keys.
 */
export function validateMovementDAG(expectedExerciseKeys = null) {
  const adjacency = new Map(); // prereqKey -> Set(dependentKey)
  const inDegree = new Map();
  const allNodes = new Set();

  for (const ladder of Object.values(MOVEMENT_LADDERS)) {
    for (const rung of ladder.rungs) {
      allNodes.add(rung.exerciseKey);
      if (!inDegree.has(rung.exerciseKey)) inDegree.set(rung.exerciseKey, 0);
      if (!adjacency.has(rung.exerciseKey)) adjacency.set(rung.exerciseKey, new Set());
    }
  }
  for (const key of Object.keys(ACCESSORY_DAG_LINKS)) {
    allNodes.add(key);
    if (!inDegree.has(key)) inDegree.set(key, 0);
    if (!adjacency.has(key)) adjacency.set(key, new Set());
  }

  const missingPrereqRefs = [];

  for (const key of allNodes) {
    const node = getExerciseDagNode(key);
    for (const prereqKey of node?.prerequisiteKeys || []) {
      if (!allNodes.has(prereqKey)) {
        missingPrereqRefs.push({ node: key, missingPrereq: prereqKey });
        continue;
      }
      if (!adjacency.get(prereqKey).has(key)) {
        adjacency.get(prereqKey).add(key);
        inDegree.set(key, (inDegree.get(key) || 0) + 1);
      }
    }
  }

  // Kahn's topological sort -> detects cycles & verifies reachability from root (inDegree === 0)
  const queue = [];
  const remainingInDegree = new Map(inDegree);
  for (const [key, deg] of remainingInDegree.entries()) {
    if (deg === 0) queue.push(key);
  }

  const topoOrder = [];
  while (queue.length > 0) {
    const curr = queue.shift();
    topoOrder.push(curr);
    for (const next of adjacency.get(curr) || []) {
      const nextDeg = remainingInDegree.get(next) - 1;
      remainingInDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  const acyclic = topoOrder.length === allNodes.size;
  const cycleNodes = acyclic ? [] : [...allNodes].filter((k) => !topoOrder.includes(k));

  // Simulate progressive unlocking from Level 1 roots to verify all elite targets are reachable
  const simulatedLevels = {};
  const simulatedMastered = new Set();
  for (const pid of PATTERN_ORDER) {
    simulatedLevels[pid] = 1;
    const rootRung = getRung(pid, 1);
    if (rootRung) simulatedMastered.add(rootRung.exerciseKey);
  }

  let progressed = true;
  let iterations = 0;
  while (progressed && iterations < 50) {
    progressed = false;
    iterations += 1;
    for (const ladder of Object.values(MOVEMENT_LADDERS)) {
      const currLvl = simulatedLevels[ladder.patternId];
      const nextLvl = currLvl + 1;
      if (nextLvl <= ladder.rungs.length) {
        const nextRung = getRung(ladder.patternId, nextLvl);
        const check = arePrerequisitesMet(simulatedLevels, simulatedMastered, nextRung.exerciseKey);
        if (check.met) {
          simulatedLevels[ladder.patternId] = nextLvl;
          simulatedMastered.add(nextRung.exerciseKey);
          progressed = true;
        }
      }
    }
  }

  const eliteTargets = [];
  const unreachableEliteTargets = [];
  for (const ladder of Object.values(MOVEMENT_LADDERS)) {
    const topRung = ladder.rungs[ladder.rungs.length - 1];
    eliteTargets.push(topRung.exerciseKey);
    if (!simulatedMastered.has(topRung.exerciseKey)) {
      unreachableEliteTargets.push(topRung.exerciseKey);
    }
    for (const rung of ladder.rungs) {
      if (rung.isEliteTarget && !simulatedMastered.has(rung.exerciseKey)) {
        if (!unreachableEliteTargets.includes(rung.exerciseKey)) {
          unreachableEliteTargets.push(rung.exerciseKey);
        }
      }
    }
  }

  // Check expected catalogue coverage if provided
  const orphanedCatalogueKeys = Array.isArray(expectedExerciseKeys)
    ? expectedExerciseKeys.filter((k) => !allNodes.has(k))
    : [];

  return {
    acyclic,
    totalDagNodes: allNodes.size,
    cycleNodes,
    missingPrereqRefs,
    eliteTargets,
    eliteReachable: unreachableEliteTargets.length === 0,
    unreachableEliteTargets,
    orphanedCatalogueKeys,
    finalSimulatedLevels: simulatedLevels,
  };
}
