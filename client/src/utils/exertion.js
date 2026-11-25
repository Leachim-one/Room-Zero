/**
 * client/src/utils/exertion.js
 * Deterministic Body Forge exertion model (C4):
 * - Per set: reps or hold seconds only (Detailed mode optionally exposes per-set RPE)
 * - Per exercise: ONE 1-10 anchored effort rating + optional formBrokeDown flag
 * - Per session: ONE overall RPE prefilled from duration-weighted mean -> Foster training load = RPE * min
 */

export const EFFORT_SCALE_ANCHORS = [
  { value: 10, label: '10 — Max', description: 'No reps left (0 in reserve)' },
  { value: 9, label: '9 — Heavy', description: '1 rep left in reserve' },
  { value: 8, label: '8 — Solid', description: '2 reps left in reserve' },
  { value: 7, label: '7 — Clean', description: '3 reps left in reserve' },
  { value: 6, label: '6 or less — Easy', description: 'Easy / 4+ reps in reserve' },
];

export const EXERTION_HELP_COPY = {
  title: 'How Exertion & Training Load Work',
  whyTwoLevels:
    'Exercise-level effort drives progression on that specific movement, while session-level RPE drives recovery, fatigue, and deloads. Session-only scores cannot tell which exercise to progress, and rating every single set adds unnecessary friction—especially hands-free.',
  tiers: [
    {
      label: 'Per Set',
      detail: 'Reps or hold seconds only (prefilled with prescription, editable). Optional Detailed setting unlocks per-set RPE.',
    },
    {
      label: 'Per Exercise',
      detail: 'One 1–10 effort score after the final set (10 = no reps left, 9 = 1 RIR, 8 = 2 RIR, 7 = 3 RIR, ≤6 = easy) plus optional "Form broke down" flag.',
    },
    {
      label: 'Per Session (Foster Load)',
      detail: 'Overall RPE prefilled by the duration-weighted mean of exercise ratings (1-tap adjust). Training Load = Session RPE × Duration (min).',
    },
  ],
};

/**
 * Human-readable anchor label for a 1-10 effort number.
 */
export function getEffortAnchorText(effort) {
  const n = Math.round(Number(effort) || 7);
  if (n >= 10) return '10 — No reps left (0 in reserve)';
  if (n === 9) return '9 — 1 rep in reserve';
  if (n === 8) return '8 — 2 reps in reserve';
  if (n === 7) return '7 — 3 reps in reserve';
  return `${Math.max(1, n)} — Easy (4+ reps in reserve)`;
}

/**
 * Estimates working + rest seconds for one exercise for duration-weighting.
 */
export function estimateExerciseDurationSec(ex) {
  if (!ex || !Array.isArray(ex.sets) || ex.sets.length === 0) return 60;
  let total = 0;
  for (const s of ex.sets) {
    const workSec = ex.isIsometric
      ? Number(s.actualHoldSec || s.targetHoldSec || 30)
      : Number(s.actualReps || s.targetReps || 10) * 4;
    const restSec = Number(s.actualRestSec ?? s.restSec ?? ex.defaultRestSec ?? 60);
    total += Math.max(5, workSec) + Math.max(0, restSec);
  }
  return Math.max(30, total);
}

/**
 * Computes duration-weighted mean RPE (1-10) across rated exercises.
 */
export function computeDurationWeightedRPE(exercises = [], fallback = 7) {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const ex of exercises) {
    const rawEffort =
      ex.exerciseEffort != null
        ? Number(ex.exerciseEffort)
        : deriveLegacyExerciseEffort(ex);

    if (rawEffort == null || Number.isNaN(rawEffort)) continue;
    const clampedEffort = Math.min(10, Math.max(1, rawEffort));
    const weight = estimateExerciseDurationSec(ex);
    weightedSum += clampedEffort * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return Math.min(10, Math.max(1, Math.round(Number(fallback) || 7)));
  }

  return Math.min(10, Math.max(1, Math.round(weightedSum / totalWeight)));
}

/**
 * Foster's session training load (Arbitrary Units = session RPE * minutes).
 */
export function computeFosterTrainingLoad(overallRPE, durationMin) {
  const rpe = Math.min(10, Math.max(1, Number(overallRPE) || 7));
  const mins = Math.max(1, Number(durationMin) || 1);
  return Math.round(rpe * mins);
}

/**
 * Backfills exercise-level effort from legacy per-set RPE logs when missing.
 */
export function deriveLegacyExerciseEffort(ex) {
  if (!ex) return null;
  if (ex.exerciseEffort != null && !Number.isNaN(Number(ex.exerciseEffort))) {
    return Math.min(10, Math.max(1, Number(ex.exerciseEffort)));
  }
  const setRpes = (ex.sets || [])
    .map((s) => Number(s.rpe))
    .filter((v) => !Number.isNaN(v) && v >= 1 && v <= 10);
  if (setRpes.length === 0) return null;
  return setRpes[setRpes.length - 1];
}
