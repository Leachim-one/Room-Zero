import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getWeeklySchedule,
  generateWorkoutSession,
  swapExerciseVariation,
  recordWorkoutSession,
  getBodyweightAnalytics,
} from '../services/bodyweight.service.js';
import {
  getUserProgressionSnapshot,
  calibrateUserPlacement,
} from '../services/progressionLedger.service.js';
import { computeExercisePrescription } from '../services/bodyForgeCoach.service.js';
import { sendBodyForgeWorkoutBrief } from '../services/bodyForgeTelegram.service.js';
import { WorkoutSession } from '../models/WorkoutSession.js';
import { Exercise } from '../models/Exercise.js';

/**
 * GET /api/v1/bodyweight/coach-prescription
 * Returns deterministic target + plain-language "why" prescription for an exercise or muscle group.
 */
export const getCoachPrescription = asyncHandler(async (req, res) => {
  const { exerciseKey, muscleGroup } = req.query;
  const recentSessions = await WorkoutSession.find({
    userId: req.user._id,
    status: 'completed',
  })
    .sort({ completedAt: -1, date: -1 })
    .limit(30)
    .lean();

  if (exerciseKey) {
    const exDoc = await Exercise.findOne({ key: exerciseKey }).lean();
    const prescription = computeExercisePrescription({
      exerciseKey,
      baseTargetReps: exDoc?.defaultReps || 10,
      baseTargetHoldSec: exDoc?.defaultHoldSec || 30,
      isHold: Boolean(exDoc?.isIsometric),
      recentSessions,
    });
    return res.status(200).json({ success: true, data: prescription });
  }

  const filter = muscleGroup ? { muscleGroups: muscleGroup } : {};
  const docs = await Exercise.find(filter).limit(12).lean();
  const list = docs.map((exDoc) =>
    computeExercisePrescription({
      exerciseKey: exDoc.key,
      baseTargetReps: exDoc.defaultReps || 10,
      baseTargetHoldSec: exDoc.defaultHoldSec || 30,
      isHold: Boolean(exDoc.isIsometric),
      recentSessions,
    })
  );
  res.status(200).json({ success: true, data: list });
});

/**
 * GET /api/v1/bodyweight/schedule
 * Retrieves the weekly training calendar centered on internship schedule.
 */
export const getSchedule = asyncHandler(async (req, res) => {
  const result = await getWeeklySchedule({
    userId: req.user._id,
    userTimezone: req.user.timezone || 'Africa/Lagos',
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/session/generate
 * Generates an adaptive session for a target muscle group.
 */
export const generateSession = asyncHandler(async (req, res) => {
  const { muscleGroup = 'chest', customFocus } = req.query;

  const session = await generateWorkoutSession({
    userId: req.user._id,
    muscleGroup,
    customFocus,
  });

  res.status(200).json({
    success: true,
    data: session,
  });
});

/**
 * POST /api/v1/bodyweight/session/swap
 * Swaps an exercise variation along its progression chain (easier or harder).
 */
export const swapExercise = asyncHandler(async (req, res) => {
  const { exerciseKey, direction = 'easier' } = req.body;

  const replacement = await swapExerciseVariation({
    exerciseKey,
    direction,
  });

  res.status(200).json({
    success: true,
    message: `Exercise variation swapped to ${replacement.name}.`,
    data: replacement,
  });
});

/**
 * POST /api/v1/bodyweight/session/submit
 * Persists workout session, evaluates adaptive progression, auto-completes DayLog checklist, records PRs.
 */
export const submitSession = asyncHandler(async (req, res) => {
  const { muscleGroup, programName, durationMin, exercises, overallRPE, notes, rpeMode } = req.body;

  const result = await recordWorkoutSession({
    userId: req.user._id,
    muscleGroup,
    programName,
    durationMin,
    exercises,
    overallRPE,
    notes,
    rpeMode,
    userTimezone: req.user.timezone || 'Africa/Lagos',
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/exercises
 * Lists exercises filtered by muscleGroup or tier.
 */
export const listExercises = asyncHandler(async (req, res) => {
  const { muscleGroup, tier, progressionChain } = req.query;
  const filter = {};
  if (muscleGroup) filter.muscleGroups = muscleGroup;
  if (tier) filter.tier = tier;
  if (progressionChain) filter.progressionChain = progressionChain;

  const exercises = await Exercise.find(filter).sort({ progressionChain: 1, progressionOrder: 1 });

  res.status(200).json({
    success: true,
    data: exercises,
  });
});

/**
 * GET /api/v1/bodyweight/stats
 * Aggregates PRs, weekly muscle volume, and streak.
 */
export const getStats = asyncHandler(async (req, res) => {
  const analytics = await getBodyweightAnalytics({
    userId: req.user._id,
    userTimezone: req.user.timezone || 'Africa/Lagos',
  });

  res.status(200).json({
    success: true,
    data: analytics,
  });
});

/**
 * GET /api/v1/bodyweight/progression
 * Returns live unified DAG progression snapshot, pattern gates, and event ledger.
 */
export const getProgression = asyncHandler(async (req, res) => {
  const snapshot = await getUserProgressionSnapshot(req.user._id);

  res.status(200).json({
    success: true,
    data: snapshot,
  });
});

/**
 * POST /api/v1/bodyweight/progression/calibrate
 * Honestly calibrates placement from verified session history or manual Combine test.
 */
export const postCalibrateProgression = asyncHandler(async (req, res) => {
  const snapshot = await calibrateUserPlacement(req.user._id, req.body || {});

  res.status(200).json({
    success: true,
    message: snapshot.calibration?.summary || 'Placement calibrated.',
    data: snapshot,
  });
});

/**
 * POST /api/v1/bodyweight/telegram/send-today
 * Sends today's prescribed Body Forge exercises + rest times to linked Telegram on demand.
 */
export const postSendTodayTelegram = asyncHandler(async (req, res) => {
  const result = await sendBodyForgeWorkoutBrief({
    userId: req.user._id,
    kind: 'morning',
    bypassScheduleDedup: true,
    bypassQuietHours: true,
    bypassCap: true,
  });

  res.status(200).json({
    success: Boolean(result?.ok),
    message: result?.ok
      ? "Sent today's workout & rest times to your Telegram!"
      : result?.reason || result?.message || 'Link your Telegram Chat ID in Settings to receive workout messages.',
    data: result,
  });
});
