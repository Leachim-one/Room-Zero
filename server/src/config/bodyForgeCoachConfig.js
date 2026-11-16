/**
 * Single configuration file holding every threshold used by the deterministic Body Forge Coach Engine.
 */
export const BODY_FORGE_COACH_CONFIG = Object.freeze({
  CONSECUTIVE_SUCCESS_TO_RAISE: 2,
  REP_STEP_SMALL: 1,
  REP_STEP_SURPLUS: 2,
  MAX_SINGLE_JUMP_REPS: 4,
  HOLD_STEP_SEC: 5,
  CONSECUTIVE_MISS_TO_REDUCE: 2,
  REP_REDUCE_STEP: 2,
  HOLD_REDUCE_SEC: 5,
  HIGH_RPE_THRESHOLD: 9,
  TRAINING_GAP_DAYS: 7,
  GAP_DELOAD_FACTOR: 0.85,
  PLATEAU_SESSIONS: 3,
  MIN_REP_TARGET: 4,
  MIN_HOLD_TARGET_SEC: 10,
});
