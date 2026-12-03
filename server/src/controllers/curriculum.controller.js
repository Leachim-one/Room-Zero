import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getCurrentCurriculumState,
  toggleProgress,
  incrementProjectHint,
} from '../services/curriculum.service.js';
import { reviewProjectSubmission } from '../services/projectReviewService.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { seedCurriculum } from '../seeds/seedCurriculum.js';

export const triggerSeed = asyncHandler(async (req, res) => {
  if ((process.env.NODE_ENV ?? env.NODE_ENV) === 'production' && req.user?.role !== 'admin') {
    throw ApiError.forbidden('Only administrators may run curriculum seed in production.');
  }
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

export const revealHint = asyncHandler(async (req, res) => {
  const { projectId } = req.params;
  const { levelId } = req.body;

  const result = await incrementProjectHint({
    userId: req.user._id,
    projectId,
    levelId,
  });

  res.status(200).json({
    success: true,
    message: 'Hint revealed',
    data: result,
  });
});

export const reviewProject = asyncHandler(async (req, res) => {
  const { projectId, levelId, repoUrl, notes, codeSnippet } = req.body;

  const review = await reviewProjectSubmission({
    projectId,
    levelId,
    repoUrl,
    notes,
    codeSnippet,
  });

  res.status(200).json({
    success: true,
    message: 'Project review generated',
    data: review,
  });
});
