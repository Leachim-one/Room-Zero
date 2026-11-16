/**
 * server/src/utils/exertionMigration.js
 * Normalizes and migrates Body Forge WorkoutSession exertion data into the R1 C4 schema:
 * - Per set: reps/hold + restSkipped / shortenedRest metadata (per-set rpe optional)
 * - Per exercise: exerciseEffort (1-10), formBrokeDown, verificationStatus
 * - Per session: overallRPE (duration-weighted mean), sessionLoad (Foster's RPE * minutes), rpeMode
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

export function computeDurationWeightedRPE(exercises = [], fallback = 7) {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const ex of exercises) {
    const effort = ex.exerciseEffort != null ? Number(ex.exerciseEffort) : null;
    if (effort == null || Number.isNaN(effort)) continue;
    const clamped = Math.min(10, Math.max(1, effort));
    const weight = estimateExerciseDurationSec(ex);
    weightedSum += clamped * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return Math.min(10, Math.max(1, Math.round(Number(fallback) || 7)));
  }

  return Math.min(10, Math.max(1, Math.round(weightedSum / totalWeight)));
}

export function computeFosterTrainingLoad(overallRPE, durationMin) {
  const rpe = Math.min(10, Math.max(1, Number(overallRPE) || 7));
  const mins = Math.max(1, Number(durationMin) || 1);
  return Math.round(rpe * mins);
}

/**
 * Validates a logged set volume input (reps or hold seconds).
 * Accepts finite integers >= 0 (0 is allowed; values > targetReps are allowed).
 * Rejects negative numbers, NaN, non-numeric strings, and non-integers (floats).
 */
export function validateLoggedSetInput(rawValue) {
  if (rawValue === '' || rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
    return { valid: false, value: null, error: 'Value must be a whole number >= 0.' };
  }
  const num = typeof rawValue === 'number' ? rawValue : Number(String(rawValue).trim());
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    return { valid: false, value: null, error: 'Reps/hold must be a whole integer >= 0 (no negatives or decimals).' };
  }
  return { valid: true, value: num, error: null };
}

/**
 * Pure normalization function turning both R1 payloads and legacy dual-RPE payloads
 * into consistent session structures without losing historical set records.
 */
export function normalizeSessionExertionPayload({
  exercises = [],
  overallRPE = null,
  durationMin = 30,
  rpeMode = 'quick',
}) {
  let shortenedRestSetsCount = 0;
  let formBrokeDownCount = 0;
  let hasUnverifiedAsPrescribed = false;

  const normalizedExercises = (exercises || []).map((ex) => {
    const sets = (ex.sets || []).map((s) => {
      const restSkipped = Boolean(s.restSkipped);
      const shortenedRest = Boolean(s.shortenedRest || restSkipped);
      if (shortenedRest) shortenedRestSetsCount += 1;

      const parsedRpe =
        s.rpe != null && !Number.isNaN(Number(s.rpe))
          ? Math.min(10, Math.max(1, Number(s.rpe)))
          : null;

      const targetRepsVal = s.targetReps != null ? Math.max(0, Math.round(Number(s.targetReps) || 0)) : 10;
      const actualRepsCheck = validateLoggedSetInput(s.actualReps ?? 0);
      const targetHoldVal = s.targetHoldSec != null ? Math.max(0, Math.round(Number(s.targetHoldSec) || 0)) : 0;
      const actualHoldCheck = validateLoggedSetInput(s.actualHoldSec ?? 0);

      return {
        ...s,
        targetReps: targetRepsVal,
        actualReps: actualRepsCheck.valid ? actualRepsCheck.value : 0,
        targetHoldSec: targetHoldVal,
        actualHoldSec: actualHoldCheck.valid ? actualHoldCheck.value : 0,
        rpe: parsedRpe,
        restSkipped,
        shortenedRest,
        actualRestSec:
          s.actualRestSec != null && !Number.isNaN(Number(s.actualRestSec))
            ? Math.max(0, Number(s.actualRestSec))
            : null,
      };
    });

    const setRpes = sets.map((s) => s.rpe).filter((v) => v != null);
    let derivedEffort =
      ex.exerciseEffort != null && !Number.isNaN(Number(ex.exerciseEffort))
        ? Math.min(10, Math.max(1, Number(ex.exerciseEffort)))
        : null;

    if (derivedEffort == null && setRpes.length > 0) {
      derivedEffort = Math.max(...setRpes);
    }
    if (derivedEffort == null && overallRPE != null && !Number.isNaN(Number(overallRPE))) {
      derivedEffort = Math.min(10, Math.max(1, Number(overallRPE)));
    }

    const formBrokeDown = Boolean(ex.formBrokeDown);
    if (formBrokeDown) formBrokeDownCount += 1;

    const verificationStatus =
      ex.verificationStatus === 'unverified_as_prescribed'
        ? 'unverified_as_prescribed'
        : 'verified';
    if (verificationStatus === 'unverified_as_prescribed') {
      hasUnverifiedAsPrescribed = true;
    }

    return {
      ...ex,
      sets,
      exerciseEffort: derivedEffort,
      formBrokeDown,
      verificationStatus,
    };
  });

  const resolvedOverallRPE =
    overallRPE != null && !Number.isNaN(Number(overallRPE))
      ? Math.min(10, Math.max(1, Number(overallRPE)))
      : computeDurationWeightedRPE(normalizedExercises, 7);

  const safeDurationMin = Math.max(1, Number(durationMin) || 30);
  const sessionLoad = computeFosterTrainingLoad(resolvedOverallRPE, safeDurationMin);

  return {
    exercises: normalizedExercises,
    overallRPE: resolvedOverallRPE,
    durationMin: safeDurationMin,
    sessionLoad,
    rpeMode: rpeMode === 'detailed' ? 'detailed' : 'quick',
    shortenedRestSetsCount,
    formBrokeDownCount,
    hasUnverifiedAsPrescribed,
  };
}

/**
 * Idempotently migrates persisted WorkoutSession documents lacking R1 exertion/load fields.
 */
export async function migrateLegacyWorkoutSessions(WorkoutSessionModel) {
  const cursor = WorkoutSessionModel.find({
    $or: [
      { sessionLoad: { $exists: false } },
      { sessionLoad: null },
      { 'exercises.exerciseEffort': { $exists: false } },
    ],
  }).cursor();

  let updated = 0;
  for await (const doc of cursor) {
    const plainExercises = (doc.exercises || []).map((e) => (e.toObject ? e.toObject() : e));
    const normalized = normalizeSessionExertionPayload({
      exercises: plainExercises,
      overallRPE: doc.overallRPE,
      durationMin: doc.durationMin,
      rpeMode: doc.rpeMode || 'quick',
    });

    doc.exercises = normalized.exercises;
    doc.overallRPE = normalized.overallRPE;
    doc.sessionLoad = normalized.sessionLoad;
    doc.shortenedRestSetsCount = normalized.shortenedRestSetsCount;
    doc.hasUnverifiedAsPrescribed = normalized.hasUnverifiedAsPrescribed;
    if (!doc.rpeMode) doc.rpeMode = normalized.rpeMode;

    await doc.save();
    updated += 1;
  }

  return { updated };
}
