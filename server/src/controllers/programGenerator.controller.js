import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getActiveProgram,
  generateWeeklyProgram,
  updateCombineBenchmark,
  applyPostWorkoutFeedback,
  generateDevImprovementReport,
} from '../services/programGenerator.service.js';
import { generateTrainerCoachingBrief } from '../services/hypertrophyTrainer.service.js';

/**
 * GET /api/v1/bodyweight/program/current
 * Retrieves active weekly program with muscle coverage and consistency.
 */
export const getCurrentProgram = asyncHandler(async (req, res) => {
  const program = await getActiveProgram(req.user._id);

  res.status(200).json({
    success: true,
    data: program,
  });
});

/**
 * POST /api/v1/bodyweight/program/generate
 * Generates or regenerates weekly program based on current profile and goals.
 */
export const generateProgram = asyncHandler(async (req, res) => {
  const program = await generateWeeklyProgram({ userId: req.user._id });

  res.status(200).json({
    success: true,
    message: 'Weekly calisthenic program generated.',
    data: program,
  });
});

/**
 * POST /api/v1/bodyweight/program/combine
 * Records Combine baseline test results (pushups, pullups/rows, squats, plank) and updates program.
 */
export const submitCombineResults = asyncHandler(async (req, res) => {
  const { pushupsMax, pullupsMax, squatsMax, plankSec } = req.body;

  const result = await updateCombineBenchmark(req.user._id, {
    pushupsMax,
    pullupsMax,
    squatsMax,
    plankSec,
  });

  res.status(200).json({
    success: true,
    message: 'Combine benchmark assessment updated.',
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/session/feedback
 * Submits 30-second post-workout exercise feedback, applies adaptations, and updates program.
 */
export const submitSessionFeedback = asyncHandler(async (req, res) => {
  const { sessionId, overallRPE, overallEnergy, exerciseFeedbacks, notes } = req.body;

  const result = await applyPostWorkoutFeedback(req.user._id, {
    sessionId,
    overallRPE,
    overallEnergy,
    exerciseFeedbacks,
    notes,
  });

  res.status(200).json({
    success: true,
    message: 'Post-workout feedback recorded and adaptations applied.',
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/dev/report
 * Generates structured Markdown prompt for Antigravity based on trainee feedback patterns.
 */
export const getDevReport = asyncHandler(async (req, res) => {
  const report = await generateDevImprovementReport(req.user._id);

  res.status(200).json({
    success: true,
    data: report,
  });
});

/**
 * GET /api/v1/bodyweight/trainer/assessment
 * Returns deterministic physique proportion assessment, priority muscles, and trainer coaching brief.
 */
export const getTrainerAssessment = asyncHandler(async (req, res) => {
  const result = await generateTrainerCoachingBrief({
    userId: req.user._id,
    sendTelegram: false,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * POST /api/v1/bodyweight/trainer/coaching-brief
 * Generates trainer coaching brief and optionally dispatches it to the user's linked Telegram under [Body Forge].
 */
export const postTrainerCoachingBrief = asyncHandler(async (req, res) => {
  const sendTelegram = req.body?.sendTelegram !== false;
  const result = await generateTrainerCoachingBrief({
    userId: req.user._id,
    sendTelegram,
  });
  res.status(200).json({
    success: true,
    message: result.telegramResult?.ok
      ? 'Personal Trainer hypertrophy brief sent to your Telegram!'
      : result.telegramResult?.reason || 'Trainer coaching brief generated (link Telegram in Settings to receive via bot).',
    data: result,
  });
});
