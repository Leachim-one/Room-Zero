import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getTodayLog,
  updateChecklistItem,
  closeDaySession,
} from '../services/day.service.js';

export const getToday = asyncHandler(async (req, res) => {
  const dayLog = await getTodayLog(req.user._id, req.user.signupDate, req.user.timezone);
  res.status(200).json({
    success: true,
    data: { dayLog },
  });
});

export const patchChecklist = asyncHandler(async (req, res) => {
  const { item, completed } = req.body;
  const dayLog = await updateChecklistItem({
    userId: req.user._id,
    userSignupDate: req.user.signupDate,
    userTimezone: req.user.timezone,
    item,
    completed,
  });

  res.status(200).json({
    success: true,
    message: `Checklist item ${item} updated`,
    data: { dayLog },
  });
});

export const closeDay = asyncHandler(async (req, res) => {
  const result = await closeDaySession({
    userId: req.user._id,
    userSignupDate: req.user.signupDate,
    userTimezone: req.user.timezone,
  });

  res.status(200).json({
    success: true,
    message: 'Day session closed successfully.',
    data: result,
  });
});
