import { asyncHandler } from '../utils/asyncHandler.js';
import { resetUserAccountScope } from '../config/modules.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * POST /api/v1/account/reset
 * Resets user data scoped to the specified module or comprehensively ('everything').
 * Requires confirmation = 'RESET'.
 */
export const resetAccount = asyncHandler(async (req, res) => {
  const { scope = 'everything', confirmation } = req.body;

  if (confirmation !== 'RESET') {
    throw ApiError.badRequest('Confirmation must be exactly "RESET" to confirm data wipe');
  }

  const result = await resetUserAccountScope({
    userId: req.user._id,
    scope,
  });

  res.status(200).json({
    success: true,
    message: `Account reset completed for scope: ${scope}`,
    data: result,
  });
});
