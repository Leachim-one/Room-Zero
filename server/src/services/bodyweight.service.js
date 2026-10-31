import { Exercise } from '../models/Exercise.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { PersonalRecord } from '../models/PersonalRecord.js';
import { DayLog } from '../models/DayLog.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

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
    state = await BodyweightState.create({
      userId,
      muscleGroup,
      level: 1, // beginner
      volumeScale: 1.0,
      progressionIndex: 1,
    });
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

  // Level mappings to tiers: 1 = beginner, 2 = intermediate, 3 = advanced, 4 = elite
  const tierMap = { 1: 'beginner', 2: 'intermediate', 3: 'advanced', 4: 'elite' };
  const currentTier = tierMap[state.level] || 'beginner';

  // Find exercises matching the muscle group at or near current tier
  let primaryExercises = await Exercise.find({
    muscleGroups: effectiveMuscle,
    tier: currentTier,
  }).sort({ progressionOrder: 1 });

  // Fallback to any tier if sparse
  if (primaryExercises.length < 2) {
    primaryExercises = await Exercise.find({ muscleGroups: effectiveMuscle }).sort({
      progressionOrder: 1,
    });
  }

  // Pick up to 3-4 structured exercises
  const selected = primaryExercises.slice(0, 4);

  // Build session exercise objects with scaled target sets & reps
  const sessionExercises = selected.map((ex) => {
    const scaledSets = Math.min(5, Math.max(2, Math.round(ex.defaultSets * (state.volumeScale > 1.2 ? 1.2 : 1.0))));
    const scaledReps = ex.isIsometric
      ? 0
      : Math.max(4, Math.round(ex.defaultReps * state.volumeScale));
    const scaledHold = ex.isIsometric
      ? Math.max(10, Math.round(ex.defaultHoldSec * state.volumeScale))
      : 0;

    const sets = [];
    for (let s = 1; s <= scaledSets; s++) {
      sets.push({
        setNumber: s,
        targetReps: scaledReps,
        actualReps: scaledReps,
        targetHoldSec: scaledHold,
        actualHoldSec: scaledHold,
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

  const chain = current.progressionChain;
  const targetOrder = direction === 'harder' ? current.progressionOrder + 1 : current.progressionOrder - 1;

  let replacement = await Exercise.findOne({
    progressionChain: chain,
    progressionOrder: targetOrder,
  });

  // If no adjacent step in chain, stay on current
  if (!replacement) {
    replacement = current;
  }

  return replacement;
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
}) => {
  let newLevel = currentLevel;
  let newVolumeScale = currentVolumeScale;
  let newConsecutiveHits = consecutiveHits;
  let recommendation = '';
  let deloadRecommended = false;

  // Check every 4th week or high fatigue for suggested deload
  if ((sessionsCompleted + 1) % 16 === 0 || overallRPE >= 9.5) {
    deloadRecommended = true;
    newVolumeScale = Number(Math.max(0.75, currentVolumeScale * 0.85).toFixed(2));
    recommendation =
      'Deload milestone reached. Volume eased by 15% this week for neuromuscular recovery and joint integrity.';
    return {
      previousLevel: currentLevel,
      newLevel,
      previousVolumeScale: currentVolumeScale,
      newVolumeScale,
      consecutiveHits: 0,
      deloadRecommended,
      recommendation,
    };
  }

  // Adaptive progression rule:
  // All targets hit at RPE <= 8: increase volume by 5-10% or promote tier
  if (allTargetsHit && overallRPE <= 8) {
    newConsecutiveHits += 1;
    if (newConsecutiveHits >= 3 && currentLevel < 4) {
      newLevel += 1;
      newVolumeScale = 1.0; // Reset scale to baseline on new tier promotion
      newConsecutiveHits = 0;
      recommendation = `Ascended to Tier ${newLevel}! Progression chain leveled up.`;
    } else {
      // Cap weekly volume scaling at ~10%
      newVolumeScale = Number(Math.min(1.8, currentVolumeScale + 0.05).toFixed(2));
      recommendation = `Target achieved with clean reserve (RPE ${overallRPE}). Progressive overload increased by 5%.`;
    }
  } else if (!allTargetsHit || overallRPE >= 9) {
    newConsecutiveHits = 0;
    // Ease volume slightly if high fatigue or failure
    newVolumeScale = Number(Math.max(0.75, currentVolumeScale - 0.05).toFixed(2));
    recommendation = `High exertion detected (RPE ${overallRPE}). Maintained tier and balanced volume scale.`;
  } else {
    recommendation = `Consistent baseline volume maintained. Form stabilization phase.`;
  }

  return {
    previousLevel: currentLevel,
    newLevel,
    previousVolumeScale: currentVolumeScale,
    newVolumeScale,
    consecutiveHits: newConsecutiveHits,
    deloadRecommended,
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
  overallRPE = 7,
  notes = '',
  userTimezone = 'Africa/Lagos',
}) => {
  const todayStr = getTodayDateString(userTimezone);

  // Check if all sets were completed
  let allTargetsHit = true;
  let totalRepsInSession = 0;
  let totalHoldInSession = 0;
  const newPRs = [];

  for (const ex of exercises) {
    for (const s of ex.sets || []) {
      if (!s.completed || s.actualReps < s.targetReps || s.actualHoldSec < s.targetHoldSec) {
        allTargetsHit = false;
      }
      totalRepsInSession += s.actualReps || 0;
      totalHoldInSession += s.actualHoldSec || 0;

      // Check PR for this exercise
      if (s.actualReps > 0) {
        const prKey = `${ex.exerciseKey}_reps`;
        const existingPR = await PersonalRecord.findOne({
          userId,
          exerciseKey: ex.exerciseKey,
          metricType: 'reps',
        });

        if (!existingPR || s.actualReps > existingPR.value) {
          const updatedPR = await PersonalRecord.findOneAndUpdate(
            { userId, exerciseKey: ex.exerciseKey, metricType: 'reps' },
            {
              exerciseName: ex.name,
              muscleGroup: ex.muscleGroup,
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
              muscleGroup: ex.muscleGroup,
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
    overallRPE: Number(overallRPE) || 7,
    allTargetsHit,
    sessionsCompleted: state.sessionsCompleted,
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
    durationMin: Number(durationMin) || 30,
    startedAt: new Date(Date.now() - (durationMin || 30) * 60000),
    completedAt: new Date(),
    exercises,
    overallRPE: Number(overallRPE) || 7,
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

  return {
    session,
    adaptation,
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

  return {
    totalSessionsCompleted: pastSessions.length,
    streak,
    totalRepsAllTime,
    personalRecords: prs,
    muscleVolume,
    recentSessions: pastSessions.slice(0, 7),
  };
};
