import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getUserSyncChanges, getUserNotificationSchedule } from '../services/sync.service.js';

const router = Router();
router.use(requireAuth);

const changesSchema = z.object({
  query: z
    .object({
      since: z.string().trim().optional(),
      limit: z.coerce.number().int().min(1).max(500).optional().default(200),
    })
    .optional()
    .default({}),
});

const scheduleSchema = z.object({
  query: z
    .object({
      days: z.coerce.number().int().min(1).max(14).optional().default(7),
    })
    .optional()
    .default({}),
});

router.get(
  '/changes',
  validate(changesSchema),
  asyncHandler(async (req, res) => {
    const data = await getUserSyncChanges(req.user._id, {
      since: req.query.since || null,
      limit: req.query.limit || 200,
    });
    res.status(200).json({ success: true, data });
  })
);

router.get(
  '/schedule',
  validate(scheduleSchema),
  asyncHandler(async (req, res) => {
    const data = await getUserNotificationSchedule(req.user._id, {
      days: req.query.days || 7,
    });
    res.status(200).json({ success: true, data });
  })
);

export default router;
