import { asyncHandler } from '../utils/asyncHandler.js';
import { getUserFullState } from '../services/state.service.js';
import { computeCrucibleIndexForUser } from '../services/crucibleIndex.service.js';

export const getState = asyncHandler(async (req, res) => {
  const state = await getUserFullState(req.user);

  res.status(200).json({
    success: true,
    data: { state },
  });
});

export const getCrucibleIndex = asyncHandler(async (req, res) => {
  const crucible = await computeCrucibleIndexForUser(req.user._id, req.user);

  res.status(200).json({
    success: true,
    data: crucible,
  });
});
