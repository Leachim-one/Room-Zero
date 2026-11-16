import { GOLDEN_SPECS_2D } from './goldenSpecs.js';
import { PULL_AND_BICEPS_SPECS } from './pullAndBicepsSpecs.js';
import { CORE_AND_CONDITIONING_SPECS } from './coreAndConditioningSpecs.js';
import { GLUTES_AND_LEGS_SPECS } from './glutesAndLegsSpecs.js';
import { PUSH_AND_SHOULDER_SPECS } from './pushAndShoulderSpecs.js';
import { normalizeMuscleList } from '../proportions.js';

function normalizeSpecEntry(spec) {
  const primarySet = new Set(normalizeMuscleList(spec.primaryMuscles || []));
  const secondaryFiltered = normalizeMuscleList(spec.secondaryMuscles || []).filter(
    (m) => !primarySet.has(m),
  );
  return Object.freeze({
    ...spec,
    primaryMuscles: Object.freeze([...primarySet]),
    secondaryMuscles: Object.freeze(secondaryFiltered),
  });
}

const RAW_SPECS_2D = {
  ...GOLDEN_SPECS_2D,
  ...PULL_AND_BICEPS_SPECS,
  ...CORE_AND_CONDITIONING_SPECS,
  ...GLUTES_AND_LEGS_SPECS,
  ...PUSH_AND_SHOULDER_SPECS,
};

/**
 * Immutable SSOT map of authored 2D biomechanical movement specs keyed strictly
 * by canonical exercise id. Missing entries return `null` — NEVER fall back to
 * another exercise's animation.
 */
export const MOVEMENT_SPECS_2D = Object.freeze(
  Object.fromEntries(
    Object.entries(RAW_SPECS_2D).map(([id, spec]) => [id, normalizeSpecEntry(spec)]),
  ),
);

export const R2_GOLDEN_IDS = Object.freeze(Object.keys(GOLDEN_SPECS_2D));
export const ALL_2D_SPEC_IDS = Object.freeze(Object.keys(MOVEMENT_SPECS_2D));

/**
 * Strict SSOT lookup by exact canonical exercise ID.
 * Returns null if the exercise ID is missing or not yet authored.
 */
export function getMovementSpec2D(id) {
  if (!id || typeof id !== 'string') return null;
  if (!Object.prototype.hasOwnProperty.call(MOVEMENT_SPECS_2D, id)) {
    return null;
  }
  return MOVEMENT_SPECS_2D[id];
}
