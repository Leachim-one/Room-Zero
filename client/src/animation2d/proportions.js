/**
 * client/src/animation2d/proportions.js
 * Canonical 2D anatomical stage geometry, 175 cm anthropometric ratios (Drillis & Contini 1966),
 * 21 fixed shared muscle layer names, and Joint Range-of-Motion (ROM) limits.
 */

export const STAGE_VIEWBOX = Object.freeze({
  width: 360,
  height: 270,
  floorY: 225,
});

// Reference stature: 175 cm mapped to 160 SVG units (1 SVG unit = 1.09375 cm)
export const REFERENCE_HEIGHT_CM = 175;
export const STATURE_H = 160;
export const CM_PER_UNIT = REFERENCE_HEIGHT_CM / STATURE_H;
export const UNITS_PER_CM = STATURE_H / REFERENCE_HEIGHT_CM;

export const BODY_PROPORTIONS = Object.freeze({
  stature: STATURE_H,
  referenceHeightCm: REFERENCE_HEIGHT_CM,
  headLength: Number((0.13 * STATURE_H).toFixed(2)), // 20.80
  headWidth: Number((0.088 * STATURE_H).toFixed(2)), // 14.08
  neck: Number((0.052 * STATURE_H).toFixed(2)), // 8.32
  trunk: Number((0.288 * STATURE_H).toFixed(2)), // 46.08 (hip center to shoulder center)
  // 3-segment spine decomposition (sum = 46.08)
  spineLumbar: 16.32,
  spineThoracic: 20.16,
  spineCervical: 9.60,
  clavicleOffset: 3.5,
  upperArm: Number((0.186 * STATURE_H).toFixed(2)), // 29.76
  forearm: Number((0.146 * STATURE_H).toFixed(2)), // 23.36
  hand: Number((0.108 * STATURE_H).toFixed(2)), // 17.28
  palmLength: 9.20,
  fingerLength: 8.08,
  thigh: Number((0.245 * STATURE_H).toFixed(2)), // 39.20
  shank: Number((0.246 * STATURE_H).toFixed(2)), // 39.36
  ankleHeight: Number((0.039 * STATURE_H).toFixed(2)), // 6.24
  footLength: Number((0.152 * STATURE_H).toFixed(2)), // 24.32
  heelBackOffset: Number((0.035 * STATURE_H).toFixed(2)), // 5.60 (ankle back to heel)
  toeForwardOffset: Number((0.117 * STATURE_H).toFixed(2)), // 18.72 (ankle forward to toe tip)
  // Ball-of-foot metatarsophalangeal hinge split (sum = 18.72)
  footArchLength: 13.12,
  toeLength: 5.60,
  // Anatomical male contour widths (diameter in SVG units)
  torsoShoulderWidth: 18.5,
  torsoChestWidth: 16.8,
  torsoWaistWidth: 12.6,
  pelvisWidth: 14.6,
  upperArmWidth: 8.6,
  forearmWidth: 6.4,
  thighWidth: 12.4,
  calfWidth: 8.2,
});

/**
 * Exact 21 fixed muscle names shared across the anatomical rig, data schema, and UI legends.
 */
export const SHARED_MUSCLE_NAMES = Object.freeze([
  'trapezius',
  'anterior_deltoid',
  'lateral_deltoid',
  'posterior_deltoid',
  'pectorals',
  'biceps',
  'triceps',
  'forearms',
  'lats',
  'rhomboids_mid_back',
  'erector_spinae',
  'rectus_abdominis',
  'obliques',
  'glutes',
  'quadriceps',
  'hamstrings',
  'adductors',
  'hip_abductors',
  'hip_flexors',
  'calves',
  'tibialis_anterior',
]);

export const MUSCLE_NAME_ALIASES = Object.freeze({
  traps: 'trapezius',
  upper_back: 'rhomboids_mid_back',
  rhomboids: 'rhomboids_mid_back',
  shoulders: 'anterior_deltoid',
  delts: 'anterior_deltoid',
  deltoids: 'anterior_deltoid',
  front_delts: 'anterior_deltoid',
  side_delts: 'lateral_deltoid',
  rear_delts: 'posterior_deltoid',
  chest: 'pectorals',
  pectoralis_major: 'pectorals',
  pectoralis: 'pectorals',
  biceps_brachii: 'biceps',
  triceps_brachii: 'triceps',
  forearm: 'forearms',
  grip: 'forearms',
  back: 'lats',
  latissimus_dorsi: 'lats',
  lower_back: 'erector_spinae',
  spinal_erectors: 'erector_spinae',
  abs: 'rectus_abdominis',
  core: 'rectus_abdominis',
  lower_abs: 'rectus_abdominis',
  glute: 'glutes',
  gluteus_maximus: 'glutes',
  quads: 'quadriceps',
  legs: 'quadriceps',
  quadriceps_femoris: 'quadriceps',
  hamstring: 'hamstrings',
  hams: 'hamstrings',
  adductor: 'adductors',
  inner_thighs: 'adductors',
  gluteus_medius: 'hip_abductors',
  abductors: 'hip_abductors',
  hip_flexor: 'hip_flexors',
  calf: 'calves',
  gastrocnemius: 'calves',
  shin: 'tibialis_anterior',
  tibialis: 'tibialis_anterior',
  shins: 'tibialis_anterior',
  serratus_anterior: 'obliques',
});

export function normalizeMuscleName(name) {
  if (!name || typeof name !== 'string') return null;
  const clean = name.toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (SHARED_MUSCLE_NAMES.includes(clean)) return clean;
  return MUSCLE_NAME_ALIASES[clean] || clean;
}

export function normalizeMuscleList(names = []) {
  const seen = new Set();
  const out = [];
  for (const raw of names || []) {
    const mapped = normalizeMuscleName(raw);
    if (mapped && SHARED_MUSCLE_NAMES.includes(mapped) && !seen.has(mapped)) {
      seen.add(mapped);
      out.push(mapped);
    }
  }
  return out;
}

/**
 * Canonical joint range-of-motion (ROM) bounds in degrees used by the validator.
 */
export const JOINT_ROM_LIMITS = Object.freeze({
  nearElbowDeg: Object.freeze({ min: 25, max: 180, joint: 'elbow' }),
  farElbowDeg: Object.freeze({ min: 25, max: 180, joint: 'elbow' }),
  nearKneeDeg: Object.freeze({ min: 28, max: 180, joint: 'knee' }),
  farKneeDeg: Object.freeze({ min: 28, max: 180, joint: 'knee' }),
  nearHipDeg: Object.freeze({ min: 22, max: 180, joint: 'hip' }),
  farHipDeg: Object.freeze({ min: 22, max: 180, joint: 'hip' }),
  nearAnkleDeg: Object.freeze({ min: 45, max: 170, joint: 'ankle' }),
  farAnkleDeg: Object.freeze({ min: 45, max: 170, joint: 'ankle' }),
  nearToeHingeDeg: Object.freeze({ min: -25, max: 70, joint: 'toes' }),
  farToeHingeDeg: Object.freeze({ min: -25, max: 70, joint: 'toes' }),
  spineLumbarDeg: Object.freeze({ min: -28, max: 28, joint: 'spine_lumbar' }),
  spineThoracicDeg: Object.freeze({ min: -28, max: 28, joint: 'spine_thoracic' }),
  neckBendDeg: Object.freeze({ min: -55, max: 55, joint: 'neck' }),
  nearShoulderDeg: Object.freeze({ min: 0, max: 180, joint: 'shoulder' }),
  farShoulderDeg: Object.freeze({ min: 0, max: 180, joint: 'shoulder' }),
  nearWristDeg: Object.freeze({ min: 70, max: 180, joint: 'wrist' }),
  farWristDeg: Object.freeze({ min: 70, max: 180, joint: 'wrist' }),
});
