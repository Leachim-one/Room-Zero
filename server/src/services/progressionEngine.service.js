/**
 * server/src/services/progressionEngine.service.js
 * ADAPTIVE CALISTHENICS DOUBLE-PROGRESSION COACHING ENGINE
 *
 * Deterministic progression, RPE gating, mastery standards,
 * deload triggers, and Chess-style Body Forge Rating calculation.
 */

import { MOVEMENT_LADDERS, getRung, getLadderForExercise } from '../config/movementLadders.js';

export class ProgressionEngine {
  /**
   * Calculate overall Body Forge level, rating, and pattern breakdown
   */
  static computeProfileRating(patternLevels = {}, totalXp = 0) {
    const patterns = Object.keys(MOVEMENT_LADDERS);
    let totalRungLevels = 0;
    const breakdown = {};

    for (const pId of patterns) {
      const ladder = MOVEMENT_LADDERS[pId];
      const userLevel = patternLevels[pId] || 1;
      const rung = getRung(pId, userLevel) || ladder.rungs[0];
      totalRungLevels += userLevel;
      breakdown[pId] = {
        name: ladder.name,
        currentLevel: userLevel,
        maxLevel: ladder.rungs.length,
        exerciseKey: rung.exerciseKey,
        exerciseName: rung.name,
      };
    }

    // Rating formula: Base 800 + (totalXP / 3) + (averageLevel * 60)
    const avgLevel = totalRungLevels / patterns.length;
    const calculatedRating = Math.round(800 + (totalXp / 3) + (avgLevel * 60));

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

    // Level progress percentage towards next tier
    const minTierRating = 800 + (overallLevel - 1) * 200;
    const nextTierRating = 800 + overallLevel * 200;
    const progressPercent = Math.min(100, Math.max(0, Math.round(((calculatedRating - minTierRating) / (nextTierRating - minTierRating)) * 100)));

    return {
      rating: calculatedRating,
      overallLevel,
      tier,
      totalXp,
      progressPercent,
      breakdown,
    };
  }

  /**
   * Evaluate session performance for an exercise and calculate next prescription
   */
  static evaluateExerciseSession({
    exerciseKey,
    currentLevel = 1,
    currentPrescriptionReps = null,
    completedSets = [],
    sessionRpe = 7,
    struggleHistoryCount = 0,
    masteryStreakCount = 0,
  }) {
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
    const targetReps = currentPrescriptionReps || rung.entryReps;
    const masteryReps = rung.masteryReps;
    const masteryRpe = rung.masteryRpe || 7;

    // Check completed volume
    const allSetsHitTarget = completedSets.length >= targetSets && completedSets.every((s) => (s.reps || 0) >= targetReps);
    const avgSetRpe = completedSets.length > 0
      ? completedSets.reduce((sum, s) => sum + (s.rpe || sessionRpe), 0) / completedSets.length
      : sessionRpe;

    // 1. PROMOTION CHECK: Reached or exceeded mastery threshold at controlled RPE
    if (targetReps >= masteryReps && allSetsHitTarget && avgSetRpe <= masteryRpe) {
      const nextRung = getRung(ladder.patternId, rung.level + 1);
      if (nextRung) {
        return {
          action: 'PROMOTE',
          previousExercise: rung.exerciseKey,
          nextExercise: nextRung.exerciseKey,
          nextLevel: nextRung.level,
          nextPrescriptionReps: nextRung.entryReps,
          earnedXp: rung.xpAward,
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

    // 2. STRUGGLE / DELOAD CHECK: Failed target reps or severe RPE >= 9.5
    if (!allSetsHitTarget || avgSetRpe >= 9.5) {
      const newStruggleCount = struggleHistoryCount + 1;
      if (newStruggleCount >= 2) {
        // Trigger deload: reduce prescription by 2 reps to consolidate recovery
        const deloadReps = Math.max(rung.entryReps, targetReps - 2);
        return {
          action: 'DELOAD',
          nextLevel: rung.level,
          nextPrescriptionReps: deloadReps,
          earnedXp: 15,
          struggleHistoryCount: 0,
          masteryStreakCount: 0,
          message: `Fatigue threshold detected (RPE ${avgSetRpe.toFixed(1)}). Auto-deloading volume to ${deloadReps} reps for recovery.`,
        };
      }
      return {
        action: 'RETRY',
        nextLevel: rung.level,
        nextPrescriptionReps: targetReps,
        earnedXp: 20,
        struggleHistoryCount: newStruggleCount,
        masteryStreakCount: 0,
        message: `Cadence challenged. Retrying ${targetReps} reps next session.`,
      };
    }

    // 3. DOUBLE PROGRESSION MICRO-STEP: Smoothly increment reps towards mastery
    if (allSetsHitTarget && avgSetRpe <= 8) {
      const nextReps = Math.min(masteryReps, targetReps + 1);
      return {
        action: 'MICRO_PROGRESS',
        nextLevel: rung.level,
        nextPrescriptionReps: nextReps,
        earnedXp: 30,
        struggleHistoryCount: 0,
        masteryStreakCount: masteryStreakCount + 1,
        message: `Paced cleanly! Target progressed from ${targetReps} to ${nextReps} reps.`,
      };
    }

    return {
      action: 'MAINTAIN',
      nextLevel: rung.level,
      nextPrescriptionReps: targetReps,
      earnedXp: 25,
      struggleHistoryCount: 0,
      masteryStreakCount: 0,
      message: `Holding steady at ${targetReps} reps.`,
    };
  }
}
