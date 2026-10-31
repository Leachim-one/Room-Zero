import { asyncHandler } from '../utils/asyncHandler.js';
import { getUserStats } from '../services/stats.service.js';

/**
 * GET /api/v1/stats
 * Aggregates cognitive pressure, track progression, habit consistency,
 * and session history for the authenticated user.
 */
export const getStats = asyncHandler(async (req, res) => {
  const stats = await getUserStats({
    userId: req.user._id,
    userSignupDate: req.user.signupDate,
    userTimezone: req.user.timezone,
  });

  res.status(200).json({
    success: true,
    message: 'User training statistics retrieved successfully',
    data: stats,
  });
});
