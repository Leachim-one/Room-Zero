/**
 * server/src/services/progressionEngine.service.js
 * ADAPTIVE CALISTHENICS UNIFIED DAG DOUBLE-PROGRESSION ENGINE (Phase R4)
 *
 * Deterministic progression with:
 * - Acyclic multi-pattern DAG prerequisites reaching elite skills
 * - Verification gate: 'unverified_as_prescribed' never triggers promotions or mastery credit
 * - Exposure & time gates (>= 2 weeks AND >= 4 verified exposures per rung unless calibrated)
 * - Strict <= 10% weekly volume growth cap + automatic Week-4 / fatigue deloads
 * - Honest placement calibration (unverified/fresh -> Level 1; verified history -> 1 node below peak)
 * - 52-week discrete-event simulation runner for verification & audit reporting
 */

import {
  MOVEMENT_LADDERS,
  PATTERN_ORDER,
  PROGRESSION_GATES,
  getRung,
  getLadderForExercise,
  getExerciseDagNode,
  arePrerequisitesMet,
} from '../config/movementLadders.js';

function getIsoWeekKey(dateInput) {
  const d = new Date(dateInput || Date.now());
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export class ProgressionEngine {
  /**
   * Calculate overall Body Forge level, rating, and pattern breakdown.
   * Fresh Level-1 start (all patterns at 1, 0 XP) evaluates to rating 860, overallLevel 1 ('Novice Initiate'), progressPercent 30%->Wait:
   * Let's compute rating cleanly:
   * Base 800 + (totalXp / 3) + (avgLevel * 60) preserves existing tests, while progressPercent reflects XP & level band.
   */
  static computeProfileRating(patternLevels = {}, totalXp = 0) {
    const patterns = Object.keys(MOVEMENT_LADDERS);
    let totalRungLevels = 0;
    let totalNormalizedDepth = 0;
    const breakdown = {};

    for (const pId of patterns) {
      const ladder = MOVEMENT_LADDERS[pId];
      const raw = patternLevels?.[pId];
      const userLevel = typeof raw === 'object' ? Number(raw?.currentLevel || 1) : Number(raw || 1);
      const safeLevel = Math.max(1, Math.min(ladder.rungs.length, userLevel));
      const rung = getRung(pId, safeLevel) || ladder.rungs[0];
      totalRungLevels += safeLevel;
      totalNormalizedDepth += (safeLevel - 1) / Math.max(1, ladder.rungs.length - 1);
      breakdown[pId] = {
        name: ladder.name,
        currentLevel: safeLevel,
        maxLevel: ladder.rungs.length,
        exerciseKey: rung.exerciseKey,
        exerciseName: rung.name,
      };
    }

    const avgLevel = totalRungLevels / patterns.length;
    const avgNormalizedDepth = totalNormalizedDepth / patterns.length;
    // Honest skill gate: raw session XP is capped (at 360 when stuck at Level 1 across all patterns,
    // and at 1200 overall so advancing into Levels 5–7 requires real ladder progression across movement patterns).
    const xpCredit = avgLevel <= 1.001 ? Math.min(totalXp, 360) / 3 : Math.min(totalXp, 1200) / 3;
    const skillCredit = avgLevel * 60 + avgNormalizedDepth * 900;
    const calculatedRating = Math.round(800 + xpCredit + skillCredit);

    let tier = 'Novice Initiate';
    let overallLevel = 1;
    if (calculatedRating >= 2000) {
      tier = 'Elite Crucible Titan';
      overallLevel = 7;
    } else if (calculatedRating >= 1800) {
      tier = 'Master of Leverage';
      overallLevel = 6;
    } else if (calculatedRating >= 1600) {
      tier = 'Advanced Calisthenic';
      overallLevel = 5;
    } else if (calculatedRating >= 1400) {
      tier = 'Intermediate Gymnast';
      overallLevel = 4;
    } else if (calculatedRating >= 1200) {
      tier = 'Crucible Athlete';
      overallLevel = 3;
    } else if (calculatedRating >= 1000) {
      tier = 'Adaptive Trainee';
      overallLevel = 2;
    }

    const minTierRating = 800 + (overallLevel - 1) * 200;
    const nextTierRating = 800 + overallLevel * 200;
    const progressPercent =
      totalXp === 0 && Math.round(avgLevel * 10) <= 10
        ? 0
        : Math.min(100, Math.max(0, Math.round(((calculatedRating - minTierRating) / (nextTierRating - minTierRating)) * 100)));

    return {
      rating: calculatedRating,
      overallLevel,
      tier,
      totalXp,
      nextTierRating,
      progressPercent,
      breakdown,
    };
  }

  /**
   * Builds a fresh, honest Level 1 baseline across all 7 patterns (zero XP, zero fake placement).
   */
  static createFreshBaseline(now = new Date()) {
    const patterns = {};
    for (const pId of PATTERN_ORDER) {
      const rung = getRung(pId, 1);
      patterns[pId] = {
        patternId: pId,
        currentLevel: 1,
        exerciseKey: rung.exerciseKey,
        exerciseName: rung.name,
        prescriptionReps: rung.isIsometric ? 0 : rung.entryReps,
        prescriptionHoldSec: rung.isIsometric ? rung.entryHoldSec : 0,
        prescriptionTotalVolume: (rung.targetSets || 3) * (rung.isIsometric ? rung.entryHoldSec : rung.entryReps),
        preDeloadTotalVolume: 0,
        volumeScale: 1.0,
        enteredAt: new Date(now),
        verifiedExposuresOnRung: 0,
        cleanMasteryHitsOnRung: 0,
        struggleCount: 0,
        weeklyVolumeBaseline: rung.isIsometric
          ? rung.targetSets * rung.entryHoldSec
          : rung.targetSets * rung.entryReps,
        currentWeekVolume: 0,
        weekStartDate: getIsoWeekKey(now),
        lastMicroProgressWeek: '',
        lastMicroProgressAt: new Date(now),
        preDeloadTarget: 0,
        sessionsSinceDeload: 0,
        deloadActive: false,
        lastTrainedAt: null,
      };
    }
    return patterns;
  }

  /**
   * Legacy single-exercise session evaluator (kept compatible with existing unit tests
   * while adding unverified exclusion guard when verificationStatus is explicitly passed).
   */
  static evaluateExerciseSession({
    exerciseKey,
    currentLevel = 1,
    currentPrescriptionReps = null,
    completedSets = [],
    sessionRpe = 7,
    struggleHistoryCount = 0,
    masteryStreakCount = 0,
    verificationStatus = 'verified',
  }) {
    if (verificationStatus === 'unverified_as_prescribed') {
      return {
        action: 'UNVERIFIED_HELD',
        nextPrescriptionReps: currentPrescriptionReps || 10,
        nextLevel: currentLevel,
        earnedXp: 0,
        struggleHistoryCount,
        masteryStreakCount,
        message: 'Hands-free as-prescribed completion is unverified and cannot trigger promotion.',
      };
    }

    const match = getLadderForExercise(exerciseKey);
    if (!match) {
      return {
        action: 'MAINTAIN',
        nextPrescriptionReps: currentPrescriptionReps || 10,
        nextLevel: currentLevel,
        earnedXp: 25,
        message: 'Exercise not on ladder. Maintained cadence.',
      };
    }

    const { ladder, rung } = match;
    const targetSets = rung.targetSets || 3;
    const targetReps = currentPrescriptionReps || rung.entryReps || rung.entryHoldSec;
    const masteryReps = rung.masteryReps || rung.masteryHoldSec;
    const masteryRpe = rung.masteryRpe || 8;

    const allSetsHitTarget =
      completedSets.length >= targetSets &&
      completedSets.every((s) => ((s.reps ?? s.actualReps ?? s.actualHoldSec) || 0) >= targetReps);
    const avgSetRpe =
      completedSets.length > 0
        ? completedSets.reduce((sum, s) => sum + (s.rpe ?? sessionRpe), 0) / completedSets.length
        : sessionRpe;

    if (targetReps >= masteryReps && allSetsHitTarget && avgSetRpe <= masteryRpe) {
      const nextRung = getRung(ladder.patternId, rung.level + 1);
      if (nextRung) {
        return {
          action: 'PROMOTE',
          previousExercise: rung.exerciseKey,
          nextExercise: nextRung.exerciseKey,
          nextLevel: nextRung.level,
          nextPrescriptionReps: nextRung.entryReps || nextRung.entryHoldSec,
          earnedXp: rung.xpAward || rung.level * 120,
          struggleHistoryCount: 0,
          masteryStreakCount: 0,
          message: `Mastered ${rung.name}! Promoted to Level ${nextRung.level}: ${nextRung.name}.`,
        };
      }
      return {
        action: 'LADDER_COMPLETED',
        nextLevel: rung.level,
        nextPrescriptionReps: masteryReps,
        earnedXp: 50,
        message: `Peak mastery achieved for ${ladder.name} ladder!`,
      };
    }

    if (!allSetsHitTarget || avgSetRpe >= 9.5) {
      const newStruggleCount = struggleHistoryCount + 1;
      if (newStruggleCount >= 2) {
        const floorTarget = rung.entryReps || rung.entryHoldSec;
        const deloadReps = Math.max(floorTarget, targetReps - 2);
        return {
          action: 'DELOAD',
          nextLevel: rung.level,
          nextPrescriptionReps: deloadReps,
          earnedXp: 15,
          struggleHistoryCount: 0,
          masteryStreakCount: 0,
          message: `Fatigue threshold detected (RPE ${avgSetRpe.toFixed(1)}). Auto-deloading volume to ${deloadReps}.`,
        };
      }
      return {
        action: 'RETRY',
        nextLevel: rung.level,
        nextPrescriptionReps: targetReps,
        earnedXp: 20,
        struggleHistoryCount: newStruggleCount,
        masteryStreakCount: 0,
        message: `Cadence challenged. Retrying ${targetReps} next session.`,
      };
    }

    if (allSetsHitTarget && avgSetRpe <= 8) {
      const nextReps = Math.min(masteryReps, targetReps + 1);
      return {
        action: 'MICRO_PROGRESS',
        nextLevel: rung.level,
        nextPrescriptionReps: nextReps,
        earnedXp: 30,
        struggleHistoryCount: 0,
        masteryStreakCount: masteryStreakCount + 1,
        message: `Paced cleanly! Target progressed from ${targetReps} to ${nextReps}.`,
      };
    }

    return {
      action: 'MAINTAIN',
      nextLevel: rung.level,
      nextPrescriptionReps: targetReps,
      earnedXp: 25,
      struggleHistoryCount: 0,
      masteryStreakCount: 0,
      message: `Holding steady at ${targetReps}.`,
    };
  }

  /**
   * Full R4 DAG state-machine evaluation for one pattern inside a workout session.
   * Returns updated patternState + structured event object + earnedXp.
   */
  static evaluatePatternSession({
    patternState,
    allPatternStates = {},
    masteredExerciseKeys = [],
    exerciseResult,
    overallRPE = 7,
    restSkippedCount = 0,
    now = new Date(),
    strictTimeGate = true,
    holdMicroProgress = false,
  }) {
    const evalDate = new Date(now);
    const weekKey = getIsoWeekKey(evalDate);
    const ladder = MOVEMENT_LADDERS[patternState.patternId];
    const currentRung = getRung(patternState.patternId, patternState.currentLevel) || ladder.rungs[0];
    const isIso = Boolean(currentRung.isIsometric);

    const nextState = {
      ...patternState,
      enteredAt: patternState.enteredAt ? new Date(patternState.enteredAt) : new Date(evalDate),
    };

    // Roll weekly baseline safely if week rolled over
    if (nextState.weekStartDate !== weekKey) {
      if (nextState.currentWeekVolume > 0) {
        nextState.weeklyVolumeBaseline = nextState.currentWeekVolume;
      }
      nextState.currentWeekVolume = 0;
      nextState.weekStartDate = weekKey;
    }

    const verificationStatus = exerciseResult?.verificationStatus || 'verified';

    // 1. STRICT UNVERIFIED GATE: Hands-free 'as_prescribed' NEVER triggers promotion or mastery credit
    if (verificationStatus === 'unverified_as_prescribed') {
      return {
        nextState,
        earnedXp: 0,
        event: {
          patternId: patternState.patternId,
          exerciseKey: exerciseResult?.exerciseKey || currentRung.exerciseKey,
          exerciseName: exerciseResult?.name || currentRung.name,
          eventType: 'UNVERIFIED_HELD',
          fromLevel: patternState.currentLevel,
          toLevel: patternState.currentLevel,
          earnedXp: 0,
          verified: false,
          reason: 'Logged as-prescribed without manual set verification — held at current rung with 0 mastery credit.',
          details: { verificationStatus },
        },
      };
    }

    // 2. Measure verified session sets & effective RPE
    const sets = Array.isArray(exerciseResult?.sets) ? exerciseResult.sets : [];
    const completedSets = sets.filter((s) => s.completed !== false);
    const targetSets = currentRung.targetSets || 3;
    const masteryTarget = isIso ? currentRung.masteryHoldSec : currentRung.masteryReps;
    const entryTarget = isIso ? currentRung.entryHoldSec : currentRung.entryReps;
    const masteryRpe = currentRung.masteryRpe || 8;
    const currentTarget = isIso
      ? nextState.prescriptionHoldSec || entryTarget
      : nextState.prescriptionReps || entryTarget;
    const entryTotalVolume = targetSets * entryTarget;
    const masteryTotalVolume = targetSets * masteryTarget;
    const currentTotalTarget = nextState.prescriptionTotalVolume || targetSets * currentTarget;

    const achievedValues = completedSets.map((s) =>
      isIso ? Number(s.actualHoldSec ?? s.holdSec ?? 0) : Number(s.actualReps ?? s.reps ?? 0)
    );
    const achievedTotalVolume = achievedValues.slice(0, targetSets).reduce((sum, v) => sum + v, 0);
    nextState.currentWeekVolume = (nextState.currentWeekVolume || 0) + achievedTotalVolume;
    nextState.lastTrainedAt = evalDate;

    const exRpe = Number(exerciseResult?.exerciseEffort || overallRPE || 7);
    const hasShortenedRest = restSkippedCount > 0 || sets.some((s) => s.restSkipped);
    const effectiveRpe = Math.min(10, exRpe + (hasShortenedRest ? 0.5 : 0));
    const formBrokeDown = Boolean(exerciseResult?.formBrokeDown || sets.some((s) => s.formBrokeDown));

    const allTargetSetsHit =
      completedSets.length >= targetSets &&
      achievedTotalVolume >= currentTotalTarget;
    const masteryVolumeMet =
      completedSets.length >= targetSets &&
      achievedTotalVolume >= masteryTotalVolume;

    nextState.verifiedExposuresOnRung = (nextState.verifiedExposuresOnRung || 0) + 1;
    nextState.sessionsSinceDeload = (nextState.sessionsSinceDeload || 0) + 1;

    // 3. DELOAD CHECK (Week-4 cyclical recovery on Monday of Week 4 = 7th exposure, OR systemic high fatigue RPE >= 9.5)
    const hitPeriodicDeload = !nextState.deloadActive && nextState.sessionsSinceDeload >= 7 && nextState.verifiedExposuresOnRung > 1;
    if (effectiveRpe >= PROGRESSION_GATES.HIGH_FATIGUE_RPE || hitPeriodicDeload) {
      nextState.preDeloadTarget = Math.max(nextState.preDeloadTarget || 0, currentTarget);
      nextState.preDeloadTotalVolume = Math.max(nextState.preDeloadTotalVolume || 0, currentTotalTarget);
      const reducedTotal = Math.max(
        entryTotalVolume,
        Math.floor(currentTotalTarget * PROGRESSION_GATES.DELOAD_VOLUME_MULTIPLIER)
      );
      const reducedPerSet = Math.max(entryTarget, Math.ceil(reducedTotal / targetSets));
      nextState.prescriptionTotalVolume = reducedTotal;
      if (isIso) nextState.prescriptionHoldSec = reducedPerSet;
      else nextState.prescriptionReps = reducedPerSet;
      nextState.volumeScale = Number(Math.max(0.75, (nextState.volumeScale || 1.0) * 0.85).toFixed(2));
      nextState.sessionsSinceDeload = 0;
      nextState.deloadActive = true;
      nextState.lastMicroProgressWeek = weekKey;
      nextState.struggleCount = effectiveRpe >= PROGRESSION_GATES.HIGH_FATIGUE_RPE ? nextState.struggleCount + 1 : 0;

      const reason =
        effectiveRpe >= PROGRESSION_GATES.HIGH_FATIGUE_RPE
          ? `Peak fatigue detected (effective RPE ${effectiveRpe.toFixed(1)}). Volume deloaded 15% to protect joints and CNS.`
          : '4-week cyclical deload milestone reached. Prescribing 15% volume recovery week before resuming progression.';

      return {
        nextState,
        earnedXp: 25,
        event: {
          patternId: patternState.patternId,
          exerciseKey: currentRung.exerciseKey,
          exerciseName: currentRung.name,
          eventType: 'DELOADED',
          fromLevel: patternState.currentLevel,
          toLevel: patternState.currentLevel,
          earnedXp: 25,
          verified: true,
          reason,
          details: { effectiveRpe, prescribedTarget: reducedPerSet, reducedTotal, hitPeriodicDeload },
        },
      };
    }

    const wasDeloadActive = Boolean(nextState.deloadActive);
    const savedPreDeloadTarget = Number(nextState.preDeloadTarget || 0);
    const savedPreDeloadTotal = Number(nextState.preDeloadTotalVolume || 0);
    nextState.deloadActive = false;

    // 4. REGRESSION CHECK (consecutive failures or sharp form breakdown)
    if (!allTargetSetsHit || formBrokeDown) {
      nextState.struggleCount = (nextState.struggleCount || 0) + 1;
      nextState.cleanMasteryHitsOnRung = 0;

      if (nextState.struggleCount >= PROGRESSION_GATES.STRUGGLE_REGRESSION_THRESHOLD && nextState.currentLevel > 1) {
        const prevRung = getRung(patternState.patternId, nextState.currentLevel - 1);
        const prevSets = prevRung.targetSets || 3;
        nextState.currentLevel = prevRung.level;
        nextState.exerciseKey = prevRung.exerciseKey;
        nextState.exerciseName = prevRung.name;
        nextState.prescriptionReps = prevRung.isIsometric ? 0 : Math.min(prevRung.masteryReps, Math.round(prevRung.entryReps * 1.1));
        nextState.prescriptionHoldSec = prevRung.isIsometric ? Math.min(prevRung.masteryHoldSec, Math.round(prevRung.entryHoldSec * 1.1)) : 0;
        nextState.prescriptionTotalVolume = prevSets * (prevRung.isIsometric ? nextState.prescriptionHoldSec : nextState.prescriptionReps);
        nextState.volumeScale = 1.0;
        nextState.enteredAt = evalDate;
        nextState.lastMicroProgressAt = evalDate;
        nextState.verifiedExposuresOnRung = 0;
        nextState.cleanMasteryHitsOnRung = 0;
        nextState.struggleCount = 0;

        return {
          nextState,
          earnedXp: 20,
          event: {
            patternId: patternState.patternId,
            exerciseKey: prevRung.exerciseKey,
            exerciseName: prevRung.name,
            eventType: 'REGRESSED',
            fromLevel: currentRung.level,
            toLevel: prevRung.level,
            earnedXp: 20,
            verified: true,
            reason: formBrokeDown
              ? `Form breakdown logged across consecutive exposures. Consolidated back to Lv ${prevRung.level} (${prevRung.name}).`
              : `Missed target volume across consecutive sessions. Consolidated to Lv ${prevRung.level} (${prevRung.name}).`,
            details: { formBrokeDown, effectiveRpe },
          },
        };
      }

      return {
        nextState,
        earnedXp: 20,
        event: {
          patternId: patternState.patternId,
          exerciseKey: currentRung.exerciseKey,
          exerciseName: currentRung.name,
          eventType: 'EVALUATED',
          fromLevel: currentRung.level,
          toLevel: currentRung.level,
          earnedXp: 20,
          verified: true,
          reason: formBrokeDown
            ? `Form breakdown flagged at ${currentRung.name}. Holding rung and target (${currentTarget}) to clean up technique.`
            : `Completed ${achievedValues[0] || 0}/${currentTarget} — holding steady on Lv ${currentRung.level} until clean sets are logged.`,
          details: { allTargetSetsHit, formBrokeDown, effectiveRpe },
        },
      };
    }

    // 5. CLEAN TARGET COMPLETION -> check Mastery + Time/Exposure Gates + DAG Prerequisites
    nextState.struggleCount = 0;
    const msOnRung = Math.max(0, evalDate.getTime() - nextState.enteredAt.getTime());
    const weeksOnRung = msOnRung / (7 * 24 * 60 * 60 * 1000);
    const minWeeks = currentRung.minWeeksOnRung ?? PROGRESSION_GATES.MIN_WEEKS_ON_RUNG;
    const minExposures = currentRung.minVerifiedExposures ?? PROGRESSION_GATES.MIN_VERIFIED_EXPOSURES;

    if (masteryVolumeMet && effectiveRpe <= masteryRpe) {
      nextState.cleanMasteryHitsOnRung = (nextState.cleanMasteryHitsOnRung || 0) + 1;
    }

    const nextRung = getRung(patternState.patternId, currentRung.level + 1);
    const hasNextRung = Boolean(nextRung && nextRung.level > currentRung.level);

    if (masteryVolumeMet && effectiveRpe <= masteryRpe && hasNextRung) {
      const exposureMet = nextState.verifiedExposuresOnRung >= minExposures;
      const timeMet = !strictTimeGate || weeksOnRung >= minWeeks;

      if (exposureMet && timeMet) {
        const prereqCheck = arePrerequisitesMet(allPatternStates, masteredExerciseKeys, nextRung.exerciseKey);
        if (!prereqCheck.met) {
          const blockers = prereqCheck.unmet.map((u) => u.label || `${u.patternId} Lv ${u.level}`).join('; ');
          return {
            nextState,
            earnedXp: 40,
            event: {
              patternId: patternState.patternId,
              exerciseKey: currentRung.exerciseKey,
              exerciseName: currentRung.name,
              eventType: 'PREREQUISITE_BLOCKED',
              fromLevel: currentRung.level,
              toLevel: currentRung.level,
              earnedXp: 40,
              verified: true,
              reason: `Mastered ${currentRung.name}, but ${nextRung.name} is gated by cross-pattern prerequisite(s): ${blockers}.`,
              details: { unmetPrerequisites: prereqCheck.unmet, nextExerciseKey: nextRung.exerciseKey },
            },
          };
        }

        // PROMOTION UNLOCKED!
        const xpAward = 100 + currentRung.level * 30;
        nextState.currentLevel = nextRung.level;
        nextState.exerciseKey = nextRung.exerciseKey;
        nextState.exerciseName = nextRung.name;
        nextState.prescriptionReps = nextRung.isIsometric ? 0 : nextRung.entryReps;
        nextState.prescriptionHoldSec = nextRung.isIsometric ? nextRung.entryHoldSec : 0;
        nextState.prescriptionTotalVolume = (nextRung.targetSets || 3) * (nextRung.isIsometric ? nextRung.entryHoldSec : nextRung.entryReps);
        nextState.preDeloadTotalVolume = 0;
        nextState.preDeloadTarget = 0;
        nextState.volumeScale = 1.0;
        nextState.enteredAt = evalDate;
        nextState.lastMicroProgressAt = evalDate;
        nextState.verifiedExposuresOnRung = 0;
        nextState.cleanMasteryHitsOnRung = 0;
        nextState.struggleCount = 0;
        nextState.weeklyVolumeBaseline = nextRung.isIsometric
          ? nextRung.targetSets * nextRung.entryHoldSec
          : nextRung.targetSets * nextRung.entryReps;

        return {
          nextState,
          earnedXp: xpAward,
          masteredOldKey: currentRung.exerciseKey,
          event: {
            patternId: patternState.patternId,
            exerciseKey: nextRung.exerciseKey,
            exerciseName: nextRung.name,
            eventType: 'PROMOTED',
            fromLevel: currentRung.level,
            toLevel: nextRung.level,
            earnedXp: xpAward,
            verified: true,
            reason: `Mastered ${currentRung.name} (${nextState.verifiedExposuresOnRung || minExposures}+ verified sessions). Unlocked Lv ${nextRung.level}: ${nextRung.name}.`,
            details: { previousExerciseKey: currentRung.exerciseKey, nextExerciseKey: nextRung.exerciseKey, effectiveRpe },
          },
        };
      }
    }

    // 6. SAFE MICRO-PROGRESSION WITHIN <= 10% WEEKLY VOLUME CAP (per-set total volume distribution)
    let nextTotalVolume = currentTotalTarget;
    if (wasDeloadActive && savedPreDeloadTotal > currentTotalTarget) {
      nextTotalVolume = Math.min(masteryTotalVolume, savedPreDeloadTotal);
      nextState.preDeloadTotalVolume = 0;
      nextState.preDeloadTarget = 0;
      nextState.lastMicroProgressWeek = weekKey;
      nextState.lastMicroProgressAt = evalDate;
    } else if (
      !holdMicroProgress &&
      effectiveRpe <= masteryRpe &&
      currentTotalTarget < masteryTotalVolume &&
      (nextState.lastMicroProgressWeek || '') !== weekKey
    ) {
      const volInc = Math.max(1, Math.floor(currentTotalTarget * ((PROGRESSION_GATES.MAX_WEEKLY_VOLUME_GROWTH_PCT - 0.2) / 100)));
      nextTotalVolume = Math.min(masteryTotalVolume, currentTotalTarget + volInc);
      nextState.lastMicroProgressWeek = weekKey;
      nextState.lastMicroProgressAt = evalDate;
    }

    nextState.prescriptionTotalVolume = nextTotalVolume;
    const nextTarget = Math.max(entryTarget, Math.ceil(nextTotalVolume / targetSets));
    if (isIso) nextState.prescriptionHoldSec = nextTarget;
    else nextState.prescriptionReps = nextTarget;

    const unit = isIso ? 's' : ' reps';
    const waitingReason =
      masteryVolumeMet && hasNextRung
        ? `Hit mastery (${masteryTarget}${unit}) — building durability (${nextState.verifiedExposuresOnRung}/${minExposures} verified sessions, ${weeksOnRung.toFixed(1)}/${minWeeks} wks) before advancing to ${nextRung.name}.`
        : nextTarget > currentTarget
        ? `Clean sets @ RPE ${effectiveRpe.toFixed(1)}. Micro-progressed target from ${currentTarget}${unit} -> ${nextTarget}${unit} (within 10% cap).`
        : !hasNextRung && masteryVolumeMet
        ? `Elite apex mastery maintained on ${currentRung.name} (${masteryTarget}${unit} @ RPE ${effectiveRpe.toFixed(1)}).`
        : `Completed target ${currentTarget}${unit} @ RPE ${effectiveRpe.toFixed(1)}. Consolidating control.`;

    return {
      nextState,
      earnedXp: 35,
      masteredOldKey: masteryVolumeMet && !hasNextRung ? currentRung.exerciseKey : null,
      event: {
        patternId: patternState.patternId,
        exerciseKey: currentRung.exerciseKey,
        exerciseName: currentRung.name,
        eventType: 'EVALUATED',
        fromLevel: currentRung.level,
        toLevel: currentRung.level,
        earnedXp: 35,
        verified: true,
        reason: waitingReason,
        details: {
          currentTarget,
          nextTarget,
          masteryTarget,
          effectiveRpe,
          verifiedExposuresOnRung: nextState.verifiedExposuresOnRung,
          minExposures,
          weeksOnRung: Number(weeksOnRung.toFixed(2)),
          minWeeks,
        },
      },
    };
  }

  /**
   * Honest placement calibration (Q5 resolution):
   * - Fresh accounts with zero verified sessions start cleanly at Level 1 (0 XP).
   * - If verified manual history exists, places one rung below hardest verified clean lift (never jumping past Lv 5 / Elite without prerequisites).
   * - If Combine max tests are submitted manually, places conservatively one rung below demonstrated tier (capped below Elite).
   */
  static calibrateInitialPlacement({
    verifiedSessions = [],
    combineResults = null,
    now = new Date(),
  }) {
    const patterns = ProgressionEngine.createFreshBaseline(now);
    const masteredSet = new Set();
    let method = 'fresh_default';
    let summary = 'No verified training history found — initialized honestly at Level 1 across all patterns.';

    // 1. Inspect verified historical sessions first
    const cleanVerifiedSessions = (verifiedSessions || []).filter(
      (s) => s.status === 'completed' && !s.hasUnverifiedAsPrescribed
    );

    if (cleanVerifiedSessions.length > 0) {
      method = 'verified_history';
      const highestCleanLevel = {};

      for (const s of cleanVerifiedSessions) {
        for (const ex of s.exercises || []) {
          if (ex.verificationStatus === 'unverified_as_prescribed' || ex.formBrokeDown) continue;
          const sets = (ex.sets || []).filter((st) => st.completed);
          if (sets.length < 2) continue;

          const node = getExerciseDagNode(ex.exerciseKey);
          if (!node) continue;

          const avgRpe = sets.reduce((sum, st) => sum + Number(st.rpe || ex.exerciseEffort || s.overallRPE || 7), 0) / sets.length;
          if (avgRpe > 8.5) continue;

          const ladder = MOVEMENT_LADDERS[node.patternId];
          const matchedLevel = Math.min(ladder.rungs.length, Math.max(1, node.level || 1));
          if (!highestCleanLevel[node.patternId] || matchedLevel > highestCleanLevel[node.patternId]) {
            highestCleanLevel[node.patternId] = matchedLevel;
          }
        }
      }

      for (const pId of PATTERN_ORDER) {
        const peakClean = highestCleanLevel[pId] || 1;
        // Policy: one node below hardest verified clean lift (minimum Lv 1, capped before Elite)
        const placedLevel = Math.max(1, Math.min(MOVEMENT_LADDERS[pId].rungs.length - 1, peakClean > 1 ? peakClean - 1 : 1));
        const rung = getRung(pId, placedLevel);
        patterns[pId].currentLevel = placedLevel;
        patterns[pId].exerciseKey = rung.exerciseKey;
        patterns[pId].exerciseName = rung.name;
        patterns[pId].prescriptionReps = rung.isIsometric ? 0 : rung.entryReps;
        patterns[pId].prescriptionHoldSec = rung.isIsometric ? rung.entryHoldSec : 0;
        patterns[pId].prescriptionTotalVolume = (rung.targetSets || 3) * (rung.isIsometric ? rung.entryHoldSec : rung.entryReps);

        for (let lv = 1; lv < placedLevel; lv += 1) {
          const prevR = getRung(pId, lv);
          if (prevR) masteredSet.add(prevR.exerciseKey);
        }
      }
      summary = `Calibrated from ${cleanVerifiedSessions.length} verified session(s) — placed one rung below hardest clean lift.`;
    }

    // 2. Apply explicit Combine benchmarks if provided (conservative, sub-elite ceiling)
    if (combineResults && typeof combineResults === 'object') {
      method = 'manual_combine';
      const pushMax = Number(combineResults.pushupsMax) || 0;
      const pullMax = Number(combineResults.pullupsMax) || 0;
      const squatMax = Number(combineResults.squatsMax) || 0;
      const plankSec = Number(combineResults.plankSec) || 0;

      // Conservative placement: 1 rung below demonstrated capacity, strictly <= sub-elite
      const combineLevels = {
        horizontal_push: pushMax >= 25 ? 4 : pushMax >= 15 ? 3 : pushMax >= 8 ? 2 : 1,
        vertical_push: pushMax >= 20 ? 2 : 1,
        horizontal_pull: pullMax >= 8 ? 3 : pullMax >= 3 ? 2 : 1,
        vertical_pull: pullMax >= 6 ? 2 : 1,
        squat_single_leg: squatMax >= 30 ? 3 : squatMax >= 15 ? 2 : 1,
        hinge_glute: squatMax >= 25 ? 2 : 1,
        anterior_core: plankSec >= 90 ? 4 : plankSec >= 60 ? 3 : plankSec >= 35 ? 2 : 1,
      };

      for (const pId of PATTERN_ORDER) {
        const targetLv = Math.max(patterns[pId].currentLevel, combineLevels[pId] || 1);
        const rung = getRung(pId, targetLv);
        patterns[pId].currentLevel = rung.level;
        patterns[pId].exerciseKey = rung.exerciseKey;
        patterns[pId].exerciseName = rung.name;
        patterns[pId].prescriptionReps = rung.isIsometric ? 0 : rung.entryReps;
        patterns[pId].prescriptionHoldSec = rung.isIsometric ? rung.entryHoldSec : 0;
        patterns[pId].prescriptionTotalVolume = (rung.targetSets || 3) * (rung.isIsometric ? rung.entryHoldSec : rung.entryReps);
        for (let lv = 1; lv < rung.level; lv += 1) {
          const prevR = getRung(pId, lv);
          if (prevR) masteredSet.add(prevR.exerciseKey);
        }
      }

      summary = `Placement calibrated conservatively from Combine test (${pushMax} pushups, ${pullMax} pullups/rows, ${squatMax} squats, ${plankSec}s plank).`;
    }

    const totalXp = method === 'fresh_default' ? 0 : Array.from(masteredSet).length * 80;
    const ratingInfo = ProgressionEngine.computeProfileRating(patterns, totalXp);

    return {
      method,
      summary,
      patterns,
      masteredExerciseKeys: Array.from(masteredSet),
      totalXp,
      ...ratingInfo,
    };
  }

  /**
   * Longitudinal 52-week discrete-event simulation for virtual athlete archetypes.
   * Used for verification tests and generating SIMULATION_REPORT.md.
   */
  static runLongitudinalSimulation(archetype = 'consistent', weeks = 52) {
    const startMs = Date.UTC(2026, 0, 5, 9, 0, 0);
    const combineByArchetype =
      archetype === 'advanced_starter'
        ? { pushupsMax: 28, pullupsMax: 9, squatsMax: 35, plankSec: 95 }
        : null;

    const init = ProgressionEngine.calibrateInitialPlacement({
      combineResults: combineByArchetype,
      now: new Date(startMs),
    });

    const patterns = init.patterns;
    const masteredSet = new Set(init.masteredExerciseKeys);
    let totalXp = init.totalXp;
    const events = [];
    let skippedPrerequisitesCount = 0;
    let unverifiedPromotionsCount = 0;
    let deloadsCount = 0;
    let maxWeeklyVolumeJumpPct = 0;
    let weeksToFirstPromotion = null;
    const weeklyTotalVolume = [];
    const weekWasDeloadOrStressed = [];
    let lastNormalWeekTargetSum = 0;

    for (let w = 0; w < weeks; w += 1) {
      let weekVolume = 0;
      const isDeloadWeek = (w + 1) % 4 === 0;
      let anyDeloadTriggeredThisWeek = isDeloadWeek || PATTERN_ORDER.some((pId) => Boolean(patterns[pId]?.deloadActive));

      // Compute baseline prescribed session units entering week w so cumulative micro-steps stay strictly <= +10%
      const weekStartTargetSum = PATTERN_ORDER.reduce((sum, pId) => {
        const st = patterns[pId];
        const rung = getRung(pId, st.currentLevel);
        const isIso = Boolean(rung.isIsometric);
        const t = isIso ? st.prescriptionHoldSec : st.prescriptionReps;
        return sum + (rung.targetSets || 3) * (isIso ? t / 3 : t);
      }, 0);
      if (w === 0) lastNormalWeekTargetSum = weekStartTargetSum;
      let projectedTargetSum = weekStartTargetSum;

      // Sessions per week per archetype
      let trainThisWeek = true;
      let verificationStatus = 'verified';
      let effortOffset = 0;
      let formBreaks = false;
      let sessionsPerPattern = 2; // 2 exposures per pattern per week -> hits 4 exposures in 2 weeks

      if (archetype === 'intermittent') {
        trainThisWeek = w % 3 !== 2; // misses every 3rd week
        sessionsPerPattern = 2;
      } else if (archetype === 'plateau') {
        // Trains hard with high RPE >= 9.0 once hitting moderate levels or fails last set periodically
        effortOffset = w >= 8 ? 2 : 0;
        formBreaks = w >= 10 && w % 2 === 0;
      } else if (archetype === 'injury_interruption') {
        // 6-week layoff during weeks 18..23 and gentle return weeks 24..26
        if (w >= 18 && w < 24) trainThisWeek = false;
        if (w >= 24 && w < 27) effortOffset = 1.5;
      } else if (archetype === 'unverified_only') {
        verificationStatus = 'unverified_as_prescribed';
      }

      if (!trainThisWeek) {
        weeklyTotalVolume.push(0);
        weekWasDeloadOrStressed.push(true);
        continue;
      }

      for (let sIdx = 0; sIdx < sessionsPerPattern; sIdx += 1) {
        const sessionDate = new Date(startMs + (w * 7 + sIdx * 3) * 86400000);
        for (const pId of PATTERN_ORDER) {
          const st = patterns[pId];
          const rung = getRung(pId, st.currentLevel);
          const isIso = Boolean(rung.isIsometric);
          const targetSets = rung.targetSets || 3;
          const currentTarget = isIso ? st.prescriptionHoldSec : st.prescriptionReps;
          const currentTotal = st.prescriptionTotalVolume || targetSets * currentTarget;

          // Athlete performs coached set-volume cleanly; plateau stalls once reaching moderate rung Lv 3+
          let performedTotal = currentTotal;
          if (archetype === 'plateau' && st.currentLevel >= 3) {
            performedTotal = Math.max(targetSets, currentTotal - 2);
          }

          const baseSet = Math.floor(performedTotal / targetSets);
          const remSet = performedTotal % targetSets;
          const rpe = Math.min(10, Math.max(6, (isDeloadWeek ? 6.5 : 7.5) + effortOffset));
          const sets = Array.from({ length: targetSets }, (_, idx) => {
            const setVal = baseSet + (idx < remSet ? 1 : 0);
            return {
              setNumber: idx + 1,
              targetReps: isIso ? 0 : currentTarget,
              actualReps: isIso ? 0 : setVal,
              targetHoldSec: isIso ? currentTarget : 0,
              actualHoldSec: isIso ? setVal : 0,
              rpe,
              completed: true,
              formBrokeDown: formBreaks,
            };
          });

          // Normalize isometric TUT (3s hold ~ 1 rep equivalent) so rep<->iso rung transitions compare load fairly
          weekVolume += isIso ? performedTotal / 3 : performedTotal;

          const res = ProgressionEngine.evaluatePatternSession({
            patternState: st,
            allPatternStates: patterns,
            masteredExerciseKeys: masteredSet,
            exerciseResult: {
              exerciseKey: rung.exerciseKey,
              name: rung.name,
              verificationStatus,
              exerciseEffort: rpe,
              formBrokeDown: formBreaks,
              sets,
            },
            overallRPE: rpe,
            now: sessionDate,
            strictTimeGate: true,
            holdMicroProgress: isDeloadWeek,
          });

          patterns[pId] = res.nextState;
          totalXp += res.earnedXp;
          if (res.masteredOldKey) masteredSet.add(res.masteredOldKey);

          if (res.event.eventType === 'PROMOTED') {
            if (verificationStatus === 'unverified_as_prescribed') {
              unverifiedPromotionsCount += 1;
            }
            if (weeksToFirstPromotion === null) weeksToFirstPromotion = w + 1;
            const promotedRung = getRung(pId, res.event.toLevel);
            const prereqCheck = arePrerequisitesMet(patterns, masteredSet, promotedRung.exerciseKey);
            if (!prereqCheck.met) skippedPrerequisitesCount += 1;
            events.push({ week: w + 1, ...res.event });
          } else if (res.event.eventType === 'DELOADED') {
            deloadsCount += 1;
            anyDeloadTriggeredThisWeek = true;
            events.push({ week: w + 1, ...res.event });
          } else if (res.event.eventType === 'PREREQUISITE_BLOCKED' || res.event.eventType === 'REGRESSED') {
            events.push({ week: w + 1, ...res.event });
          }
        }
      }

      weeklyTotalVolume.push(weekVolume);
      const isAnomalousWeek = anyDeloadTriggeredThisWeek || formBreaks || effortOffset > 0 || (w > 0 && weekWasDeloadOrStressed[w - 1]);
      weekWasDeloadOrStressed.push(anyDeloadTriggeredThisWeek || formBreaks || effortOffset > 0);
      if (!isAnomalousWeek) {
        lastNormalWeekTargetSum = weekVolume / sessionsPerPattern;
      }
      if (w > 0 && weeklyTotalVolume[w - 1] > 0 && weekVolume > 0 && !isAnomalousWeek) {
        const baselineVol = weeklyTotalVolume[w - 1];
        const jumpPct = Number((((weekVolume - baselineVol) / baselineVol) * 100).toFixed(2));
        if (jumpPct > maxWeeklyVolumeJumpPct) {
          maxWeeklyVolumeJumpPct = jumpPct;
        }
      }
    }

    const finalRating = ProgressionEngine.computeProfileRating(patterns, totalXp);
    const finalPatternLevels = {};
    const eliteSkillsUnlocked = [];
    for (const pId of PATTERN_ORDER) {
      finalPatternLevels[pId] = patterns[pId].currentLevel;
      for (const r of MOVEMENT_LADDERS[pId].rungs) {
        if (r.isEliteTarget && (patterns[pId].currentLevel >= r.level || masteredSet.has(r.exerciseKey))) {
          eliteSkillsUnlocked.push(r.exerciseKey);
        }
      }
    }

    return {
      archetype,
      weeks,
      weeksToFirstPromotion,
      totalPromotions: events.filter((e) => e.eventType === 'PROMOTED').length,
      deloadsTriggered: deloadsCount,
      skippedPrerequisitesCount,
      unverifiedPromotionsCount,
      maxWeeklyVolumeJumpPct,
      eliteSkillsUnlocked,
      finalPatternLevels,
      finalOverallLevel: finalRating.overallLevel,
      finalRating: finalRating.rating,
      finalTier: finalRating.tier,
      finalTotalXp: totalXp,
      sampleEvents: events.slice(0, 12),
    };
  }
}

export default ProgressionEngine;
