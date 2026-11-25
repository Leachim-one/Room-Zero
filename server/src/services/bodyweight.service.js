import { Exercise } from '../models/Exercise.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { PersonalRecord } from '../models/PersonalRecord.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { CardioRun } from '../models/CardioRun.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';
import { normalizeSessionExertionPayload, validateLoggedSetInput } from '../utils/exertionMigration.js';
import { computeExercisePrescription } from './bodyForgeCoach.service.js';
import { sendBodyForgePostWorkoutDebrief } from './bodyForgeTelegram.service.js';
import { env } from '../config/env.js';

export { validateLoggedSetInput };
import { applySessionToProgressionLedger } from './progressionLedger.service.js';
import { getOrCreateProgressionState } from './progressionLedger.service.js';
import { safeRecordProgressEvent } from './progressEvents.service.js';
import { MOVEMENT_LADDERS, arePrerequisitesMet, getRung } from '../config/movementLadders.js';

// Weekly template tuned to trainee's internship schedule
// Mon/Wed/Fri = shorter 30-35 min sessions
// Tue/Thu = longer 40-45 min sessions
// Sat = conditioning; Sun = mandatory rest
export const WEEKLY_SPLIT_TEMPLATE = [
  {
    dayIndex: 1,
    dayName: 'Monday',
    muscleGroup: 'chest',
    secondaryMuscle: 'triceps',
    sessionType: 'Push Overload',
    targetDurationMin: 30,
    isInternshipDay: true,
    focus: 'chest_and_triceps',
    tagline: 'High-density horizontal pressing before internship duties',
  },
  {
    dayIndex: 2,
    dayName: 'Tuesday',
    muscleGroup: 'back',
    secondaryMuscle: 'abs',
    sessionType: 'Pull & Core Forge',
    targetDurationMin: 45,
    isInternshipDay: false,
    focus: 'back_and_core',
    tagline: 'Uncompromising calisthenic pulling and hollow-body stabilization',
  },
  {
    dayIndex: 3,
    dayName: 'Wednesday',
    muscleGroup: 'legs',
    secondaryMuscle: 'glutes',
    sessionType: 'Unilateral Leg Power',
    targetDurationMin: 35,
    isInternshipDay: true,
    focus: 'legs_and_glutes',
    tagline: 'Deep bodyweight squats, split squats, and posterior chain resilience',
  },
  {
    dayIndex: 4,
    dayName: 'Thursday',
    muscleGroup: 'shoulders',
    secondaryMuscle: 'triceps',
    sessionType: 'Vertical Overhead Density',
    targetDurationMin: 45,
    isInternshipDay: false,
    focus: 'shoulders_and_arms',
    tagline: 'Pike push-ups, handstand holds, and triceps lockout volume',
  },
  {
    dayIndex: 5,
    dayName: 'Friday',
    muscleGroup: 'abs',
    secondaryMuscle: 'full_body',
    sessionType: 'Core Tension & Flow',
    targetDurationMin: 30,
    isInternshipDay: true,
    focus: 'core_and_conditioning',
    tagline: 'Gymnastic compressions, planks, and deadbug core armor',
  },
  {
    dayIndex: 6,
    dayName: 'Saturday',
    muscleGroup: 'conditioning',
    secondaryMuscle: 'full_body',
    sessionType: 'Aerobic & Calisthenic Durability',
    targetDurationMin: 35,
    isInternshipDay: false,
    focus: 'full_body_durability',
    tagline: 'High-volume bodyweight intervals and functional endurance',
  },
  {
    dayIndex: 0,
    dayName: 'Sunday',
    muscleGroup: 'rest',
    secondaryMuscle: null,
    sessionType: 'Mandatory Active Rest & Mobility',
    targetDurationMin: 15,
    isInternshipDay: false,
    focus: 'rest',
    tagline: 'Zero strenuous resistance. Gentle mobility, hydration, and CNS recovery.',
  },
];

/**
 * Gets or creates the BodyweightState record for a user & muscle group.
 */
export const getOrCreateBodyweightState = async (userId, muscleGroup) => {
  let state = await BodyweightState.findOne({ userId, muscleGroup });
  if (!state) {
    try {
      state = await BodyweightState.create({
        userId,
        muscleGroup,
        level: 1, // beginner
        volumeScale: 1.0,
        progressionIndex: 1,
      });
    } catch (err) {
      if (err?.code === 11000) {
        state = await BodyweightState.findOne({ userId, muscleGroup });
      } else {
        throw err;
      }
    }
  }
  return state;
};

/**
 * Resolves the user's weekly training schedule based on today's day of week.
 */
export const getWeeklySchedule = async ({ userId, userTimezone = 'Africa/Lagos' }) => {
  const todayStr = getTodayDateString(userTimezone);
  const now = new Date(todayStr + 'T12:00:00Z');
  const dayOfWeek = now.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat

  // Check today's workout completion
  const todaySession = await WorkoutSession.findOne({
    userId,
    date: todayStr,
    status: 'completed',
  });

  const states = await BodyweightState.find({ userId });
  const statesMap = {};
  for (const s of states) {
    statesMap[s.muscleGroup] = s;
  }

  const schedule = WEEKLY_SPLIT_TEMPLATE.map((item) => {
    const isToday = item.dayIndex === dayOfWeek;
    const isCompleted = isToday && Boolean(todaySession);
    const mState = statesMap[item.muscleGroup] || { level: 1, volumeScale: 1.0 };

    return {
      ...item,
      isToday,
      isCompleted,
      currentLevel: mState.level,
      volumeScale: mState.volumeScale,
    };
  });

  return {
    todayStr,
    dayOfWeek,
    todaySchedule: schedule.find((s) => s.isToday) || schedule[1],
    schedule,
    todaySessionCompleted: Boolean(todaySession),
  };
};

/**
 * Generates an active workout session calibrated to the trainee's level and volumeScale.
 */
export const generateWorkoutSession = async ({ userId, muscleGroup = 'chest', customFocus }) => {
  const effectiveMuscle = muscleGroup === 'rest' ? 'abs' : muscleGroup;
  const state = await getOrCreateBodyweightState(userId, effectiveMuscle);
  const progState = await getOrCreateProgressionState(userId);
  const plainPatterns = {};
  for (const pId of Object.keys(MOVEMENT_LADDERS)) {
    const raw = progState.patterns?.get ? progState.patterns.get(pId) : progState.patterns?.[pId];
    if (raw) plainPatterns[pId] = raw;
  }

  // Level mappings to tiers: 1 = beginner, 2 = intermediate, 3 = advanced, 4 = elite
  const tierMap = { 1: 'beginner', 2: 'intermediate', 3: 'advanced', 4: 'elite' };
  const currentTier = tierMap[state.level] || 'beginner';

  // Check if trainee has logged injury limitations to filter stressful exercises
  let userInjuries = [];
  try {
    const profile = await BodyForgeProfile.findOne({ userId });
    if (profile?.injuries?.length) {
      userInjuries = profile.injuries;
    }
  } catch (err) {
    // Graceful fallback
  }

  // Resolve primary pattern rungs mapped to effectiveMuscle
  const matchingPatternIds = Object.values(MOVEMENT_LADDERS)
    .filter((l) => l.muscleGroups?.includes(effectiveMuscle))
    .map((l) => l.patternId);
  const primaryActiveKeys = matchingPatternIds
    .map((pId) => plainPatterns[pId]?.exerciseKey)
    .filter(Boolean);

  // Find exercises matching the muscle group at or near current tier (prioritizing unlocked DAG exercises)
  let primaryExercises = await Exercise.find({
    muscleGroups: effectiveMuscle,
    tier: currentTier,
  }).sort({ progressionOrder: 1 });

  // Always include the trainee's active pattern rung exercise(s) from ProgressionState
  if (primaryActiveKeys.length > 0) {
    const activeDocs = await Exercise.find({ key: { $in: primaryActiveKeys } });
    const seen = new Set(activeDocs.map((d) => d.key));
    primaryExercises = [...activeDocs, ...primaryExercises.filter((d) => !seen.has(d.key))];
  }

  // Filter strictly to exercises whose DAG prerequisites are met (prevents jumping into locked elite drills)
  const masteredKeys = progState.masteredExerciseKeys || [];
  const dagUnlocked = primaryExercises.filter((ex) => arePrerequisitesMet(plainPatterns, masteredKeys, ex.key).met);
  if (dagUnlocked.length > 0) {
    primaryExercises = dagUnlocked;
  }

  // Fallback to unlocked baseline exercises if sparse
  if (primaryExercises.length < 2) {
    const fallbackAll = await Exercise.find({ muscleGroups: effectiveMuscle }).sort({
      progressionOrder: 1,
    });
    const fallbackUnlocked = fallbackAll.filter((ex) => arePrerequisitesMet(plainPatterns, masteredKeys, ex.key).met);
    const merged = [...primaryExercises];
    const mergedKeys = new Set(merged.map((d) => d.key));
    for (const ex of (fallbackUnlocked.length > 0 ? fallbackUnlocked : fallbackAll)) {
      if (!mergedKeys.has(ex.key)) {
        merged.push(ex);
        mergedKeys.add(ex.key);
      }
    }
    primaryExercises = merged;
  }

  // Filter out exercises that conflict with user's joint limitations if safe alternatives exist
  if (userInjuries.length > 0 && primaryExercises.length > 2) {
    const injuryExcludedKeys = [];
    if (userInjuries.includes('wrists')) {
      injuryExcludedKeys.push('diamond_pushup', 'pseudo_planche_pushup');
    }
    if (userInjuries.includes('shoulders')) {
      injuryExcludedKeys.push('pike_pushup', 'wall_handstand_pushup');
    }
    if (userInjuries.includes('knees')) {
      injuryExcludedKeys.push('pistol_squat_progression', 'cossack_squat');
    }
    if (userInjuries.includes('lower_back')) {
      injuryExcludedKeys.push('superman_hold');
    }

    const filtered = primaryExercises.filter((ex) => !injuryExcludedKeys.includes(ex.key));
    if (filtered.length >= 2) {
      primaryExercises = filtered;
    }
  }

  // Pick up to 3-4 structured exercises
  const selected = primaryExercises.slice(0, 4);

  // Fetch recent completed sessions to power deterministic Coach prescriptions
  const recentCompletedSessions = await WorkoutSession.find({
    userId,
    status: 'completed',
  })
    .sort({ completedAt: -1, date: -1 })
    .limit(30)
    .lean();

  // Build session exercise objects with Coach-calibrated target sets & reps
  const sessionExercises = selected.map((ex) => {
    const scaledSets = Math.min(5, Math.max(2, Math.round(ex.defaultSets * (state.volumeScale > 1.2 ? 1.2 : 1.0))));
    const baseReps = ex.isIsometric
      ? 0
      : Math.max(4, Math.round(ex.defaultReps * state.volumeScale));
    const baseHold = ex.isIsometric
      ? Math.max(10, Math.round(ex.defaultHoldSec * state.volumeScale))
      : 0;

    const coachPrescription = computeExercisePrescription({
      exerciseKey: ex.key,
      baseTargetReps: baseReps,
      baseTargetHoldSec: baseHold,
      isHold: Boolean(ex.isIsometric),
      recentSessions: recentCompletedSessions,
    });

    const scaledReps = ex.isIsometric ? 0 : coachPrescription.targetReps;
    const scaledHold = ex.isIsometric ? coachPrescription.targetHoldSec : 0;

    const sets = [];
    for (let s = 1; s <= scaledSets; s++) {
      sets.push({
        setNumber: s,
        targetReps: scaledReps,
        actualReps: 0,
        targetHoldSec: scaledHold,
        actualHoldSec: 0,
        rpe: 7,
        completed: false,
      });
    }

    return {
      exerciseId: ex._id,
      exerciseKey: ex.key,
      name: ex.name,
      muscleGroup: ex.primaryMuscle,
      equipment: ex.equipment,
      tier: ex.tier,
      isIsometric: ex.isIsometric,
      cues: ex.cues,
      commonMistakes: ex.commonMistakes,
      safety: ex.safety,
      defaultRestSec: ex.defaultRestSec,
      progressionChain: ex.progressionChain,
      progressionOrder: ex.progressionOrder,
      coachPrescription,
      sets,
    };
  });

  return {
    muscleGroup: effectiveMuscle,
    tier: currentTier,
    level: state.level,
    volumeScale: state.volumeScale,
    programName: `Body Forge // ${effectiveMuscle.toUpperCase()} ${currentTier.toUpperCase()}`,
    targetDurationMin: state.level >= 3 ? 45 : 30,
    exercises: sessionExercises,
  };
};

/**
 * Swaps an exercise to an easier or harder variation along its progression chain.
 */
export const swapExerciseVariation = async ({ exerciseKey, direction = 'easier' }) => {
  const current = await Exercise.findOne({ key: exerciseKey });
  if (!current) throw ApiError.notFound('Exercise not found');

  let replacement = null;

  // 1. Direct progressionOf / regressionOf pointer lookup
  if (direction === 'harder' && current.progressionOf) {
    replacement = await Exercise.findOne({ key: current.progressionOf });
  } else if (direction === 'easier' && current.regressionOf) {
    replacement = await Exercise.findOne({ key: current.regressionOf });
  }

  // 2. Fallback to chain progressionOrder lookup
  if (!replacement && current.progressionChain) {
    const targetOrder =
      direction === 'harder'
        ? current.progressionOrder + 1
        : current.progressionOrder - 1;

    replacement = await Exercise.findOne({
      progressionChain: current.progressionChain,
      progressionOrder: targetOrder,
    });
  }

  // If no adjacent step in chain, stay on current
  if (!replacement) {
    replacement = current;
  }

  return replacement;
};

/**
 * Classifies per-exercise and overall strength trajectory across completed sessions:
 * GAIN | PLATEAU | LOSS | BASELINE
 */
export const classifyExerciseTrajectory = (sessions = []) => {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return {
      overallStatus: 'BASELINE',
      summaryText: 'No completed calisthenic sessions logged yet. Complete sessions to track GAIN / PLATEAU / LOSS trajectory.',
      exercises: [],
    };
  }

  // Sort chronologically oldest -> newest
  const ordered = [...sessions].sort((a, b) => {
    const tA = new Date(a.completedAt || a.date || 0).getTime();
    const tB = new Date(b.completedAt || b.date || 0).getTime();
    return tA - tB;
  });

  const byKey = new Map();
  for (const s of ordered) {
    for (const ex of s.exercises || []) {
      const key = ex.exerciseKey || ex.name;
      if (!key) continue;
      let completedSetsWork = 0;
      for (const st of ex.sets || []) {
        if (st.completed === false) continue;
        completedSetsWork += (Number(st.actualReps) || 0) + Math.round((Number(st.actualHoldSec) || 0) / 2);
      }
      if (completedSetsWork <= 0) continue;
      if (!byKey.has(key)) {
        byKey.set(key, {
          exerciseKey: ex.exerciseKey || key,
          name: ex.name || key,
          muscleGroup: ex.muscleGroup || s.muscleGroup || 'full_body',
          history: [],
        });
      }
      byKey.get(key).history.push({
        date: s.date,
        workScore: completedSetsWork,
        rpe: Number(s.overallRPE) || 7,
      });
    }
  }

  const exercises = [];
  let gainCount = 0;
  let plateauCount = 0;
  let lossCount = 0;

  for (const item of byKey.values()) {
    const hist = item.history;
    const latest = hist[hist.length - 1];
    if (hist.length < 2) {
      exercises.push({
        exerciseKey: item.exerciseKey,
        name: item.name,
        muscleGroup: item.muscleGroup,
        sessionsCount: hist.length,
        latestScore: latest.workScore,
        priorAvgScore: latest.workScore,
        pctDelta: 0,
        status: 'BASELINE',
        recommendation: 'Baseline established. Log 1 more session to unlock GAIN / PLATEAU / LOSS analysis.',
      });
      continue;
    }

    const priorWindow = hist.slice(Math.max(0, hist.length - 4), hist.length - 1);
    const priorAvg =
      priorWindow.reduce((sum, entry) => sum + entry.workScore, 0) / Math.max(1, priorWindow.length);
    const pctDelta = Number((((latest.workScore - priorAvg) / Math.max(1, priorAvg)) * 100).toFixed(1));

    let status = 'PLATEAU';
    let recommendation =
      'Output is steady within ±5%. Add a 3s eccentric tempo, shorten rest, or swap to a harder progression step.';
    if (pctDelta >= 5) {
      status = 'GAIN';
      gainCount++;
      recommendation = `Strength volume up +${pctDelta}%. Keep adding +1–2 clean reps or test the next progression rung.`;
    } else if (pctDelta <= -8) {
      status = 'LOSS';
      lossCount++;
      recommendation = `Output dipped ${pctDelta}% below baseline. Check sleep/nutrition and ease volume 15% until recovery rebounds.`;
    } else {
      plateauCount++;
    }

    exercises.push({
      exerciseKey: item.exerciseKey,
      name: item.name,
      muscleGroup: item.muscleGroup,
      sessionsCount: hist.length,
      latestScore: latest.workScore,
      priorAvgScore: Math.round(priorAvg),
      pctDelta,
      status,
      recommendation,
    });
  }

  let overallStatus = 'BASELINE';
  let summaryText = 'Log repeated sessions across core exercises to evaluate multi-week strength trajectory.';
  if (gainCount > 0 && gainCount >= plateauCount && gainCount >= lossCount) {
    overallStatus = 'GAIN';
    summaryText = `${gainCount} tracked exercise${gainCount === 1 ? '' : 's'} trending GAIN (+≥5% work vs baseline). Progressive overload active.`;
  } else if (lossCount > 0 && lossCount >= plateauCount && lossCount > gainCount) {
    overallStatus = 'LOSS';
    summaryText = `${lossCount} tracked exercise${lossCount === 1 ? '' : 's'} flagged LOSS (≥8% dip). Prioritize sleep, fuel, or a light deload.`;
  } else if (plateauCount > 0) {
    overallStatus = 'PLATEAU';
    summaryText = `${plateauCount} tracked exercise${plateauCount === 1 ? '' : 's'} at PLATEAU. Manipulate tempo, density, or advance variation.`;
  }

  return { overallStatus, summaryText, exercises };
};

/**
 * Cross-checks recent outdoor Cardio volume to flag lower-body recovery load for Body Forge leg/conditioning work.
 */
export const evaluateCardioRecoveryAdvisory = ({ recentRuns = [], nowMs = Date.now() } = {}) => {
  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const cutoff48h = nowMs - 48 * 60 * 60 * 1000;
  let meters24h = 0;
  let meters48h = 0;
  let metersWeekly = 0;

  for (const run of recentRuns || []) {
    const dist = Number(run?.distanceMeters) || 0;
    if (dist <= 0) continue;
    metersWeekly += dist;
    const t = run?.startedAt ? new Date(run.startedAt).getTime() : 0;
    if (t >= cutoff48h) meters48h += dist;
    if (t >= cutoff24h) meters24h += dist;
  }

  const runsLast24hKm = Number((meters24h / 1000).toFixed(2));
  const runsLast48hKm = Number((meters48h / 1000).toFixed(2));
  const weeklyKm = Number((metersWeekly / 1000).toFixed(2));

  const needsLowerBodyRecovery = runsLast24hKm >= 3.0 || runsLast48hKm >= 8.0 || weeklyKm >= 15.0;
  if (!needsLowerBodyRecovery) {
    return {
      needsLowerBodyRecovery: false,
      severity: 'none',
      runsLast24hKm,
      runsLast48hKm,
      weeklyKm,
      affectedMuscles: [],
      suggestedVolumeFactor: 1.0,
      message: 'Lower-body road work load is light — full squat, lunge, and conditioning volume cleared.',
    };
  }

  const severity = runsLast24hKm >= 5.0 || weeklyKm >= 20.0 ? 'high' : 'moderate';
  return {
    needsLowerBodyRecovery: true,
    severity,
    runsLast24hKm,
    runsLast48hKm,
    weeklyKm,
    affectedMuscles: ['legs', 'glutes', 'conditioning'],
    suggestedVolumeFactor: severity === 'high' ? 0.8 : 0.9,
    message: `High recent road work (${runsLast24hKm.toFixed(1)} km in 24h • ${weeklyKm.toFixed(1)} km this week). Ease lower-body squats/plyometrics by ${severity === 'high' ? '20%' : '10%'} or favor upper-body push/pull today.`,
  };
};

/**
 * Pure calculation function for Body Forge adaptive progression.
 * Evaluates RPE and completion against targets.
 * Caps volume increase at ~10% per session.
 */
export const evaluateWorkoutAdaptation = ({
  currentLevel = 1,
  currentVolumeScale = 1.0,
  consecutiveHits = 0,
  overallRPE = 7,
  allTargetsHit = true,
  sessionsCompleted = 0,
  shortenedRestCount = 0,
  formBrokeDownCount = 0,
}) => {
  const numCurrentLevel = Math.max(1, Math.min(4, Number(currentLevel) || 1));
  const numCurrentScale = Math.max(0.75, Math.min(1.8, Number(currentVolumeScale) || 1.0));
  const numRPE = Number(overallRPE) || 7;
  // Shortened rest (restSkipped) increases training density and counts as harder, never easier (+0.5 effective RPE strain)
  const shortenedRest = Math.max(0, Number(shortenedRestCount) || 0);
  const brokenForm = Math.max(0, Number(formBrokeDownCount) || 0);
  const effectiveRPE = Math.min(10, numRPE + (shortenedRest > 0 ? 0.5 : 0));
  const numHits = Math.max(0, Number(consecutiveHits) || 0);
  const numSessions = Math.max(0, Number(sessionsCompleted) || 0);

  let newLevel = numCurrentLevel;
  let newVolumeScale = numCurrentScale;
  let newConsecutiveHits = numHits;
  let recommendation = '';
  let deloadRecommended = false;

  // Check every 4th week (16 sessions) or extreme fatigue for suggested deload
  if ((numSessions + 1) % 16 === 0 || numRPE >= 9.5) {
    deloadRecommended = true;
    newVolumeScale = Number(Math.max(0.75, numCurrentScale * 0.85).toFixed(2));
    recommendation =
      'Deload milestone reached. Volume eased by 15% this week for neuromuscular recovery and joint integrity.';
    return {
      previousLevel: numCurrentLevel,
      newLevel,
      previousVolumeScale: numCurrentScale,
      newVolumeScale,
      consecutiveHits: 0,
      deloadRecommended,
      shortenedRestApplied: shortenedRest > 0,
      effectiveRPE,
      recommendation,
    };
  }

  // Adaptive progression rule:
  // All targets hit at effectiveRPE <= 8 with intact form: increase volume or promote tier
  if (allTargetsHit && effectiveRPE <= 8 && brokenForm === 0) {
    newConsecutiveHits += 1;
    if (newConsecutiveHits >= 3 && numCurrentLevel < 4) {
      newLevel += 1;
      newVolumeScale = 1.0; // Reset scale to baseline on new tier promotion
      newConsecutiveHits = 0;
      recommendation = `Ascended to Tier ${newLevel}! Progression chain leveled up.`;
    } else {
      if (numCurrentLevel >= 4 && newConsecutiveHits >= 3) {
        newConsecutiveHits = 3; // Cap hits at max tier
      }
      // Cap weekly volume scaling at ~10%
      newVolumeScale = Number(Math.min(1.8, numCurrentScale + 0.05).toFixed(2));
      recommendation = shortenedRest > 0
        ? `Target achieved under shortened rest (effective RPE ${effectiveRPE}). Progressive overload increased by 5% with density flagged.`
        : `Target achieved with clean reserve (RPE ${numRPE}). Progressive overload increased by 5%.`;
    }
  } else if (!allTargetsHit || effectiveRPE >= 9 || brokenForm > 0) {
    newConsecutiveHits = 0;
    // Ease volume slightly if high fatigue, shortened-rest strain, form breakdown, or failure
    newVolumeScale = Number(Math.max(0.75, numCurrentScale - 0.05).toFixed(2));
    recommendation =
      brokenForm > 0
        ? 'Form breakdown flagged. Holding tier and easing volume scale by 5% to lock strict technique.'
        : shortenedRest > 0
        ? `Shortened rest pushed effective strain to RPE ${effectiveRPE}. Holding progression cleanly and easing volume 5%.`
        : `High exertion detected (RPE ${numRPE}). Maintained tier and balanced volume scale.`;
  } else if (shortenedRest > 0) {
    // Targets met at RPE 8 + shortened rest (effectiveRPE 8.5): hold without scaling up
    recommendation = `Shortened rest flagged (effective RPE ${effectiveRPE}). Held current progression and volume scale as harder density stimulus.`;
  } else {
    recommendation = `Consistent baseline volume maintained. Form stabilization phase.`;
  }

  return {
    previousLevel: numCurrentLevel,
    newLevel,
    previousVolumeScale: numCurrentScale,
    newVolumeScale,
    consecutiveHits: newConsecutiveHits,
    deloadRecommended,
    shortenedRestApplied: shortenedRest > 0,
    effectiveRPE,
    recommendation,
  };
};

/**
 * Completes and persists a workout session:
 * 1. Saves WorkoutSession
 * 2. Evaluates & updates BodyweightState
 * 3. Auto-completes DayLog.checklist.bodyweight
 * 4. Checks and records new Personal Records (PRs)
 */
export const recordWorkoutSession = async ({
  userId,
  muscleGroup,
  programName,
  durationMin = 30,
  exercises = [],
  overallRPE = null,
  notes = '',
  rpeMode = 'quick',
  userTimezone = 'Africa/Lagos',
}) => {
  for (const ex of exercises || []) {
    for (const s of ex.sets || []) {
      if (s.actualReps !== undefined) {
        const check = validateLoggedSetInput(s.actualReps);
        if (!check.valid) throw ApiError.badRequest(check.error);
      }
      if (s.actualHoldSec !== undefined) {
        const check = validateLoggedSetInput(s.actualHoldSec);
        if (!check.valid) throw ApiError.badRequest(check.error);
      }
    }
  }
  const todayStr = getTodayDateString(userTimezone);
  const normalized = normalizeSessionExertionPayload({
    exercises,
    overallRPE,
    durationMin,
    rpeMode,
  });
  const cleanExercises = normalized.exercises;

  // Check if all sets were completed
  let allTargetsHit = true;
  let totalRepsInSession = 0;
  let totalHoldInSession = 0;
  const newPRs = [];

  for (const ex of cleanExercises) {
    for (const s of ex.sets || []) {
      if (!s.completed || s.actualReps < s.targetReps || s.actualHoldSec < s.targetHoldSec) {
        allTargetsHit = false;
      }

      // Only count volume and award PRs for sets that trainee actually marked completed
      if (!s.completed) {
        continue;
      }

      totalRepsInSession += s.actualReps || 0;
      totalHoldInSession += s.actualHoldSec || 0;

      // Check PR for this exercise
      if (s.actualReps > 0) {
        const existingPR = await PersonalRecord.findOne({
          userId,
          exerciseKey: ex.exerciseKey,
          metricType: 'reps',
        });

        if (!existingPR || s.actualReps > existingPR.value) {
          await PersonalRecord.findOneAndUpdate(
            { userId, exerciseKey: ex.exerciseKey, metricType: 'reps' },
            {
              exerciseName: ex.name,
              muscleGroup: ex.muscleGroup || muscleGroup,
              value: s.actualReps,
              achievedAt: new Date(),
            },
            { upsert: true, new: true }
          );
          newPRs.push({ exercise: ex.name, metric: 'reps', value: s.actualReps });
        }
      }

      if (s.actualHoldSec > 0) {
        const existingPR = await PersonalRecord.findOne({
          userId,
          exerciseKey: ex.exerciseKey,
          metricType: 'holdSec',
        });

        if (!existingPR || s.actualHoldSec > existingPR.value) {
          await PersonalRecord.findOneAndUpdate(
            { userId, exerciseKey: ex.exerciseKey, metricType: 'holdSec' },
            {
              exerciseName: ex.name,
              muscleGroup: ex.muscleGroup || muscleGroup,
              value: s.actualHoldSec,
              achievedAt: new Date(),
            },
            { upsert: true, new: true }
          );
          newPRs.push({ exercise: ex.name, metric: 'holdSec', value: s.actualHoldSec });
        }
      }
    }
  }

  // Update BodyweightState
  const state = await getOrCreateBodyweightState(userId, muscleGroup);
  const adaptation = evaluateWorkoutAdaptation({
    currentLevel: state.level,
    currentVolumeScale: state.volumeScale,
    consecutiveHits: state.consecutiveHitCount,
    overallRPE: normalized.overallRPE,
    allTargetsHit,
    sessionsCompleted: state.sessionsCompleted,
    shortenedRestCount: normalized.shortenedRestSetsCount,
    formBrokeDownCount: normalized.formBrokeDownCount,
  });

  state.level = adaptation.newLevel;
  state.volumeScale = adaptation.newVolumeScale;
  state.consecutiveHitCount = adaptation.consecutiveHits;
  state.sessionsCompleted += 1;
  state.totalRepsCompleted += totalRepsInSession;
  state.totalHoldSecCompleted += totalHoldInSession;
  state.lastTrainedAt = new Date();
  await state.save();

  // Create WorkoutSession document
  const session = await WorkoutSession.create({
    userId,
    muscleGroup,
    programName: programName || `Body Forge // ${muscleGroup.toUpperCase()}`,
    date: todayStr,
    durationMin: normalized.durationMin,
    startedAt: new Date(Date.now() - normalized.durationMin * 60000),
    completedAt: new Date(),
    exercises: cleanExercises,
    overallRPE: normalized.overallRPE,
    sessionLoad: normalized.sessionLoad,
    rpeMode: normalized.rpeMode,
    shortenedRestSetsCount: normalized.shortenedRestSetsCount,
    hasUnverifiedAsPrescribed: normalized.hasUnverifiedAsPrescribed,
    adaptationResult: {
      previousLevel: adaptation.previousLevel,
      newLevel: adaptation.newLevel,
      volumeAdjustmentPct: Math.round((adaptation.newVolumeScale - adaptation.previousVolumeScale) * 100),
      recommendation: adaptation.recommendation,
      deloadRecommended: adaptation.deloadRecommended,
    },
    notes: notes ? notes.trim() : '',
    status: 'completed',
  });

  // AUTO-COMPLETE DASHBOARD HABIT CHECKLIST ITEM
  await DayLog.findOneAndUpdate(
    { userId, date: todayStr },
    { $set: { 'checklist.bodyweight': true } },
    { upsert: true }
  );

  // Update Unified R4 DAG Progression Ledger
  const progression = await applySessionToProgressionLedger({
    userId,
    session,
    userTimezone,
  });

  // Record TG0 Progress Event (bodyweight)
  await safeRecordProgressEvent(
    userId,
    {
      module: 'bodyweight',
      page: '/bodyweight',
      kind: 'session_completed',
      date: (session.completedAt || new Date()).toISOString(),
      durationSec: Math.round((normalized.durationMin || 0) * 60),
      passed: allTargetsHit,
      score: Math.round(normalized.sessionLoad || totalRepsInSession),
      metrics: {
        reps: totalRepsInSession,
        holdSec: totalHoldInSession,
        rpe: normalized.overallRPE,
        newPrCount: newPRs.length,
      },
      meta: {
        muscleGroup,
        level: adaptation.newLevel,
      },
      dedupeKey: `workout:${session._id}`,
    },
    userTimezone
  );

  // TG10: Emit granular level_change & adaptive swap progress events
  if (adaptation.newLevel !== adaptation.previousLevel) {
    await safeRecordProgressEvent(
      userId,
      {
        module: 'bodyweight',
        page: '/bodyweight',
        kind: 'level_change',
        date: (session.completedAt || new Date()).toISOString(),
        passed: adaptation.newLevel > adaptation.previousLevel,
        score: adaptation.newLevel,
        metrics: {
          previousLevel: adaptation.previousLevel,
          newLevel: adaptation.newLevel,
        },
        meta: { muscleGroup, reason: adaptation.recommendation },
        dedupeKey: `workout_level:${session._id}:${muscleGroup}`,
      },
      userTimezone
    );
  }

  for (const ex of cleanExercises) {
    if (ex.swappedFrom) {
      await safeRecordProgressEvent(
        userId,
        {
          module: 'bodyweight',
          page: '/bodyweight/workout',
          kind: 'attempt',
          date: (session.completedAt || new Date()).toISOString(),
          passed: true,
          score: 1,
          meta: {
            action: 'adaptive_swap',
            swappedFrom: ex.swappedFrom,
            swappedTo: ex.exerciseKey,
          },
          dedupeKey: `workout_swap:${session._id}:${ex.swappedFrom}:${ex.exerciseKey}`,
        },
        userTimezone
      );
    }
  }

  if (env.NODE_ENV !== 'test') {
    setImmediate(() => {
      sendBodyForgePostWorkoutDebrief({
        userId,
        session,
        newPRs,
        userTimezone,
      }).catch(() => {});
    });
  }

  return {
    session,
    adaptation,
    progression,
    newPRs,
    message: `Workout logged! ${adaptation.recommendation}`,
  };
};

/**
 * Aggregates complete Body Forge analytics: PRs, weekly volume per muscle group, and streak.
 */
export const getBodyweightAnalytics = async ({ userId, userTimezone = 'Africa/Lagos' }) => {
  // 1. Fetch Personal Records
  const prs = await PersonalRecord.find({ userId }).sort({ achievedAt: -1 });

  // 2. Fetch past 30 days sessions
  const pastSessions = await WorkoutSession.find({
    userId,
    status: 'completed',
  }).sort({ date: -1 });

  // Weekly volume per muscle group
  const muscleVolume = {};
  const allMuscles = [
    'abs',
    'chest',
    'shoulders',
    'triceps',
    'biceps',
    'back',
    'legs',
    'glutes',
    'conditioning',
  ];

  for (const m of allMuscles) {
    muscleVolume[m] = { totalSets: 0, totalReps: 0, totalHoldSec: 0, sessionsCount: 0 };
  }

  let totalRepsAllTime = 0;
  for (const s of pastSessions) {
    const mg = s.muscleGroup;
    if (muscleVolume[mg]) {
      muscleVolume[mg].sessionsCount += 1;
    }
    for (const ex of s.exercises || []) {
      const exMg = ex.muscleGroup || mg;
      if (muscleVolume[exMg]) {
        for (const set of ex.sets || []) {
          muscleVolume[exMg].totalSets += 1;
          muscleVolume[exMg].totalReps += set.actualReps || 0;
          muscleVolume[exMg].totalHoldSec += set.actualHoldSec || 0;
          totalRepsAllTime += set.actualReps || 0;
        }
      }
    }
  }

  // Calculate training streak
  let streak = 0;
  if (pastSessions.length > 0) {
    const dates = new Set(pastSessions.map((s) => s.date));
    const todayStr = getTodayDateString(userTimezone);

    let checkDate = new Date(todayStr + 'T12:00:00Z');
    while (true) {
      const dateStr = checkDate.toISOString().slice(0, 10);
      if (dates.has(dateStr)) {
        streak++;
        checkDate.setUTCDate(checkDate.getUTCDate() - 1);
      } else {
        // If today not yet logged, allow checking yesterday
        if (streak === 0) {
          checkDate.setUTCDate(checkDate.getUTCDate() - 1);
          const yDateStr = checkDate.toISOString().slice(0, 10);
          if (dates.has(yDateStr)) {
            streak++;
            checkDate.setUTCDate(checkDate.getUTCDate() - 1);
            continue;
          }
        }
        break;
      }
    }
  }

  // Calculate this week's outdoor road work cardio distance (last 7 days) + recovery awareness
  let cardioThisWeekMeters = 0;
  let recentCardioRuns = [];
  try {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    recentCardioRuns = await CardioRun.find({
      user: userId,
      startedAt: { $gte: oneWeekAgo },
    }).select('distanceMeters startedAt');

    cardioThisWeekMeters = recentCardioRuns.reduce((acc, r) => acc + (r.distanceMeters || 0), 0);
  } catch (err) {
    console.warn('[BodyweightAnalytics] Cardio run distance aggregation warning:', err.message);
  }
  const cardioThisWeekKm = Number((cardioThisWeekMeters / 1000).toFixed(2));
  const cardioRecoveryAdvisory = evaluateCardioRecoveryAdvisory({
    recentRuns: recentCardioRuns,
    nowMs: Date.now(),
  });
  const progressionTrajectory = classifyExerciseTrajectory(pastSessions);

  return {
    totalSessionsCompleted: pastSessions.length,
    streak,
    totalRepsAllTime,
    personalRecords: prs,
    muscleVolume,
    recentSessions: pastSessions.slice(0, 7),
    cardioThisWeekMeters,
    cardioThisWeekKm,
    cardioRecoveryAdvisory,
    progressionTrajectory,
  };
};
