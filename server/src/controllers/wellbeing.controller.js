import { asyncHandler } from '../utils/asyncHandler.js';
import {
  recordDailyCheckIn,
  handleFeelDownRequest,
  getWellbeingHistory,
  deleteWellbeingEntry,
  clearWellbeingHistory,
  getTodayCheckIn,
} from '../services/wellbeing.service.js';

/**
 * POST /api/v1/bodyweight/wellbeing/checkin
 * Records daily mood, energy, sleep, soreness, and pain check-in.
 */
export const submitCheckIn = asyncHandler(async (req, res) => {
  const result = await recordDailyCheckIn(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: result.safetyEscalated
      ? 'Safety protocol activated. Training paused.'
      : 'Daily check-in logged and training intensity calibrated.',
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/wellbeing/today
 * Retrieves today's check-in status.
 */
export const getTodayCheckInStatus = asyncHandler(async (req, res) => {
  const { date } = req.query;
  const log = await getTodayCheckIn(req.user._id, date);

  res.status(200).json({
    success: true,
    data: {
      hasCheckedIn: Boolean(log),
      checkIn: log,
    },
  });
});

/**
 * POST /api/v1/bodyweight/wellbeing/feel-down
 * "I Feel Down" endpoint: Evaluates safety first, then delivers 3-sentence Mentor message with 1 tiny action.
 */
export const feelDown = asyncHandler(async (req, res) => {
  const noteText = req.body.userNote || req.body.note || '';
  const result = await handleFeelDownRequest(req.user._id, { userNote: noteText });

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * GET /api/v1/bodyweight/wellbeing/history
 * Retrieves private wellbeing history and rolling averages.
 */
export const getHistory = asyncHandler(async (req, res) => {
  const { days = 30 } = req.query;
  const result = await getWellbeingHistory(req.user._id, Number(days));

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * DELETE /api/v1/bodyweight/wellbeing/entry/:id
 * Deletes a single wellbeing entry.
 */
export const deleteEntry = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await deleteWellbeingEntry(req.user._id, id);

  res.status(200).json({
    success: true,
    message: 'Check-in entry removed.',
    data: result,
  });
});

/**
 * DELETE /api/v1/bodyweight/wellbeing/history
 * Clears entire private wellbeing history.
 */
export const clearHistory = asyncHandler(async (req, res) => {
  const result = await clearWellbeingHistory(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Private wellbeing history cleared.',
    data: result,
  });
});
