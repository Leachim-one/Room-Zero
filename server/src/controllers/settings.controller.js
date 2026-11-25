import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getUserFeaturePreferences,
  updateUserFeaturePreferences,
} from '../services/featureToggleGuard.service.js';

export const getFeatureSettings = asyncHandler(async (req, res) => {
  const data = await getUserFeaturePreferences(req.user._id);
  res.status(200).json({
    success: true,
    data,
  });
});

export const putFeatureSettings = asyncHandler(async (req, res) => {
  const data = await updateUserFeaturePreferences(req.user._id, req.body);
  res.status(200).json({
    success: true,
    message: 'Feature preferences updated.',
    data,
  });
});
