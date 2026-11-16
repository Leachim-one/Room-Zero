import { BODY_FORGE_COACH_CONFIG } from '../config/bodyForgeCoachConfig.js';

function getSessionTimestampMs(session) {
  const raw = session?.completedAt || session?.date || session?.startedAt;
  const ms = raw ? new Date(raw).getTime() : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

function summarizeExerciseInSession(session, exerciseKey, isHold) {
  const exercises = session?.exercises || [];
  const ex = exercises.find(
    (item) => item.exerciseKey === exerciseKey || item.swappedFrom === exerciseKey
  );
  if (!ex) return null;

  const isSwapAdherence = ex.exerciseKey !== exerciseKey && ex.swappedFrom === exerciseKey;
  const completedSets = (ex.sets || []).filter((s) => s.completed !== false);
  const allSets = completedSets.length > 0 ? completedSets : ex.sets || [];

  let targetSum = 0;
  let actualSum = 0;
  for (const s of allSets) {
    targetSum += isHold ? Number(s.targetHoldSec || 0) : Number(s.targetReps || 0);
    actualSum += isHold ? Number(s.actualHoldSec || 0) : Number(s.actualReps || 0);
  }

  const count = Math.max(1, allSets.length);
  const avgTarget = Math.round(targetSum / count);
  const avgActual = isSwapAdherence ? Math.max(avgTarget, Math.round(actualSum / count)) : Math.round(actualSum / count);
  const rpe = ex.exerciseEffort != null ? Number(ex.exerciseEffort) : Number(session?.overallRPE || 7);

  return {
    timestampMs: getSessionTimestampMs(session),
    avgTarget,
    avgActual,
    rpe,
    isSwapAdherence,
    metTarget: isSwapAdherence || avgActual >= avgTarget,
    beatTarget: !isSwapAdherence && avgActual > avgTarget,
  };
}

/**
 * Computes a deterministic next-session prescription and plain-language "why"
 * for one exercise based on recent completed WorkoutSessions.
 */
export function computeExercisePrescription({
  exerciseKey,
  baseTargetReps = 10,
  baseTargetHoldSec = 30,
  isHold = false,
  recentSessions = [],
  now = new Date(),
}) {
  const cfg = BODY_FORGE_COACH_CONFIG;
  const fallbackTarget = isHold
    ? Math.max(cfg.MIN_HOLD_TARGET_SEC, Number(baseTargetHoldSec) || 30)
    : Math.max(cfg.MIN_REP_TARGET, Number(baseTargetReps) || 10);

  const history = (recentSessions || [])
    .filter((s) => !s.status || s.status === 'completed')
    .map((s) => summarizeExerciseInSession(s, exerciseKey, isHold))
    .filter(Boolean)
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const unit = isHold ? 's hold' : ' reps';
  if (history.length === 0) {
    return {
      exerciseKey,
      targetReps: isHold ? 0 : fallbackTarget,
      targetHoldSec: isHold ? fallbackTarget : 0,
      status: 'baseline',
      why: `Starting baseline at ${fallbackTarget}${unit}. Log clean sets across ${cfg.CONSECUTIVE_SUCCESS_TO_RAISE} sessions to unlock progression.`,
      nextStepHint: `Hit ${fallbackTarget}${unit} for ${cfg.CONSECUTIVE_SUCCESS_TO_RAISE} consecutive sessions.`,
      historyCount: 0,
    };
  }

  const latest = history[0];
  const baseRef = latest.avgTarget > 0 ? latest.avgTarget : fallbackTarget;
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const daysSinceLast = latest.timestampMs > 0 ? (nowMs - latest.timestampMs) / (1000 * 60 * 60 * 24) : 0;

  // 1. Training gap deload check (>= 7 days inactive)
  if (daysSinceLast >= cfg.TRAINING_GAP_DAYS) {
    const rawDeload = baseRef * cfg.GAP_DELOAD_FACTOR;
    const nextVal = isHold
      ? Math.max(cfg.MIN_HOLD_TARGET_SEC, Math.round(rawDeload / 5) * 5)
      : Math.max(cfg.MIN_REP_TARGET, Math.round(rawDeload));
    return {
      exerciseKey,
      targetReps: isHold ? 0 : nextVal,
      targetHoldSec: isHold ? nextVal : 0,
      status: 'deload_gap',
      why: `It has been ${Math.floor(daysSinceLast)} days since your last session, so today's target eases back to ${nextVal}${unit} to restore technique safely.`,
      nextStepHint: 'Re-establish clean range of motion before adding volume.',
      historyCount: history.length,
    };
  }

  // Count consecutive recent successes, surpluses, and misses (swaps count as met)
  let consecutiveMet = 0;
  let consecutiveSurplus = 0;
  let consecutiveMiss = 0;
  for (const item of history) {
    if (item.metTarget) {
      if (consecutiveMiss === 0) consecutiveMet += 1;
    } else if (consecutiveMet === 0) {
      consecutiveMiss += 1;
    } else {
      break;
    }
    if (item.beatTarget && consecutiveMiss === 0 && consecutiveSurplus === consecutiveMet - 1) {
      consecutiveSurplus += 1;
    }
  }

  // 2. Consistent Surplus Progression (>= 2 sessions strictly beating target)
  if (consecutiveSurplus >= cfg.CONSECUTIVE_SUCCESS_TO_RAISE && latest.rpe < cfg.HIGH_RPE_THRESHOLD) {
    const surplusWindow = history.slice(0, consecutiveSurplus);
    const minActualInSurplus = Math.min(...surplusWindow.map((x) => x.avgActual));
    const stepCap = isHold ? cfg.HOLD_STEP_SEC * 2 : cfg.MAX_SINGLE_JUMP_REPS;
    const nextVal = isHold
      ? Math.min(baseRef + stepCap, Math.max(baseRef + cfg.HOLD_STEP_SEC, Math.round(minActualInSurplus / 5) * 5))
      : Math.min(baseRef + stepCap, Math.max(baseRef + cfg.REP_STEP_SMALL, minActualInSurplus));
    return {
      exerciseKey,
      targetReps: isHold ? 0 : nextVal,
      targetHoldSec: isHold ? nextVal : 0,
      status: 'progressed',
      why: `You did ${latest.avgActual} vs a target of ${latest.avgTarget} for ${consecutiveSurplus} sessions, so the next target is ${nextVal}.`,
      nextStepHint: `Lock in clean tempo at ${nextVal}${unit}.`,
      historyCount: history.length,
    };
  }

  // 3. Plateau detection (3+ sessions at identical actuals without beating target)
  if (history.length >= cfg.PLATEAU_SESSIONS) {
    const window3 = history.slice(0, cfg.PLATEAU_SESSIONS);
    const allSameActual = window3.every((x) => x.avgActual === window3[0].avgActual && !x.beatTarget && !x.isSwapAdherence);
    if (allSameActual) {
      return {
        exerciseKey,
        targetReps: isHold ? 0 : baseRef,
        targetHoldSec: isHold ? baseRef : 0,
        status: 'plateau_breaker',
        why: `Logged ${latest.avgActual}${unit} for ${cfg.PLATEAU_SESSIONS} sessions in a row without exceeding target — keep ${baseRef}${unit} with a 3s slow eccentric tempo or push +1 on your final set to break the plateau.`,
        nextStepHint: 'Aim for +1 bonus rep on your last set or swap to a fresh variation.',
        historyCount: history.length,
      };
    }
  }

  // 4. Repeated misses or high RPE reduction
  if (consecutiveMiss >= cfg.CONSECUTIVE_MISS_TO_REDUCE || latest.rpe >= cfg.HIGH_RPE_THRESHOLD) {
    const nextVal = isHold
      ? Math.max(cfg.MIN_HOLD_TARGET_SEC, baseRef - cfg.HOLD_REDUCE_SEC)
      : Math.max(cfg.MIN_REP_TARGET, baseRef - cfg.REP_REDUCE_STEP);
    const reasonPrefix =
      latest.rpe >= cfg.HIGH_RPE_THRESHOLD
        ? `Exertion peaked at RPE ${latest.rpe}/10 last session`
        : `Recent sets fell short of ${baseRef}${unit} for ${consecutiveMiss} consecutive sessions`;
    return {
      exerciseKey,
      targetReps: isHold ? 0 : nextVal,
      targetHoldSec: isHold ? nextVal : 0,
      status: 'adjusted_down',
      why: `${reasonPrefix}, so today's target adjusts to ${nextVal}${unit} to protect form quality.`,
      nextStepHint: `Complete crisp reps at ${nextVal}${unit} under RPE 8.`,
      historyCount: history.length,
    };
  }

  // 5. Two consecutive clean target hits (including valid swaps counted as adherence)
  if (consecutiveMet >= cfg.CONSECUTIVE_SUCCESS_TO_RAISE) {
    const nextVal = isHold ? baseRef + cfg.HOLD_STEP_SEC : baseRef + cfg.REP_STEP_SMALL;
    return {
      exerciseKey,
      targetReps: isHold ? 0 : nextVal,
      targetHoldSec: isHold ? nextVal : 0,
      status: 'progressed',
      why: latest.isSwapAdherence
        ? `Consistent training across your recent swap and target hits unlocks a small step up to ${nextVal}${unit}.`
        : `You hit your target of ${baseRef}${unit} for ${consecutiveMet} consecutive sessions, so today's target progresses to ${nextVal}${unit}.`,
      nextStepHint: `New target: ${nextVal}${unit}.`,
      historyCount: history.length,
    };
  }

  // 6. Single session completed (hold steady before increasing)
  return {
    exerciseKey,
    targetReps: isHold ? 0 : baseRef,
    targetHoldSec: isHold ? baseRef : 0,
    status: 'building_consistency',
    why: latest.beatTarget
      ? `You hit ${latest.avgActual} vs a target of ${latest.avgTarget} last session — repeat that once more to lock in a target increase.`
      : `Solid baseline at ${baseRef}${unit}. Match your target one more session before progressing.`,
    nextStepHint: `1 more session at >= ${baseRef}${unit} to progress.`,
    historyCount: history.length,
  };
}

/**
 * Generates immediate live feedback inside the Workout Chamber after a set is logged.
 */
export function computeLiveSetCoachFeedback({ setNumber, totalSets, targetVal, actualVal, isHold = false }) {
  const unit = isHold ? 's' : ' reps';
  const delta = actualVal - targetVal;
  if (delta > 0) {
    return setNumber >= totalSets
      ? `Final Set ${setNumber}: ${actualVal}${unit} (+${delta} over ${targetVal}). Repeat across 2 sessions to unlock the next target.`
      : `Set ${setNumber} logged at ${actualVal}${unit} (+${delta} above target ${targetVal}). Rest well for Set ${setNumber + 1}.`;
  }
  if (delta === 0) {
    return `Set ${setNumber} right on target (${actualVal}${unit}). Maintain clean tempo on remaining sets.`;
  }
  return `Set ${setNumber} logged at ${actualVal}${unit} (${Math.abs(delta)} below ${targetVal}). Prioritize strict form and full rest.`;
}
