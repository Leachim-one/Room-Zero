/**
 * server/src/seeds/animations/index.js
 * Compiles and exports the complete ExerciseAnimation rig catalogue (all 36 exercises)
 * from JSON seed definitions.
 */

import pushups from './pushups.json' with { type: 'json' };
import triceps from './triceps.json' with { type: 'json' };
import shoulders from './shoulders.json' with { type: 'json' };
import pull from './pull.json' with { type: 'json' };
import biceps from './biceps.json' with { type: 'json' };
import core from './core.json' with { type: 'json' };
import legs from './legs.json' with { type: 'json' };
import conditioning from './conditioning.json' with { type: 'json' };

export const EXERCISE_ANIMATIONS_SEED = {
  ...pushups,
  ...triceps,
  ...shoulders,
  ...pull,
  ...biceps,
  ...core,
  ...legs,
  ...conditioning,
};

export function getAnimationByExerciseId(exerciseId) {
  return EXERCISE_ANIMATIONS_SEED[exerciseId] || null;
}

export function getAllAnimations() {
  return Object.values(EXERCISE_ANIMATIONS_SEED);
}

export default EXERCISE_ANIMATIONS_SEED;
