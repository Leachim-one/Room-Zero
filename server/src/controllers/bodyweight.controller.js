import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getWeeklySchedule,
  generateWorkoutSession,
  swapExerciseVariation,
  recordWorkoutSession,
  getBodyweightAnalytics,
} from '../services/bodyweight.service.js';
import { Exercise } from '../models/Exercise.js';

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
  const { muscleGroup, programName, durationMin, exercises, overallRPE, notes } = req.body;

  const result = await recordWorkoutSession({
    userId: req.user._id,
    muscleGroup,
    programName,
    durationMin,
    exercises,
    overallRPE,
    notes,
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
  const { muscleGroup, tier } = req.query;
  const filter = {};
  if (muscleGroup) filter.muscleGroups = muscleGroup;
  if (tier) filter.tier = tier;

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
