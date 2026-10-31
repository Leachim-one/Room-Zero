import { asyncHandler } from '../utils/asyncHandler.js';
import { getLatestInstructorFeedback } from '../services/instructorService.js';

export const getLatest = asyncHandler(async (req, res) => {
  const latestMessage = await getLatestInstructorFeedback(req.user._id);

  res.status(200).json({
    success: true,
    data: {
      message: latestMessage,
    },
  });
});
