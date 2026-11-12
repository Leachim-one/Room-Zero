/**
 * client/src/config/movementLaddersClient.js
 * Client copy of calisthenics movement ladders for instant UI rendering.
 */

export const MOVEMENT_LADDERS = {
  horizontal_push: {
    patternId: 'horizontal_push',
    name: 'Horizontal Push',
    description: 'Pectoral, anterior deltoid, and triceps pressing mechanics.',
    rungs: [
      { level: 1, exerciseKey: 'wall_pushup', name: 'Wall Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 2, exerciseKey: 'incline_pushup', name: 'Incline Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 3, exerciseKey: 'knee_pushup', name: 'Knee Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 4, exerciseKey: 'standard_pushup', name: 'Standard Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 5, exerciseKey: 'diamond_pushup', name: 'Diamond Push-Up', targetSets: 3, entryReps: 6, masteryReps: 12 },
      { level: 6, exerciseKey: 'archer_pushup', name: 'Archer Push-Up', targetSets: 3, entryReps: 5, masteryReps: 10 },
      { level: 7, exerciseKey: 'pseudo_planche_pushup', name: 'Pseudo Planche Push-Up', targetSets: 3, entryReps: 5, masteryReps: 10 },
      { level: 8, exerciseKey: 'one_arm_pushup', name: 'One-Arm Push-Up', targetSets: 3, entryReps: 3, masteryReps: 8 },
    ],
  },
  vertical_push: {
    patternId: 'vertical_push',
    name: 'Vertical Push',
    description: 'Shoulder stability, overhead pressing, and handstands.',
    rungs: [
      { level: 1, exerciseKey: 'pike_pushup', name: 'Floor Pike Push-Up', targetSets: 3, entryReps: 6, masteryReps: 12 },
      { level: 2, exerciseKey: 'elevated_pike_pushup', name: 'Elevated Pike Push-Up', targetSets: 3, entryReps: 6, masteryReps: 10 },
      { level: 3, exerciseKey: 'wall_handstand_hold', name: 'Wall Handstand Hold', targetSets: 3, isIsometric: true, entryHoldSec: 15, masteryHoldSec: 45 },
      { level: 4, exerciseKey: 'wall_handstand_pushup', name: 'Wall Handstand Push-Up', targetSets: 3, entryReps: 3, masteryReps: 8 },
      { level: 5, exerciseKey: 'freestanding_handstand_hold', name: 'Freestanding Handstand', targetSets: 3, isIsometric: true, entryHoldSec: 10, masteryHoldSec: 30 },
    ],
  },
  horizontal_pull: {
    patternId: 'horizontal_pull',
    name: 'Horizontal Pull',
    description: 'Rhomboid, middle trap, rear delt, and rowing.',
    rungs: [
      { level: 1, exerciseKey: 'doorframe_row', name: 'Doorframe Row', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 2, exerciseKey: 'towel_door_row', name: 'Towel Door Row', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 3, exerciseKey: 'table_inverted_row', name: 'Table Inverted Row', targetSets: 3, entryReps: 6, masteryReps: 12 },
      { level: 4, exerciseKey: 'supinated_inverted_row_elevated', name: 'Elevated Inverted Row', targetSets: 3, entryReps: 6, masteryReps: 12 },
    ],
  },
  vertical_pull: {
    patternId: 'vertical_pull',
    name: 'Vertical Pull',
    description: 'Latissimus dorsi and elbow flexor pulling.',
    rungs: [
      { level: 1, exerciseKey: 'doorframe_row_curl', name: 'Doorframe Row-to-Curl', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 2, exerciseKey: 'chinup_negatives', name: 'Chin-Up Negatives', targetSets: 3, entryReps: 5, masteryReps: 10 },
      { level: 3, exerciseKey: 'chin_up_strict', name: 'Strict Chin-Up', targetSets: 3, entryReps: 3, masteryReps: 10 },
    ],
  },
  squat_single_leg: {
    patternId: 'squat_single_leg',
    name: 'Squat & Single Leg',
    description: 'Quadriceps, knee stability, and pistol squat progression.',
    rungs: [
      { level: 1, exerciseKey: 'bodyweight_squat', name: 'Air Squat', targetSets: 3, entryReps: 10, masteryReps: 25 },
      { level: 2, exerciseKey: 'reverse_lunge', name: 'Reverse Lunge', targetSets: 3, entryReps: 8, masteryReps: 16 },
      { level: 3, exerciseKey: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', targetSets: 3, entryReps: 6, masteryReps: 12 },
      { level: 4, exerciseKey: 'step_ups_explosive', name: 'Explosive Step-Ups', targetSets: 3, entryReps: 6, masteryReps: 12 },
      { level: 5, exerciseKey: 'pistol_squat_progression', name: 'Pistol Squat Progression', targetSets: 3, entryReps: 3, masteryReps: 8 },
    ],
  },
  hinge_glute: {
    patternId: 'hinge_glute',
    name: 'Hinge & Posterior Chain',
    description: 'Glutes, hamstrings, and hip-hinge mechanics.',
    rungs: [
      { level: 1, exerciseKey: 'glute_bridge', name: 'Glute Bridge', targetSets: 3, entryReps: 10, masteryReps: 20 },
      { level: 2, exerciseKey: 'frog_pumps', name: 'Frog Pumps', targetSets: 3, entryReps: 12, masteryReps: 25 },
      { level: 3, exerciseKey: 'single_leg_glute_bridge', name: 'Single-Leg Glute Bridge', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 4, exerciseKey: 'elevated_hip_thrust', name: 'Elevated Hip Thrust', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 5, exerciseKey: 'single_leg_rdl', name: 'Single-Leg Romanian Deadlift', targetSets: 3, entryReps: 6, masteryReps: 12 },
    ],
  },
  anterior_core: {
    patternId: 'anterior_core',
    name: 'Anterior Core & Compression',
    description: 'Abdominals, pelvic control, and lever compression.',
    rungs: [
      { level: 1, exerciseKey: 'plank_hold', name: 'Plank Hold', targetSets: 3, isIsometric: true, entryHoldSec: 20, masteryHoldSec: 60 },
      { level: 2, exerciseKey: 'deadbug', name: 'Deadbug', targetSets: 3, entryReps: 8, masteryReps: 16 },
      { level: 3, exerciseKey: 'bench_seated_knee_tuck', name: 'Bench Seated Knee Tuck', targetSets: 3, entryReps: 10, masteryReps: 20 },
      { level: 4, exerciseKey: 'lying_leg_raise', name: 'Lying Leg Raise', targetSets: 3, entryReps: 8, masteryReps: 15 },
      { level: 5, exerciseKey: 'hollow_body_hold', name: 'Hollow Body Hold', targetSets: 3, isIsometric: true, entryHoldSec: 15, masteryHoldSec: 45 },
      { level: 6, exerciseKey: 'lsit_floor', name: 'Floor L-Sit', targetSets: 3, isIsometric: true, entryHoldSec: 10, masteryHoldSec: 30 },
      { level: 7, exerciseKey: 'dragon_flag_negatives', name: 'Dragon Flag Negatives', targetSets: 3, entryReps: 3, masteryReps: 8 },
    ],
  },
};
