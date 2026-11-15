import { asyncHandler } from '../utils/asyncHandler.js';
import { startDrillSession, submitDrillSession } from '../services/drill.service.js';

export const startDrill = asyncHandler(async (req, res) => {
  const { track } = req.params;
  const mode = req.query.mode || req.body?.mode || 'word';
  const session = await startDrillSession({
    userId: req.user._id,
    track,
    mode,
  });

  res.status(200).json({
    success: true,
    message: `Drill session for ${track} initialized.`,
    data: session,
  });
});

export const submitDrill = asyncHandler(async (req, res) => {
  const { track } = req.params;
  const { sessionId, answers } = req.body;

  const result = await submitDrillSession({
    userId: req.user._id,
    track,
    sessionId,
    submittedAnswers: answers,
    userTimezone: req.user?.timezone || 'Africa/Lagos',
  });

  res.status(200).json({
    success: true,
    message: `Drill session submitted. Outcome: ${result.outcome.toUpperCase()}`,
    data: result,
  });
});
