/**
 * client/src/animation2d/exerciseSchemaValidator.js
 * Deterministic Schema & Muscle-Parity Validator for the 69-Exercise Catalogue (TG3).
 */

import { SHARED_MUSCLE_NAMES, normalizeMuscleList } from './proportions.js';

const SHARED_MUSCLE_SET = new Set(SHARED_MUSCLE_NAMES);
const VALID_NOISE = new Set(['silent', 'low', 'moderate', 'high']);
const VALID_IMPACT = new Set(['none', 'low', 'high']);
const VALID_SPACE = new Set(['compact', 'standard', 'open']);
const VALID_DIFFICULTY = new Set(['beginner', 'intermediate', 'advanced', 'elite']);
const VALID_PATTERNS = new Set([
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'squat_single_leg',
  'hinge_glute',
  'anterior_core',
  'conditioning',
]);

export function validateExerciseCatalogueEntry(entry, spec) {
  const errors = [];

  if (!entry || typeof entry !== 'object') {
    return { valid: false, errors: ['Missing entry object'] };
  }

  for (const field of ['id', 'key', 'exerciseId', 'name', 'spokenName']) {
    if (!entry[field] || typeof entry[field] !== 'string') {
      errors.push(`Missing string field: ${field}`);
    }
  }
  if (entry.id !== entry.key || entry.id !== entry.exerciseId) {
    errors.push(`Identity mismatch: id=${entry.id}, key=${entry.key}, exerciseId=${entry.exerciseId}`);
  }

  if (entry.cameraView !== 'side' && entry.cameraView !== 'front') {
    errors.push(`Invalid cameraView: ${entry.cameraView}`);
  }

  if (!Array.isArray(entry.props) || entry.props.length === 0) {
    errors.push('props must be a non-empty array');
  } else {
    for (const p of entry.props) {
      if (!p.type || !p.dimensionsCm) {
        errors.push(`Prop missing type or dimensionsCm: ${JSON.stringify(p)}`);
      }
    }
  }

  if (!Array.isArray(entry.keyframes) || entry.keyframes.length < 2) {
    errors.push('keyframes must have >= 2 frames');
  }

  if (!entry.tempo || typeof entry.tempo !== 'object' || typeof entry.tempo.notation !== 'string') {
    errors.push('tempo must be a structured object with notation string');
  }

  if (!entry.contacts || typeof entry.contacts !== 'object') {
    errors.push('contacts object is required');
  }

  // Muscle validation against the 21 SHARED_MUSCLE_NAMES + strict parity with 2D rig spec
  const primary = entry.muscles?.primary || [];
  const secondary = entry.muscles?.secondary || [];
  if (primary.length === 0) {
    errors.push('muscles.primary must have at least 1 shared muscle');
  }
  for (const m of [...primary, ...secondary]) {
    if (!SHARED_MUSCLE_SET.has(m)) {
      errors.push(`Muscle '${m}' is not in SHARED_MUSCLE_NAMES (21)`);
    }
  }

  if (spec) {
    const specPrimary = normalizeMuscleList(spec.primaryMuscles || []);
    const specPSet = new Set(specPrimary);
    const specSecondary = normalizeMuscleList(spec.secondaryMuscles || []).filter((m) => !specPSet.has(m));
    if (JSON.stringify([...primary].sort()) !== JSON.stringify([...specPrimary].sort())) {
      errors.push(`Primary muscles differ from animation spec: entry=${primary} vs spec=${specPrimary}`);
    }
    if (JSON.stringify([...secondary].sort()) !== JSON.stringify([...specSecondary].sort())) {
      errors.push(`Secondary muscles differ from animation spec: entry=${secondary} vs spec=${specSecondary}`);
    }
  }

  if (!Array.isArray(entry.cues) || entry.cues.length < 3) {
    errors.push('cues must have at least 3 instructions');
  }
  if (!Array.isArray(entry.commonMistakes) || entry.commonMistakes.length < 2) {
    errors.push('commonMistakes must have at least 2 mistakes');
  }
  if (!Array.isArray(entry.sources) || entry.sources.length < 2) {
    errors.push('sources must list at least 2 reputable references');
  } else {
    for (const s of entry.sources) {
      if (!s.url || !/^https:\/\//.test(s.url) || !s.title) {
        errors.push(`Invalid source record: ${JSON.stringify(s)}`);
      }
    }
  }

  // Adaptive tags
  if (!VALID_NOISE.has(entry.noiseLevel)) errors.push(`Invalid noiseLevel: ${entry.noiseLevel}`);
  if (!VALID_IMPACT.has(entry.impact)) errors.push(`Invalid impact: ${entry.impact}`);
  if (!VALID_SPACE.has(entry.spaceNeeded)) errors.push(`Invalid spaceNeeded: ${entry.spaceNeeded}`);
  if (!Array.isArray(entry.equipment) || entry.equipment.length === 0) {
    errors.push('equipment array must not be empty');
  }
  if (!entry.durationEstimate || !(entry.durationEstimate.totalSec > 0) || !entry.durationEstimate.label) {
    errors.push('durationEstimate invalid');
  }
  if (!VALID_DIFFICULTY.has(entry.difficulty)) errors.push(`Invalid difficulty: ${entry.difficulty}`);
  if (!VALID_PATTERNS.has(entry.movementPattern)) errors.push(`Invalid movementPattern: ${entry.movementPattern}`);

  return {
    valid: errors.length === 0,
    errors,
  };
}
