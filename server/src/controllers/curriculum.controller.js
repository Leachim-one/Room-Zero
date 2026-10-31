import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getCurrentCurriculumState,
  toggleProgress,
} from '../services/curriculum.service.js';
import { seedCurriculum } from '../seeds/seedCurriculum.js';

export const triggerSeed = asyncHandler(async (req, res) => {
  const result = await seedCurriculum();
  res.status(200).json({
    success: true,
    message: 'Curriculum seeded successfully',
    data: {
      upserted: result.upsertedCount,
      modified: result.modifiedCount,
      matched: result.matchedCount,
    },
  });
});

export const getCurrent = asyncHandler(async (req, res) => {
  const data = await getCurrentCurriculumState(req.user._id, req.user.timezone);
  res.status(200).json({
    success: true,
    data,
  });
});

export const patchProgress = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const { completed, itemType, levelId } = req.body;

  const result = await toggleProgress({
    userId: req.user._id,
    itemId,
    itemType,
    levelId,
    completed,
    userTimezone: req.user.timezone,
    userSignupDate: req.user.signupDate,
  });

  res.status(200).json({
    success: true,
    message: completed ? 'Progress logged' : 'Progress undone',
    data: result,
  });
});
