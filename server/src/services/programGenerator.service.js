import { Exercise } from '../models/Exercise.js';
import { BodyweightState } from '../models/BodyweightState.js';
import { BodyForgeProfile } from '../models/BodyForgeProfile.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { BodyweightProgram } from '../models/BodyweightProgram.js';
import { PROGRAM_CONFIG } from '../config/programGeneratorConfig.js';
import { WEEKLY_SPLIT_TEMPLATE, getOrCreateBodyweightState } from './bodyweight.service.js';
import { getTodayDateString } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrCreateProgressionState, calibrateUserPlacement } from './progressionLedger.service.js';
import { MOVEMENT_LADDERS, arePrerequisitesMet } from '../config/movementLadders.js';

/**
 * Calculates consistency score (planned vs completed sessions over last 28 days / 4 weeks).
 */
export async function calculateConsistencyScore(userId, daysPerWeek = 4) {
  const fourWeeksAgo = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);

  const completedSessions = await WorkoutSession.find({
    userId,
    status: 'completed',
    completedAt: { $gte: fourWeeksAgo },
  });

  const plannedSessionsCount = Math.max(4, Number(daysPerWeek) * 4 || 16);
  const completedSessionsCount = completedSessions.length;
  const missedSessionsCount = Math.max(0, plannedSessionsCount - completedSessionsCount);
  const scorePercent = Math.min(100, Math.round((completedSessionsCount / plannedSessionsCount) * 100));

  let status = 'consistent';
  if (scorePercent >= PROGRAM_CONFIG.CONSISTENCY.HIGH_THRESHOLD_PERCENT) {
    status = 'locked_in';
  } else if (missedSessionsCount >= PROGRAM_CONFIG.CONSISTENCY.MISSED_SESSIONS_HOLD_THRESHOLD) {
    status = 'rebuilding';
  }

  return {
    scorePercent,
    completedSessionsCount,
    plannedSessionsCount,
    missedSessionsCount,
    status,
  };
}

/**
 * Calculates weekly muscle coverage scores and flags neglected groups.
 */
export function calculateWeeklyMuscleCoverage(schedule = []) {
  const coverageMap = {};
  for (const group of PROGRAM_CONFIG.MUSCLE_COVERAGE.TRACKED_GROUPS) {
    coverageMap[group] = { sets: 0, status: 'adequate' };
  }

  for (const day of schedule) {
    if (day.isRest) {
      coverageMap.mobility.sets += 3;
      continue;
    }

    // Tally exercise sets
    for (const ex of day.exercises || []) {
      const primary = ex.muscleGroup;
      if (coverageMap[primary]) {
        coverageMap[primary].sets += ex.targetSets || 3;
      }
      // Synergist secondary muscles
      if (primary === 'chest' && coverageMap.triceps) coverageMap.triceps.sets += 1;
      if (primary === 'back' && coverageMap.biceps) coverageMap.biceps.sets += 1;
      if (primary === 'legs' && coverageMap.glutes) coverageMap.glutes.sets += 1;
    }

    // Cardio block contributes to conditioning
    if (day.cardioBlock && day.cardioBlock.type !== 'none') {
      coverageMap.conditioning.sets += 3;
    }

    // Mobility block contributes to mobility
    if (day.mobilityBlock && day.mobilityBlock.drills?.length > 0) {
      coverageMap.mobility.sets += 2;
    }
  }

  const neglectedGroups = [];
  let optimalCount = 0;

  for (const group of PROGRAM_CONFIG.MUSCLE_COVERAGE.TRACKED_GROUPS) {
    const sets = coverageMap[group].sets;
    if (sets >= PROGRAM_CONFIG.MUSCLE_COVERAGE.OPTIMAL_MIN_SETS) {
      coverageMap[group].status = 'optimal';
      optimalCount += 1;
    } else if (sets >= PROGRAM_CONFIG.MUSCLE_COVERAGE.ADEQUATE_MIN_SETS) {
      coverageMap[group].status = 'adequate';
    } else {
      coverageMap[group].status = 'neglected';
      neglectedGroups.push(group);
    }
  }

  const totalGroups = PROGRAM_CONFIG.MUSCLE_COVERAGE.TRACKED_GROUPS.length;
  const nonNeglectedCount = totalGroups - neglectedGroups.length;
  const overallCoverageScore = Math.round((nonNeglectedCount / totalGroups) * 100);

  return {
    ...coverageMap,
    neglectedGroups,
    overallCoverageScore,
  };
}

/**
 * Generates an individualized weekly program matching trainee profile, goal, combine, and constraints.
 */
export async function generateWeeklyProgram({ userId }) {
  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId });
  }

  const primaryGoal = profile.primaryGoal || 'superhuman';
  const goalBlueprint = PROGRAM_CONFIG.GOAL_BLUEPRINTS[primaryGoal] || PROGRAM_CONFIG.GOAL_BLUEPRINTS.superhuman;
  const focusAreas = profile.focusAreas || [];
  const daysPerWeek = profile.daysPerWeek || 4;
  const userInjuries = profile.injuries || [];

  // 1. Fetch muscle states & unified R4 ProgressionState (DAG SSoT)
  const states = await BodyweightState.find({ userId });
  const stateMap = {};
  for (const s of states) {
    stateMap[s.muscleGroup] = s;
  }
  const progState = await getOrCreateProgressionState(userId);
  const plainPatterns = {};
  for (const pId of Object.keys(MOVEMENT_LADDERS)) {
    const raw = progState.patterns?.get ? progState.patterns.get(pId) : progState.patterns?.[pId];
    if (raw) plainPatterns[pId] = raw;
  }
  const masteredKeys = progState.masteredExerciseKeys || [];

  // 2. Consistency & deload check
  const consistency = await calculateConsistencyScore(userId, daysPerWeek);
  const totalSessionsAllTime = states.reduce((sum, s) => sum + (s.sessionsCompleted || 0), 0);
  const isDeloadWeek = totalSessionsAllTime > 0 && (totalSessionsAllTime + 1) % PROGRAM_CONFIG.DELOAD_CADENCE_SESSIONS === 0;

  // 3. Assemble weekly schedule based on internship split
  const schedule = [];

  for (const day of WEEKLY_SPLIT_TEMPLATE) {
    if (day.focus === 'rest') {
      schedule.push({
        dayIndex: day.dayIndex,
        dayName: day.dayName,
        muscleGroup: 'rest',
        secondaryMuscle: null,
        sessionType: 'Mandatory Active Rest & Mobility',
        targetDurationMin: 15,
        isInternshipDay: false,
        focus: 'rest',
        tagline: day.tagline,
        isRest: true,
        exercises: [],
        cardioBlock: {
          title: 'Active Recovery Walk',
          type: 'flow',
          durationMin: 15,
          intensity: 'low',
          description: 'Gentle aerobic blood flow and central nervous system decompression.',
        },
        mobilityBlock: {
          title: 'Full-Body Joint Decompression',
          durationMin: 15,
          drills: ['Cat-Cow Spinal Waves', 'Deep Squat Pry', 'Shoulder Dislocates with Towel', 'Wrist Rolls'],
        },
      });
      continue;
    }

    const mState = stateMap[day.muscleGroup] || { level: 1, volumeScale: 1.0 };
    const tierMap = { 1: 'beginner', 2: 'intermediate', 3: 'advanced', 4: 'elite' };
    const currentTier = tierMap[mState.level] || 'beginner';

    // Find catalogue exercises matching muscle and tier, led by active R4 DAG rung
    const matchingPatternIds = Object.values(MOVEMENT_LADDERS)
      .filter((l) => l.muscleGroups?.includes(day.muscleGroup))
      .map((l) => l.patternId);
    const activeRungKeys = matchingPatternIds.map((pId) => plainPatterns[pId]?.exerciseKey).filter(Boolean);

    let availableExercises = await Exercise.find({
      muscleGroups: day.muscleGroup,
      tier: currentTier,
    }).sort({ progressionOrder: 1 });

    if (activeRungKeys.length > 0) {
      const activeDocs = await Exercise.find({ key: { $in: activeRungKeys } });
      const seen = new Set(activeDocs.map((d) => d.key));
      availableExercises = [...activeDocs, ...availableExercises.filter((d) => !seen.has(d.key))];
    }

    if (availableExercises.length < 2) {
      const fallbackAll = await Exercise.find({ muscleGroups: day.muscleGroup }).sort({ progressionOrder: 1 });
      const seen = new Set(availableExercises.map((d) => d.key));
      availableExercises = [...availableExercises, ...fallbackAll.filter((d) => !seen.has(d.key))];
    }

    // Filter out exercises conflicting with injuries OR locked by DAG prerequisites
    const safeExercises = availableExercises.filter((ex) => {
      if (!arePrerequisitesMet(plainPatterns, masteredKeys, ex.key).met) return false;
      if (userInjuries.includes('wrists') && ['diamond_pushup', 'pseudo_planche_pushup'].includes(ex.key)) return false;
      if (userInjuries.includes('shoulders') && ['pike_pushup', 'wall_handstand_pushup'].includes(ex.key)) return false;
      if (userInjuries.includes('knees') && ['pistol_squat_progression', 'cossack_squat'].includes(ex.key)) return false;
      if (userInjuries.includes('lower_back') && ['superman_hold'].includes(ex.key)) return false;
      return true;
    });

    const chosenExercises = safeExercises.length >= 2 ? safeExercises.slice(0, 3) : availableExercises.slice(0, 3);

    // Apply goal multipliers and internship durations
    const isFocusDay = focusAreas.includes(day.muscleGroup);
    const volumeMultiplier = isDeloadWeek
      ? (1.0 - PROGRAM_CONFIG.DELOAD_VOLUME_REDUCTION_PERCENT / 100)
      : goalBlueprint.volumeMultiplier * (isFocusDay ? 1.1 : 1.0);

    const plannedExercises = chosenExercises.map((ex) => {
      const patternMatch = Object.values(plainPatterns).find((p) => p?.exerciseKey === ex.key);
      let targetSets = Math.min(5, Math.max(2, Math.round(ex.defaultSets * volumeMultiplier)));
      if (isDeloadWeek) targetSets = Math.max(2, targetSets - 1);

      let targetReps = ex.isIsometric
        ? 0
        : patternMatch?.prescriptionReps
        ? Math.max(3, Math.round(patternMatch.prescriptionReps * (isDeloadWeek ? 0.85 : 1.0)))
        : Math.max(4, Math.round(ex.defaultReps * mState.volumeScale));
      let targetHoldSec = ex.isIsometric
        ? patternMatch?.prescriptionHoldSec
          ? Math.max(8, Math.round(patternMatch.prescriptionHoldSec * (isDeloadWeek ? 0.85 : 1.0)))
          : Math.max(10, Math.round(ex.defaultHoldSec * mState.volumeScale))
        : 0;

      // Rest times from config
      let restSec = PROGRAM_CONFIG.REST_TIMES_SEC.default;
      if (ex.primaryMuscle === 'chest') restSec = PROGRAM_CONFIG.REST_TIMES_SEC.compound_push;
      else if (ex.primaryMuscle === 'back') restSec = PROGRAM_CONFIG.REST_TIMES_SEC.compound_pull;
      else if (ex.primaryMuscle === 'legs') restSec = PROGRAM_CONFIG.REST_TIMES_SEC.legs_compound;
      else if (ex.primaryMuscle === 'shoulders') restSec = PROGRAM_CONFIG.REST_TIMES_SEC.shoulders_overhead;
      else if (ex.primaryMuscle === 'abs') restSec = PROGRAM_CONFIG.REST_TIMES_SEC.core_isometric;

      // Tempo from config
      let tempo = PROGRAM_CONFIG.TEMPO_PRESETS.standard;
      if (primaryGoal === 'bulk' || primaryGoal === 'lean_bulk') tempo = PROGRAM_CONFIG.TEMPO_PRESETS.hypertrophy;
      else if (primaryGoal === 'strength_calisthenics') tempo = PROGRAM_CONFIG.TEMPO_PRESETS.skill_stability;
      else if (ex.isIsometric) tempo = PROGRAM_CONFIG.TEMPO_PRESETS.isometric_hold;

      return {
        exerciseKey: ex.key,
        name: ex.name,
        muscleGroup: ex.primaryMuscle,
        tier: ex.tier,
        isIsometric: ex.isIsometric,
        targetSets,
        targetReps,
        targetHoldSec,
        restSec,
        tempo,
        notes: ex.equipment !== 'none' ? `Improvised equipment: ${ex.equipment}` : 'Zero equipment pure calisthenics',
        isOptionalImprovised: ex.equipment !== 'none',
      };
    });

    // Cardio block matched to goal
    let cardioBlock = {
      title: 'Aerobic Flush',
      type: 'intervals',
      durationMin: goalBlueprint.cardioDurationMin,
      intensity: goalBlueprint.cardioIntensity,
      description: goalBlueprint.conditioningFocus,
    };

    if (day.isInternshipDay) {
      cardioBlock.durationMin = Math.min(10, cardioBlock.durationMin);
    }

    // Mobility block
    const mobilityBlock = {
      title: `${day.muscleGroup.toUpperCase()} Mobilization & Recovery`,
      durationMin: goalBlueprint.mobilityDailyMin,
      drills: [`${day.muscleGroup} Dynamic Warmup`, 'Thoracic Rotations', 'Diaphragmatic Box Breathing'],
    };

    schedule.push({
      dayIndex: day.dayIndex,
      dayName: day.dayName,
      muscleGroup: day.muscleGroup,
      secondaryMuscle: day.secondaryMuscle,
      sessionType: day.sessionType,
      targetDurationMin: day.targetDurationMin,
      isInternshipDay: day.isInternshipDay,
      focus: day.focus,
      tagline: day.tagline,
      isRest: false,
      exercises: plannedExercises,
      cardioBlock,
      mobilityBlock,
    });
  }

  // 4. Compute weekly muscle coverage
  const muscleCoverage = calculateWeeklyMuscleCoverage(schedule);

  // 5. Build weekly review
  const changesApplied = [];
  if (isDeloadWeek) {
    changesApplied.push({
      exerciseKey: 'all',
      exerciseName: 'Full Weekly Plan',
      action: 'deload',
      reason: 'Deload milestone (16th session cycle reached). Volume eased 15% for connective tissue repair.',
    });
  }

  let mentorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.mentor.consistent;
  let drillInstructorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.drillInstructor.consistent;

  if (isDeloadWeek) {
    mentorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.mentor.deload;
    drillInstructorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.drillInstructor.deload;
  }

  // 6. Save or update BodyweightProgram
  await BodyweightProgram.updateMany({ userId }, { isActive: false });

  const program = await BodyweightProgram.create({
    userId,
    goal: primaryGoal,
    focusAreas,
    daysPerWeek,
    schedule,
    muscleCoverage,
    consistency,
    weeklyReview: {
      summary: `Calibrated for ${primaryGoal.toUpperCase()} with ${daysPerWeek} training days and Mon/Wed/Fri internship hours.`,
      changesApplied,
      mentorComment,
      drillInstructorComment,
      drillInstructorSilent: false,
    },
    isActive: true,
  });

  return program;
}

const inFlightProgramRequests = new Map();

/**
 * Gets the user's active weekly program, generating one idempotently if not yet created.
 * Deduplicates concurrent initial mounts so React StrictMode double-fetches never trigger E11000 409 conflicts.
 */
export async function getActiveProgram(userId) {
  const key = String(userId);
  if (inFlightProgramRequests.has(key)) {
    return inFlightProgramRequests.get(key);
  }

  const promise = (async () => {
    let program = await BodyweightProgram.findOne({ userId, isActive: true });
    if (!program) {
      try {
        program = await generateWeeklyProgram({ userId });
      } catch (err) {
        if (err?.code === 11000 || err?.statusCode === 409) {
          program = await BodyweightProgram.findOne({ userId, isActive: true });
          if (program) return program;
        }
        throw err;
      }
    }
    return program;
  })().finally(() => {
    inFlightProgramRequests.delete(key);
  });

  inFlightProgramRequests.set(key, promise);
  return promise;
}

/**
 * Evaluates and applies post-workout feedback (<30s survey) to the active weekly program.
 * Rules:
 * 1. Sharp pain: Immediately regress/remove exercise, suggest rest, flag area.
 * 2. Too easy twice: Progress to harder variation in chain.
 * 3. Too hard twice: Regress to easier variation in chain.
 * 4. Low enjoyment (<= 2): Swap for alternative exercise for same muscle at same tier.
 */
export async function applyPostWorkoutFeedback(userId, {
  sessionId,
  overallRPE = 7,
  overallEnergy = 3,
  exerciseFeedbacks = [],
  notes = '',
}) {
  const session = await WorkoutSession.findOne({ _id: sessionId, userId });
  if (!session) {
    throw ApiError.notFound('Workout session not found');
  }

  let program = await BodyweightProgram.findOne({ userId, isActive: true });
  if (!program) {
    program = await generateWeeklyProgram({ userId });
  }

  const numRpe = Math.min(10, Math.max(1, Number(overallRPE) || 7));
  const numEnergy = Math.min(5, Math.max(1, Number(overallEnergy) || 3));
  session.overallRPE = numRpe;
  session.overallEnergy = numEnergy;
  session.notes = notes || session.notes;

  const appliedChanges = [];
  let hasSharpPain = false;
  let painArea = null;

  // Retrieve previous completed sessions to detect 2x consecutive patterns
  const recentSessions = await WorkoutSession.find({
    userId,
    status: 'completed',
    _id: { $ne: session._id },
  })
    .sort({ completedAt: -1 })
    .limit(3);

  for (const ef of exerciseFeedbacks) {
    const exKey = ef.exerciseKey;
    const difficulty = ef.difficulty; // 'too_easy', 'right', 'too_hard'
    const enjoyment = Number(ef.enjoyment) || 4;
    const discomfort = ef.discomfort; // 'none', 'mild', 'sharp'
    const discomfortArea = ef.discomfortArea || null;
    const completedReps = ef.completedReps || 'yes';

    // Update exercise in session
    const targetSessionEx = session.exercises.find((e) => e.exerciseKey === exKey);
    if (targetSessionEx) {
      targetSessionEx.feedback = {
        difficulty,
        enjoyment,
        discomfort,
        discomfortArea,
        completedReps,
      };
    }

    // 1. Sharp Pain Guardrail
    if (discomfort === 'sharp') {
      hasSharpPain = true;
      painArea = discomfortArea;

      // Find easier variation or regression
      const currentEx = await Exercise.findOne({ key: exKey });
      let replacement = null;
      if (currentEx?.progressionChain && currentEx.progressionOrder > 1) {
        replacement = await Exercise.findOne({
          progressionChain: currentEx.progressionChain,
          progressionOrder: currentEx.progressionOrder - 1,
        });
      }

      const newKey = replacement ? replacement.key : exKey;
      const newName = replacement ? replacement.name : currentEx?.name || exKey;

      appliedChanges.push({
        exerciseKey: exKey,
        exerciseName: currentEx?.name || exKey,
        action: 'regressed',
        reason: `Sharp pain reported in ${discomfortArea || 'joint'}. Regressed to protect joint integrity and prevent injury.`,
      });

      // Update schedule in program
      for (const day of program.schedule) {
        const exIdx = day.exercises.findIndex((e) => e.exerciseKey === exKey);
        if (exIdx !== -1) {
          day.exercises[exIdx].exerciseKey = newKey;
          day.exercises[exIdx].name = newName;
          day.exercises[exIdx].notes = 'Safety regression applied: focus on pain-free range of motion.';
        }
      }
      continue;
    }

    // 2. Too Easy Twice Pattern (respects DAG prerequisites and excludes unverified sessions)
    if (difficulty === 'too_easy' && !session.hasUnverifiedAsPrescribed && targetSessionEx?.verificationStatus !== 'unverified_as_prescribed') {
      let previousWasTooEasy = false;
      const prevSessionWithEx = await WorkoutSession.findOne({
        userId,
        status: 'completed',
        hasUnverifiedAsPrescribed: { $ne: true },
        _id: { $ne: session._id },
        'exercises.exerciseKey': exKey,
      }).sort({ createdAt: -1, _id: -1 });

      const prevEx = prevSessionWithEx?.exercises?.find((e) => e.exerciseKey === exKey);
      if (prevEx?.feedback?.difficulty === 'too_easy') {
        previousWasTooEasy = true;
      }

      if (previousWasTooEasy) {
        const currentEx = await Exercise.findOne({ key: exKey });
        if (currentEx?.progressionChain) {
          const nextStep = await Exercise.findOne({
            progressionChain: currentEx.progressionChain,
            progressionOrder: currentEx.progressionOrder + 1,
          });

          const progState = await getOrCreateProgressionState(userId);
          const plainPatterns = {};
          for (const pId of Object.keys(MOVEMENT_LADDERS)) {
            const raw = progState.patterns?.get ? progState.patterns.get(pId) : progState.patterns?.[pId];
            if (raw) plainPatterns[pId] = raw;
          }
          const prereqOk = nextStep ? arePrerequisitesMet(plainPatterns, progState.masteredExerciseKeys || [], nextStep.key).met : false;

          if (nextStep && prereqOk) {
            appliedChanges.push({
              exerciseKey: exKey,
              exerciseName: currentEx.name,
              action: 'progressed',
              reason: `Rated 'too easy' in consecutive workouts. Advanced along progression chain to ${nextStep.name}.`,
            });

            // Update program schedule
            for (const day of program.schedule) {
              const exIdx = day.exercises.findIndex((e) => e.exerciseKey === exKey);
              if (exIdx !== -1) {
                day.exercises[exIdx].exerciseKey = nextStep.key;
                day.exercises[exIdx].name = nextStep.name;
                day.exercises[exIdx].tier = nextStep.tier;
              }
            }
          }
        }
      }
    }

    // 3. Too Hard Twice Pattern
    if (difficulty === 'too_hard') {
      let previousWasTooHard = false;
      const prevSessionWithEx = await WorkoutSession.findOne({
        userId,
        status: 'completed',
        _id: { $ne: session._id },
        'exercises.exerciseKey': exKey,
      }).sort({ createdAt: -1, _id: -1 });

      const prevEx = prevSessionWithEx?.exercises?.find((e) => e.exerciseKey === exKey);
      if (prevEx?.feedback?.difficulty === 'too_hard') {
        previousWasTooHard = true;
      }

      if (previousWasTooHard) {
        const currentEx = await Exercise.findOne({ key: exKey });
        if (currentEx?.progressionChain && currentEx.progressionOrder > 1) {
          const easierStep = await Exercise.findOne({
            progressionChain: currentEx.progressionChain,
            progressionOrder: currentEx.progressionOrder - 1,
          });

          if (easierStep) {
            appliedChanges.push({
              exerciseKey: exKey,
              exerciseName: currentEx.name,
              action: 'regressed',
              reason: `Rated 'too hard' in consecutive workouts. Regressed to ${easierStep.name} to consolidate form.`,
            });

            for (const day of program.schedule) {
              const exIdx = day.exercises.findIndex((e) => e.exerciseKey === exKey);
              if (exIdx !== -1) {
                day.exercises[exIdx].exerciseKey = easierStep.key;
                day.exercises[exIdx].name = easierStep.name;
                day.exercises[exIdx].tier = easierStep.tier;
              }
            }
          }
        }
      }
    }

    // 4. Low Enjoyment (enjoyment <= 2)
    if (enjoyment <= 2) {
      const currentEx = await Exercise.findOne({ key: exKey });
      if (currentEx) {
        const alternative = await Exercise.findOne({
          muscleGroups: currentEx.primaryMuscle,
          tier: currentEx.tier,
          key: { $ne: exKey },
        });

        if (alternative) {
          appliedChanges.push({
            exerciseKey: exKey,
            exerciseName: currentEx.name,
            action: 'swapped',
            reason: `Low enjoyment reported (${enjoyment}/5). Swapped for ${alternative.name} at the same tier.`,
          });

          for (const day of program.schedule) {
            const exIdx = day.exercises.findIndex((e) => e.exerciseKey === exKey);
            if (exIdx !== -1) {
              day.exercises[exIdx].exerciseKey = alternative.key;
              day.exercises[exIdx].name = alternative.name;
              day.exercises[exIdx].tier = alternative.tier;
            }
          }
        }
      }
    }
  }

  // Update session
  session.feedbacksApplied = appliedChanges.map((c) => ({
    exerciseKey: c.exerciseKey,
    action: c.action,
    reason: c.reason,
  }));
  await session.save();

  // Update program weekly review
  if (appliedChanges.length > 0) {
    program.weeklyReview.changesApplied.push(...appliedChanges);
  }

  // Safety & Voice Tone calibration:
  // If sharp pain or low check-in/energy <= 2, Drill Instructor STAYS SILENT!
  if (hasSharpPain || numEnergy <= 2) {
    program.weeklyReview.mentorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.mentor.pain_caution;
    program.weeklyReview.drillInstructorComment = '';
    program.weeklyReview.drillInstructorSilent = true;
  } else if (appliedChanges.some((c) => c.action === 'progressed')) {
    program.weeklyReview.mentorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.mentor.progression;
    program.weeklyReview.drillInstructorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.drillInstructor.progression;
    program.weeklyReview.drillInstructorSilent = false;
  } else {
    program.weeklyReview.mentorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.mentor.consistent;
    program.weeklyReview.drillInstructorComment = PROGRAM_CONFIG.INSTRUCTOR_REVIEW_VOICES.drillInstructor.consistent;
    program.weeklyReview.drillInstructorSilent = false;
  }

  // Recalculate muscle coverage on program
  program.muscleCoverage = calculateWeeklyMuscleCoverage(program.schedule);
  await program.save();

  return {
    session,
    program,
    appliedChanges,
    hasSharpPain,
    painArea,
  };
}

/**
 * Updates trainee Combine test benchmarks (pushups, pullups/rows, squats, plank).
 */
export async function updateCombineBenchmark(userId, {
  pushupsMax = 0,
  pullupsMax = 0,
  squatsMax = 0,
  plankSec = 0,
}) {
  let profile = await BodyForgeProfile.findOne({ userId });
  if (!profile) {
    profile = new BodyForgeProfile({ userId });
  }

  profile.combineResults = {
    pushupsMax: Math.max(0, Number(pushupsMax) || 0),
    pullupsMax: Math.max(0, Number(pullupsMax) || 0),
    squatsMax: Math.max(0, Number(squatsMax) || 0),
    plankSec: Math.max(0, Number(plankSec) || 0),
    testedAt: new Date(),
  };

  await profile.save();

  // Sync unified R4 ProgressionState placement calibration
  await calibrateUserPlacement(userId, {
    mode: 'combine',
    pushupsMax: profile.combineResults.pushupsMax,
    pullupsMax: profile.combineResults.pullupsMax,
    squatsMax: profile.combineResults.squatsMax,
    plankSec: profile.combineResults.plankSec,
  });

  // Regenerate program with new baseline benchmarks
  const program = await generateWeeklyProgram({ userId });
  return { profile, program };
}

/**
 * Aggregates trainee feedback patterns into an "Improve Body Forge" developer Markdown report.
 */
export async function generateDevImprovementReport(userId) {
  const sessions = await WorkoutSession.find({ userId, status: 'completed' })
    .sort({ completedAt: -1 })
    .limit(20);

  const discomfortCounts = {};
  const difficultyCounts = { too_easy: 0, right: 0, too_hard: 0 };
  const lowEnjoymentExercises = {};
  let totalExercisesReviewed = 0;

  for (const s of sessions) {
    for (const ex of s.exercises || []) {
      if (ex.feedback) {
        totalExercisesReviewed += 1;
        const diff = ex.feedback.difficulty;
        if (difficultyCounts[diff] !== undefined) difficultyCounts[diff] += 1;

        if (ex.feedback.discomfort && ex.feedback.discomfort !== 'none') {
          const area = ex.feedback.discomfortArea || 'general';
          const key = `${ex.name} (${area})`;
          discomfortCounts[key] = (discomfortCounts[key] || 0) + 1;
        }

        if (ex.feedback.enjoyment && ex.feedback.enjoyment <= 2) {
          lowEnjoymentExercises[ex.name] = (lowEnjoymentExercises[ex.name] || 0) + 1;
        }
      }
    }
  }

  // Format Markdown Prompt for Antigravity
  const markdownReport = `# Body Forge Dev Feedback & Progression Tuning Report

**Generated At:** ${new Date().toISOString()}
**Total Sessions Evaluated:** ${sessions.length}
**Total Exercise Feedback Entries:** ${totalExercisesReviewed}

---

## 1. Observed Patterns & Feedback Counts
- **Difficulty Skew:**
  - Too Easy: ${difficultyCounts.too_easy} (${Math.round((difficultyCounts.too_easy / Math.max(1, totalExercisesReviewed)) * 100)}%)
  - Right on Target: ${difficultyCounts.right} (${Math.round((difficultyCounts.right / Math.max(1, totalExercisesReviewed)) * 100)}%)
  - Too Hard: ${difficultyCounts.too_hard} (${Math.round((difficultyCounts.too_hard / Math.max(1, totalExercisesReviewed)) * 100)}%)

- **Discomfort & Pain Reports:**
${
  Object.keys(discomfortCounts).length === 0
    ? '  - No joint discomfort or sharp pain reported. Trainee biomechanics are within safe operational parameters.'
    : Object.entries(discomfortCounts)
        .map(([key, count]) => `  - **${key}**: reported ${count} time(s)`)
        .join('\n')
}

- **Low Enjoyment Variations (Rating <= 2/5):**
${
  Object.keys(lowEnjoymentExercises).length === 0
    ? '  - None. Trainee reports positive movement engagement.'
    : Object.entries(lowEnjoymentExercises)
        .map(([name, count]) => `  - **${name}**: flagged ${count} time(s) for swap consideration`)
        .join('\n')
}

---

## 2. Expected System Behavior
- Trainees reporting 2x consecutive 'too easy' ratings should automatically progress to the next movement step in the analytical progression chain.
- Exercises producing joint discomfort must regress immediately without penalty and flag injury filters.
- Weekly volume increase must be capped strictly at 10% per week, with a lighter deload week every 4th cycle.

---

## 3. Suggested Acceptance Criteria for Antigravity
1. **Kinematic IK Verification**: Verify contact points remain pinned without floor slipping.
2. **Progression Boundary Check**: Ensure volume scaling does not breach 1.8x baseline ceiling.
3. **Safety Escalation**: Confirm Drill Instructor remains completely silent when discomfort or low mood check-ins occur.

*Report ready to copy and paste into Antigravity dev workflow.*
`;

  return {
    markdown: markdownReport,
    metrics: {
      sessionsCount: sessions.length,
      difficultyCounts,
      discomfortCounts,
      lowEnjoymentExercises,
    },
  };
}
