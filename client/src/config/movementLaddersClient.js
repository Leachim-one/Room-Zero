/**
 * client/src/config/movementLaddersClient.js
 * Client mirror of unified calisthenics DAG movement ladders (Phase R4).
 */

export const MOVEMENT_LADDERS = {
  horizontal_push: {
    patternId: 'horizontal_push',
    name: 'Horizontal Push',
    description: 'Pectoral, anterior deltoid, and triceps pressing mechanics.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'wall_pushup', name: 'Wall Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'beginner', exerciseKey: 'incline_pushup', name: 'Incline Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Wall Push-Up'] },
      { level: 3, tier: 'beginner', exerciseKey: 'knee_pushup', name: 'Knee Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Incline Push-Up'] },
      { level: 4, tier: 'intermediate', exerciseKey: 'standard_pushup', name: 'Standard Push-Up', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Knee Push-Up', 'Core Lv 1 (Plank)'] },
      { level: 5, tier: 'intermediate', exerciseKey: 'diamond_pushup', name: 'Diamond Push-Up', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: ['Standard Push-Up'] },
      { level: 6, tier: 'advanced', exerciseKey: 'archer_pushup', name: 'Archer Push-Up', targetSets: 3, entryReps: 5, masteryReps: 10, masteryRpe: 8, prerequisites: ['Diamond Push-Up', 'Core Lv 3'] },
      { level: 7, tier: 'advanced', exerciseKey: 'pseudo_planche_pushup', name: 'Pseudo Planche Push-Up', targetSets: 3, entryReps: 5, masteryReps: 10, masteryRpe: 8.5, prerequisites: ['Archer Push-Up', 'Core Lv 4'] },
      { level: 8, tier: 'elite', isEliteTarget: true, exerciseKey: 'one_arm_pushup', name: 'One-Arm Push-Up', targetSets: 3, entryReps: 3, masteryReps: 8, masteryRpe: 8.5, prerequisites: ['Pseudo Planche Push-Up', 'Core Lv 5 (Hollow Body)'] },
    ],
  },
  vertical_push: {
    patternId: 'vertical_push',
    name: 'Vertical Push',
    description: 'Shoulder stability, overhead pressing, and handstands.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'pike_pushup', name: 'Floor Pike Push-Up', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'intermediate', exerciseKey: 'elevated_pike_pushup', name: 'Elevated Pike Push-Up', targetSets: 3, entryReps: 6, masteryReps: 10, masteryRpe: 8, prerequisites: ['Floor Pike Push-Up', 'H-Push Lv 3'] },
      { level: 3, tier: 'advanced', exerciseKey: 'wall_handstand_hold', name: 'Wall Handstand Hold', targetSets: 3, isIsometric: true, entryHoldSec: 15, masteryHoldSec: 45, masteryRpe: 8, prerequisites: ['Elevated Pike Push-Up', 'Core Lv 3'] },
      { level: 4, tier: 'elite', isEliteTarget: true, exerciseKey: 'wall_handstand_pushup', name: 'Wall Handstand Push-Up', targetSets: 3, entryReps: 3, masteryReps: 8, masteryRpe: 8.5, prerequisites: ['Wall Handstand Hold', 'Core Lv 4'] },
      { level: 5, tier: 'elite', isEliteTarget: true, exerciseKey: 'freestanding_handstand_hold', name: 'Freestanding Handstand Hold', targetSets: 3, isIsometric: true, entryHoldSec: 10, masteryHoldSec: 30, masteryRpe: 8.5, prerequisites: ['Wall Handstand Push-Up', 'Core Lv 5'] },
    ],
  },
  horizontal_pull: {
    patternId: 'horizontal_pull',
    name: 'Horizontal Pull',
    description: 'Rhomboid, middle trap, rear delt, and horizontal rowing.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'doorframe_row', name: 'Doorframe Row', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'intermediate', exerciseKey: 'towel_door_row', name: 'Towel Door Row', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Doorframe Row'] },
      { level: 3, tier: 'intermediate', exerciseKey: 'table_inverted_row', name: 'Table Inverted Row', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: ['Towel Door Row'] },
      { level: 4, tier: 'advanced', isEliteTarget: true, exerciseKey: 'supinated_inverted_row_elevated', name: 'Feet-Elevated Inverted Row', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: ['Table Inverted Row', 'Core Lv 3'] },
    ],
  },
  vertical_pull: {
    patternId: 'vertical_pull',
    name: 'Vertical Pull',
    description: 'Latissimus dorsi, teres major, and elbow flexor pulling.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'doorframe_row_curl', name: 'Doorframe Row-to-Curl', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'intermediate', exerciseKey: 'chinup_negatives', name: 'Eccentric Chin-Up Negatives', targetSets: 3, entryReps: 5, masteryReps: 10, masteryRpe: 8, prerequisites: ['Doorframe Row-to-Curl', 'H-Pull Lv 2'] },
      { level: 3, tier: 'elite', isEliteTarget: true, exerciseKey: 'chin_up_strict', name: 'Strict Bodyweight Chin-Up', targetSets: 3, entryReps: 3, masteryReps: 10, masteryRpe: 8.5, prerequisites: ['Chin-Up Negatives', 'H-Pull Lv 3'] },
    ],
  },
  squat_single_leg: {
    patternId: 'squat_single_leg',
    name: 'Squat & Single-Leg',
    description: 'Quadriceps, knee tracking, and pistol squat progression.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'bodyweight_squat', name: 'Bodyweight Air Squat', targetSets: 3, entryReps: 10, masteryReps: 25, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'beginner', exerciseKey: 'reverse_lunge', name: 'Reverse Lunge', targetSets: 3, entryReps: 8, masteryReps: 16, masteryRpe: 8, prerequisites: ['Bodyweight Air Squat'] },
      { level: 3, tier: 'intermediate', exerciseKey: 'bulgarian_split_squat', name: 'Bulgarian Split Squat', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: ['Reverse Lunge'] },
      { level: 4, tier: 'advanced', exerciseKey: 'step_ups_explosive', name: 'Explosive Step-Ups', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8, prerequisites: ['Bulgarian Split Squat', 'Hinge Lv 2'] },
      { level: 5, tier: 'elite', isEliteTarget: true, exerciseKey: 'pistol_squat_progression', name: 'Pistol Squat Progression', targetSets: 3, entryReps: 3, masteryReps: 8, masteryRpe: 8.5, prerequisites: ['Explosive Step-Ups', 'Core Lv 4'] },
    ],
  },
  hinge_glute: {
    patternId: 'hinge_glute',
    name: 'Hinge & Posterior Chain',
    description: 'Glutes, hamstrings, and hip-hinge stabilization.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'glute_bridge', name: 'Glute Bridge', targetSets: 3, entryReps: 10, masteryReps: 20, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'beginner', exerciseKey: 'frog_pumps', name: 'Frog Pumps', targetSets: 3, entryReps: 12, masteryReps: 25, masteryRpe: 8, prerequisites: ['Glute Bridge'] },
      { level: 3, tier: 'intermediate', exerciseKey: 'single_leg_glute_bridge', name: 'Single-Leg Glute Bridge', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Frog Pumps'] },
      { level: 4, tier: 'intermediate', exerciseKey: 'elevated_hip_thrust', name: 'Elevated Hip Thrust', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Single-Leg Glute Bridge'] },
      { level: 5, tier: 'elite', isEliteTarget: true, exerciseKey: 'single_leg_rdl', name: 'Single-Leg Romanian Deadlift', targetSets: 3, entryReps: 6, masteryReps: 12, masteryRpe: 8.5, prerequisites: ['Elevated Hip Thrust', 'Squat Lv 2'] },
    ],
  },
  anterior_core: {
    patternId: 'anterior_core',
    name: 'Anterior Core & Compression',
    description: 'Abdominals, hollow body bracing, and lever compression.',
    rungs: [
      { level: 1, tier: 'beginner', exerciseKey: 'plank_hold', name: 'Plank Hold', targetSets: 3, isIsometric: true, entryHoldSec: 20, masteryHoldSec: 60, masteryRpe: 8, prerequisites: [] },
      { level: 2, tier: 'beginner', exerciseKey: 'deadbug', name: 'Deadbug', targetSets: 3, entryReps: 8, masteryReps: 16, masteryRpe: 8, prerequisites: ['Plank Hold'] },
      { level: 3, tier: 'intermediate', exerciseKey: 'bench_seated_knee_tuck', name: 'Bench Seated Knee Tuck', targetSets: 3, entryReps: 10, masteryReps: 20, masteryRpe: 8, prerequisites: ['Deadbug'] },
      { level: 4, tier: 'intermediate', exerciseKey: 'lying_leg_raise', name: 'Lying Leg Raise with Hip Lift', targetSets: 3, entryReps: 8, masteryReps: 15, masteryRpe: 8, prerequisites: ['Seated Knee Tuck'] },
      { level: 5, tier: 'advanced', exerciseKey: 'hollow_body_hold', name: 'Gymnastic Hollow Body Hold', targetSets: 3, isIsometric: true, entryHoldSec: 15, masteryHoldSec: 45, masteryRpe: 8, prerequisites: ['Lying Leg Raise'] },
      { level: 6, tier: 'advanced', exerciseKey: 'lsit_floor', name: 'Floor L-Sit Progression', targetSets: 3, isIsometric: true, entryHoldSec: 10, masteryHoldSec: 30, masteryRpe: 8.5, prerequisites: ['Hollow Body Hold', 'H-Push Lv 4'] },
      { level: 7, tier: 'elite', isEliteTarget: true, exerciseKey: 'dragon_flag_negatives', name: 'Dragon Flag Negatives', targetSets: 3, entryReps: 3, masteryReps: 8, masteryRpe: 8.5, prerequisites: ['Floor L-Sit', 'H-Pull Lv 3'] },
    ],
  },
};
