import { ENGINE_CONFIG } from '../config/engine.config.js';

const {
  MIN_TIME_SCALE,
  MAX_TIME_SCALE,
  BASELINE_TIME_PRESSURE_PCT = 100,
  MAX_TIME_PRESSURE_PCT = 200,
  ACCURACY_THRESHOLD_UP,
  ACCURACY_THRESHOLD_HOLD_TIGHT,
  ACCURACY_THRESHOLD_DOWN,
  TS_FACTOR_UP,
  TS_FACTOR_HOLD_TIGHT,
  TS_FACTOR_DOWN,
  TS_FACTOR_HOLD,
} = ENGINE_CONFIG.ADAPTATION;

export { BASELINE_TIME_PRESSURE_PCT, MAX_TIME_PRESSURE_PCT };

/**
 * Pure evaluation function for Room Zero's adaptive engine.
 *
 * Rules:
 * - acc >= 0.9 and avg <= tg: level +1, ts *= 0.95. Outcome "up".
 * - else acc >= 0.8: ts *= 0.92 (floor 0.5). Outcome "hold-tight".
 * - else acc < 0.55: level -1 (min 1), ts *= 1.08 (cap 1.2). Outcome "down".
 * - else: ts *= 1.03 (cap 1.2). Outcome "hold".
 */
export const evaluateSessionAdaptation = ({
  currentLevel,
  currentTimeScale,
  accuracy,
  avgSeconds,
  targetSeconds,
}) => {
  let newLevel = currentLevel;
  let newTimeScale = currentTimeScale;
  let outcome = 'hold';

  if (accuracy >= ACCURACY_THRESHOLD_UP && avgSeconds <= targetSeconds) {
    newLevel = currentLevel + 1;
    newTimeScale = Math.max(MIN_TIME_SCALE, currentTimeScale * TS_FACTOR_UP);
    outcome = 'up';
  } else if (accuracy >= ACCURACY_THRESHOLD_HOLD_TIGHT) {
    newTimeScale = Math.max(MIN_TIME_SCALE, currentTimeScale * TS_FACTOR_HOLD_TIGHT);
    outcome = 'hold-tight';
  } else if (accuracy < ACCURACY_THRESHOLD_DOWN) {
    newLevel = Math.max(1, currentLevel - 1);
    newTimeScale = Math.min(MAX_TIME_SCALE, currentTimeScale * TS_FACTOR_DOWN);
    outcome = 'down';
  } else {
    newTimeScale = Math.min(MAX_TIME_SCALE, currentTimeScale * TS_FACTOR_HOLD);
    outcome = 'hold';
  }

  // Round to 4 decimal places to prevent floating point drift
  newTimeScale = Number(newTimeScale.toFixed(4));

  return {
    outcome,
    previousLevel: currentLevel,
    newLevel,
    previousTimeScale: currentTimeScale,
    newTimeScale,
    timePressurePct: calculateTimePressure(newTimeScale),
    accuracy,
    avgSeconds: Number(avgSeconds.toFixed(2)),
    targetSeconds: Number(targetSeconds.toFixed(2)),
  };
};

/**
 * Calculates Time Pressure percentage: 100 / ts, capped at MAX_TIME_PRESSURE_PCT.
 * E.g., ts = 1.0 -> 100%, ts = 0.5 -> 200%, ts = 1.2 -> 83.3%
 */
export const calculateTimePressure = (timeScale, maxPressurePct = MAX_TIME_PRESSURE_PCT) => {
  if (!timeScale || timeScale <= 0) return BASELINE_TIME_PRESSURE_PCT;
  const ceiling = Number.isFinite(Number(maxPressurePct)) && Number(maxPressurePct) > 0
    ? Number(maxPressurePct)
    : MAX_TIME_PRESSURE_PCT;
  return Number(Math.min(100 / timeScale, ceiling).toFixed(1));
};

/**
 * Pressure Index: sum of all track levels + CS quota
 */
export const calculatePressureIndex = (trackLevels = [], csQuota = 2) => {
  const levelsArray = Array.isArray(trackLevels)
    ? trackLevels
    : Object.values(trackLevels || {});
  const levelsSum = levelsArray.reduce((sum, lvl) => sum + (Number(lvl) || 1), 0);
  return levelsSum + (Number(csQuota) || 2);
};
