import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  getUserModuleFlags,
  updateUserModuleFlag,
} from './moduleFlags.service.js';

const router = Router();

const moduleFlagWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 60 : 5000,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many module toggle updates. Please wait a moment.',
  },
});

const updateModuleFlagSchema = z.object({
  body: z.object({
    flagKey: z.string().trim().min(1, 'flagKey is required').max(64),
    enabled: z.boolean(),
  }),
});

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await getUserModuleFlags(req.user._id);
    res.status(200).json({
      success: true,
      data,
    });
  })
);

router.put(
  '/flags',
  moduleFlagWriteLimiter,
  validate(updateModuleFlagSchema),
  asyncHandler(async (req, res) => {
    const data = await updateUserModuleFlag(req.user._id, req.body);
    res.status(200).json({
      success: true,
      message: 'Module switch updated.',
      data,
    });
  })
);

export default router;
