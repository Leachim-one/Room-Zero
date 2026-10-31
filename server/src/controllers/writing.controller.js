import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getActiveWritingPrompt,
  gradeAndRecordWritingSession,
} from '../services/gradingService.js';

/**
 * GET /api/v1/writing/prompt
 * Retrieves an active French writing prompt calibrated to the user's current track level.
 */
export const getPrompt = asyncHandler(async (req, res) => {
  const result = await getActiveWritingPrompt({
    userId: req.user._id,
    promptId: req.query.promptId,
  });

  res.status(200).json({
    success: true,
    message: 'Active writing prompt retrieved',
    data: result,
  });
});

/**
 * POST /api/v1/writing/submit
 * Submits writing composition for 50/50 deterministic and AI grading.
 */
export const submitWriting = asyncHandler(async (req, res) => {
  const { promptId, text, clientElapsedMs } = req.body;

  const result = await gradeAndRecordWritingSession({
    userId: req.user._id,
    promptId,
    text,
    clientElapsedMs,
  });

  res.status(200).json({
    success: true,
    message: `Writing session evaluated. Outcome: ${result.adaptation.outcome.toUpperCase()}`,
    data: result,
  });
});
