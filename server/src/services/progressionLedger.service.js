/**
 * server/src/services/progressionLedger.service.js
 * Persistent DAG Progression State & Ledger Service (MongoDB SSoT for Phase R4)
 *
 * Bridges ProgressionEngine with Mongoose models (ProgressionState, ProgressionEvent,
 * BodyweightState, BodyweightProgram, BodyForgeProfile, WorkoutSession).
 */

import {
  MOVEMENT_LADDERS,
  ACCESSORY_DAG_LINKS,
  PATTERN_ORDER,
  PROGRESSION_GATES,
  getRung,
  getLadderForExercise,
  getExerciseDagNode,
  arePrerequisitesMet,
} from '../config/movementLadders.js';
import { ProgressionState } from '../models/ProgressionState.js';
import { ProgressionEvent } from '../models/ProgressionEvent.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { ProgressionEngine } from './progressionEngine.service.js';
import { getTodayDateString } from '../utils/dates.js';

function mapPatternsToPlain(patternsField) {
  const plain = {};
  for (const pId of PATTERN_ORDER) {
    const raw = patternsField instanceof Map ? patternsField.get(pId) : patternsField?.[pId];
    if (raw) {
      plain[pId] = typeof raw.toObject === 'function' ? raw.toObject() : { ...raw };
    }
  }
  return plain;
}

/**
 * Ensures ProgressionState exists for user. If never initialized and user already has
 * verified WorkoutSession history, calibrates once honestly from verified lifts;
 * otherwise initializes cleanly at Level 1 (0 XP).
 */
export async function getOrCreateProgressionState(userId) {
  let stateDoc = await ProgressionState.findOne({ userId });
  if (stateDoc) return stateDoc;

  const existingVerified = await WorkoutSession.find({
    userId,
    status: 'completed',
    hasUnverifiedAsPrescribed: { $ne: true },
  })
    .sort({ completedAt: -1 })
    .limit(20);

  const placement = ProgressionEngine.calibrateInitialPlacement({
    verifiedSessions: existingVerified,
  });

  try {
    stateDoc = await ProgressionState.create({
      userId,
      totalXp: placement.totalXp,
      overallLevel: placement.overallLevel,
      rating: placement.rating,
      tier: placement.tier,
      calibration: {
        completed: placement.method !== 'fresh_default',
        method: placement.method,
        calibratedAt: placement.method !== 'fresh_default' ? new Date() : null,
        summary: placement.summary,
      },
      patterns: placement.patterns,
      masteredExerciseKeys: placement.masteredExerciseKeys,
      totalVerifiedSessions: existingVerified.length,
      totalUnverifiedSessions: 0,
    });
  } catch (err) {
    if (err?.code === 11000) {
      stateDoc = await ProgressionState.findOne({ userId });
      if (stateDoc) return stateDoc;
    }
    throw err;
  }

  if (placement.method !== 'fresh_default') {
    await ProgressionEvent.create({
      userId,
      date: getTodayDateString(),
      patternId: 'all',
      exerciseKey: 'baseline_calibration',
      exerciseName: 'Initial History Calibration',
      eventType: 'CALIBRATED',
      fromLevel: 1,
      toLevel: placement.overallLevel,
      earnedXp: placement.totalXp,
      verified: true,
      reason: placement.summary,
      details: { method: placement.method },
    });
  }

  return stateDoc;
}

/**
 * Builds rich, structured API payload for BodyForgeLevelBar, Skill Tree modal, and Catalogue gating.
 */
export async function getUserProgressionSnapshot(userId) {
  const stateDoc = await getOrCreateProgressionState(userId);
  const plainPatterns = mapPatternsToPlain(stateDoc.patterns);
  const masteredSet = new Set(stateDoc.masteredExerciseKeys || []);
  const ratingInfo = ProgressionEngine.computeProfileRating(plainPatterns, stateDoc.totalXp || 0);
  const now = new Date();

  const patterns = PATTERN_ORDER.map((pId) => {
    const ladder = MOVEMENT_LADDERS[pId];
    const st = plainPatterns[pId] || ProgressionEngine.createFreshBaseline(now)[pId];
    const activeRung = getRung(pId, st.currentLevel) || ladder.rungs[0];
    const nextRung = ladder.rungs.find((r) => r.level === activeRung.level + 1) || null;
    const isIso = Boolean(activeRung.isIsometric);

    const enteredAt = st.enteredAt ? new Date(st.enteredAt) : now;
    const weeksOnRung = Number(Math.max(0, (now.getTime() - enteredAt.getTime()) / (7 * 86400000)).toFixed(2));
    const minWeeks = activeRung.minWeeksOnRung ?? PROGRESSION_GATES.MIN_WEEKS_ON_RUNG;
    const minExposures = activeRung.minVerifiedExposures ?? PROGRESSION_GATES.MIN_VERIFIED_EXPOSURES;

    let blockedBy = [];
    if (nextRung) {
      const check = arePrerequisitesMet(plainPatterns, masteredSet, nextRung.exerciseKey);
      if (!check.met) {
        blockedBy = check.unmet;
      }
    }

    const nodes = ladder.rungs.map((r) => {
      const check = arePrerequisitesMet(plainPatterns, masteredSet, r.exerciseKey);
      let status = 'locked';
      if (masteredSet.has(r.exerciseKey) || r.level < activeRung.level) {
        status = 'mastered';
      } else if (r.level === activeRung.level) {
        status = 'active';
      } else if (check.met && r.level === activeRung.level + 1 && st.verifiedExposuresOnRung >= minExposures && weeksOnRung >= minWeeks) {
        status = 'ready';
      }
      return {
        level: r.level,
        tier: r.tier,
        exerciseKey: r.exerciseKey,
        name: r.name,
        isIsometric: Boolean(r.isIsometric),
        isEliteTarget: Boolean(r.isEliteTarget),
        targetSets: r.targetSets,
        entryTarget: r.isIsometric ? r.entryHoldSec : r.entryReps,
        masteryTarget: r.isIsometric ? r.masteryHoldSec : r.masteryReps,
        masteryRpe: r.masteryRpe,
        prerequisites: r.prerequisites || [],
        unmetPrerequisites: status === 'locked' ? check.unmet : [],
        status,
      };
    });

    const weeklyGrowthPct =
      st.weeklyVolumeBaseline > 0 && st.currentWeekVolume > 0
        ? Math.min(PROGRESSION_GATES.MAX_WEEKLY_VOLUME_GROWTH_PCT, Number((((st.currentWeekVolume - st.weeklyVolumeBaseline) / st.weeklyVolumeBaseline) * 100).toFixed(1)))
        : 0;

    return {
      patternId: pId,
      name: ladder.name,
      description: ladder.description,
      muscleGroups: ladder.muscleGroups,
      currentLevel: activeRung.level,
      maxLevel: ladder.rungs.length,
      exerciseKey: activeRung.exerciseKey,
      exerciseName: activeRung.name,
      isIsometric: isIso,
      prescribedTarget: isIso ? st.prescriptionHoldSec || activeRung.entryHoldSec : st.prescriptionReps || activeRung.entryReps,
      masteryTarget: isIso ? activeRung.masteryHoldSec : activeRung.masteryReps,
      targetSets: activeRung.targetSets,
      masteryRpe: activeRung.masteryRpe,
      verifiedExposuresOnRung: st.verifiedExposuresOnRung || 0,
      requiredExposures: minExposures,
      weeksOnRung,
      requiredWeeks: minWeeks,
      struggleCount: st.struggleCount || 0,
      deloadActive: Boolean(st.deloadActive),
      weeklyVolumeGrowthPct: Math.max(-15, weeklyGrowthPct),
      nextRung: nextRung
        ? {
            level: nextRung.level,
            exerciseKey: nextRung.exerciseKey,
            name: nextRung.name,
            tier: nextRung.tier,
            isEliteTarget: Boolean(nextRung.isEliteTarget),
            blockedBy,
          }
        : null,
      nodes,
    };
  });

  // Map every catalogue exercise key with DAG lock/prerequisite status
  const catalogueAccess = {};
  for (const p of patterns) {
    for (const node of p.nodes) {
      catalogueAccess[node.exerciseKey] = {
        patternId: p.patternId,
        role: 'primary_rung',
        unlocked: node.status === 'active' || node.status === 'mastered',
        status: node.status,
        unmetPrerequisites: node.unmetPrerequisites,
        isEliteTarget: node.isEliteTarget,
      };
    }
  }
  for (const [accKey, link] of Object.entries(ACCESSORY_DAG_LINKS)) {
    const check = arePrerequisitesMet(plainPatterns, masteredSet, accKey);
    catalogueAccess[accKey] = {
      patternId: link.patternId,
      role: link.role,
      unlocked: check.met,
      status: check.met ? 'unlocked' : 'locked',
      unmetPrerequisites: check.unmet,
      unlockHint: link.unlockHint,
      isEliteTarget: false,
    };
  }

  const recentEvents = await ProgressionEvent.find({ userId })
    .sort({ createdAt: -1 })
    .limit(15)
    .lean();

  return {
    ratingData: {
      overallLevel: ratingInfo.overallLevel,
      tier: ratingInfo.tier,
      rating: ratingInfo.rating,
      totalXp: stateDoc.totalXp || 0,
      nextTierRating: ratingInfo.nextTierRating,
      progressPercent: ratingInfo.progressPercent,
      breakdown: ratingInfo.breakdown,
      totalVerifiedSessions: stateDoc.totalVerifiedSessions || 0,
      totalUnverifiedSessions: stateDoc.totalUnverifiedSessions || 0,
      weeklyVolumeCapPct: PROGRESSION_GATES.MAX_WEEKLY_VOLUME_GROWTH_PCT,
    },
    calibration: stateDoc.calibration,
    patterns,
    catalogueAccess,
    recentEvents,
  };
}

/**
 * Syncs coarse legacy BodyweightState tiers & active BodyweightProgram schedule with ProgressionState.
 */
async function syncLegacyStatesFromProgression(userId, plainPatterns) {
  const muscleToPattern = {
    chest: 'horizontal_push',
    triceps: 'horizontal_push',
    shoulders: 'vertical_push',
    back: 'horizontal_pull',
    biceps: 'vertical_pull',
    legs: 'squat_single_leg',
    glutes: 'hinge_glute',
    abs: 'anterior_core',
  };

  for (const [muscle, pId] of Object.entries(muscleToPattern)) {
    const st = plainPatterns[pId];
    if (!st) continue;
    const ladder = MOVEMENT_LADDERS[pId];
    const rung = getRung(pId, st.currentLevel);
    const ratio = rung.level / ladder.rungs.length;
    const coarseTier = rung.tier === 'elite' ? 4 : rung.tier === 'advanced' ? 3 : ratio >= 0.35 ? 2 : 1;

    await BodyweightState.findOneAndUpdate(
      { userId, muscleGroup: muscle },
      {
        $set: {
          level: coarseTier,
          volumeScale: Number((st.volumeScale || 1.0).toFixed(2)),
          lastTrainedAt: st.lastTrainedAt || new Date(),
        },
      },
      { upsert: true }
    );
  }
}

/**
 * Evaluates a completed WorkoutSession against the unified DAG ProgressionEngine,
 * writes ProgressionEvent ledger records, and updates ProgressionState atomically.
 */
export async function applySessionToProgressionLedger({
  userId,
  session,
  userTimezone = 'Africa/Lagos',
}) {
  const stateDoc = await getOrCreateProgressionState(userId);
  const plainPatterns = mapPatternsToPlain(stateDoc.patterns);
  const masteredSet = new Set(stateDoc.masteredExerciseKeys || []);
  const todayStr = session?.date || getTodayDateString(userTimezone);
  const now = session?.completedAt ? new Date(session.completedAt) : new Date();

  const evaluatedPatterns = new Set();
  const createdEvents = [];
  let sessionXp = 0;
  let promotedPatterns = [];
  let deloadedPatterns = [];
  let unverifiedHeldCount = 0;

  for (const ex of session?.exercises || []) {
    const dagNode = getExerciseDagNode(ex.exerciseKey);
    if (!dagNode) continue;

    const pId = dagNode.patternId;
    if (evaluatedPatterns.has(pId)) continue;
    evaluatedPatterns.add(pId);

    const patternState = plainPatterns[pId];
    if (!patternState) continue;

    // Only primary ladder exercises advance a primary rung; warmup/accessory/conditioning drills award verified XP without skipping ladder mastery
    if (dagNode.role !== 'primary_rung') {
      const verified = ex.verificationStatus !== 'unverified_as_prescribed';
      const xp = verified ? 20 : 0;
      sessionXp += xp;
      const evDoc = await ProgressionEvent.create({
        userId,
        sessionId: session._id || null,
        date: todayStr,
        patternId: pId,
        exerciseKey: ex.exerciseKey,
        exerciseName: ex.name || ex.exerciseKey,
        eventType: verified ? 'EVALUATED' : 'UNVERIFIED_HELD',
        fromLevel: patternState.currentLevel,
        toLevel: patternState.currentLevel,
        earnedXp: xp,
        verified,
        reason: verified
          ? `Completed ${dagNode.role.replace('_', ' ')} drill (${ex.name || ex.exerciseKey}). Awarded +${xp} XP without altering primary rung.`
          : 'Unverified accessory completion — 0 XP and no progression credit.',
        details: { role: dagNode.role },
      });
      createdEvents.push(evDoc);
      continue;
    }

    const result = ProgressionEngine.evaluatePatternSession({
      patternState,
      allPatternStates: plainPatterns,
      masteredExerciseKeys: masteredSet,
      exerciseResult: ex,
      overallRPE: session.overallRPE || 7,
      restSkippedCount: session.shortenedRestSetsCount || 0,
      now,
      strictTimeGate: process.env.BF_RELAX_TIME_GATE === 'true' ? false : true,
    });

    plainPatterns[pId] = result.nextState;
    stateDoc.patterns.set(pId, result.nextState);
    sessionXp += result.earnedXp || 0;

    if (result.masteredOldKey) {
      masteredSet.add(result.masteredOldKey);
    }
    if (result.event.eventType === 'PROMOTED') {
      promotedPatterns.push(`${result.event.patternId} -> ${result.event.exerciseName}`);
    } else if (result.event.eventType === 'DELOADED') {
      deloadedPatterns.push(result.event.patternId);
    } else if (result.event.eventType === 'UNVERIFIED_HELD') {
      unverifiedHeldCount += 1;
    }

    const evDoc = await ProgressionEvent.create({
      userId,
      sessionId: session._id || null,
      date: todayStr,
      ...result.event,
    });
    createdEvents.push(evDoc);
  }

  stateDoc.totalXp = (stateDoc.totalXp || 0) + sessionXp;
  stateDoc.masteredExerciseKeys = Array.from(masteredSet);
  if (session?.hasUnverifiedAsPrescribed && unverifiedHeldCount === evaluatedPatterns.size && evaluatedPatterns.size > 0) {
    stateDoc.totalUnverifiedSessions = (stateDoc.totalUnverifiedSessions || 0) + 1;
  } else {
    stateDoc.totalVerifiedSessions = (stateDoc.totalVerifiedSessions || 0) + 1;
  }
  stateDoc.lastEvaluatedAt = now;

  const updatedRating = ProgressionEngine.computeProfileRating(plainPatterns, stateDoc.totalXp);
  stateDoc.overallLevel = updatedRating.overallLevel;
  stateDoc.rating = updatedRating.rating;
  stateDoc.tier = updatedRating.tier;
  await stateDoc.save();

  await syncLegacyStatesFromProgression(userId, plainPatterns);

  // If any rung promoted, update active BodyweightProgram schedule exercises matching that pattern
  if (promotedPatterns.length > 0) {
    const activeProgram = await BodyweightProgram.findOne({ userId, active: true });
    if (activeProgram) {
      let modified = false;
      for (const day of activeProgram.schedule || []) {
        for (const dayEx of day.exercises || []) {
          const match = getLadderForExercise(dayEx.exerciseKey);
          if (match) {
            const pState = plainPatterns[match.ladder.patternId];
            if (pState && pState.exerciseKey !== dayEx.exerciseKey) {
              dayEx.exerciseKey = pState.exerciseKey;
              dayEx.name = pState.exerciseName;
              const newRung = getRung(match.ladder.patternId, pState.currentLevel);
              if (newRung) {
                dayEx.tier = newRung.tier;
                dayEx.targetReps = newRung.isIsometric ? 0 : pState.prescriptionReps || newRung.entryReps;
                dayEx.targetHoldSec = newRung.isIsometric ? pState.prescriptionHoldSec || newRung.entryHoldSec : 0;
              }
              modified = true;
            }
          }
        }
      }
      if (modified) await activeProgram.save();
    }
  }

  return {
    sessionXp,
    promotedPatterns,
    deloadedPatterns,
    unverifiedHeldCount,
    events: createdEvents,
    ratingData: {
      overallLevel: stateDoc.overallLevel,
      rating: stateDoc.rating,
      tier: stateDoc.tier,
      totalXp: stateDoc.totalXp,
      progressPercent: updatedRating.progressPercent,
    },
  };
}

/**
 * Explicit calibration endpoint handler: supports honest Combine placement,
 * historical verified re-calibration, or resetting to Level 1 baseline.
 */
export async function calibrateUserPlacement(userId, payload = {}) {
  const mode = payload.mode || 'combine';
  const now = new Date();
  let placement;

  if (mode === 'reset_baseline') {
    placement = ProgressionEngine.calibrateInitialPlacement({ verifiedSessions: [], combineResults: null, now });
  } else if (mode === 'verified_history') {
    const existingVerified = await WorkoutSession.find({
      userId,
      status: 'completed',
      hasUnverifiedAsPrescribed: { $ne: true },
    })
      .sort({ completedAt: -1 })
      .limit(20);
    placement = ProgressionEngine.calibrateInitialPlacement({ verifiedSessions: existingVerified, now });
  } else {
    const combineInputs = {
      pushupsMax: Number(payload.pushupsMax ?? 0),
      pullupsMax: Number(payload.pullupsMax ?? 0),
      squatsMax: Number(payload.squatsMax ?? 0),
      plankSec: Number(payload.plankSec ?? 0),
    };

    // Persist on BodyForgeProfile as well
    await BodyForgeProfile.findOneAndUpdate(
      { userId },
      {
        $set: {
          combineResults: {
            ...combineInputs,
            testedAt: now,
          },
        },
      },
      { upsert: true }
    );

    placement = ProgressionEngine.calibrateInitialPlacement({ combineResults: combineInputs, now });
  }

  const stateDoc = await ProgressionState.findOneAndUpdate(
    { userId },
    {
      $set: {
        totalXp: placement.totalXp,
        overallLevel: placement.overallLevel,
        rating: placement.rating,
        tier: placement.tier,
        calibration: {
          completed: true,
          method: placement.method,
          calibratedAt: now,
          summary: placement.summary,
        },
        patterns: placement.patterns,
        masteredExerciseKeys: placement.masteredExerciseKeys,
        lastEvaluatedAt: now,
      },
    },
    { upsert: true, new: true }
  );

  await ProgressionEvent.create({
    userId,
    date: getTodayDateString(),
    patternId: 'all',
    exerciseKey: 'placement_calibration',
    exerciseName: 'Placement Calibration',
    eventType: 'CALIBRATED',
    fromLevel: 1,
    toLevel: stateDoc.overallLevel,
    earnedXp: placement.totalXp,
    verified: true,
    reason: placement.summary,
    details: { mode, method: placement.method },
  });

  await syncLegacyStatesFromProgression(userId, placement.patterns);
  return getUserProgressionSnapshot(userId);
}
