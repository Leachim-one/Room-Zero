import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { PROGRESS_MODULES, PROGRESS_KINDS } from '../models/ProgressEvent.js';
import {
  recordProgressEvent,
  getProgressSummary,
  getProgressCalendar,
} from '../services/progressEvents.service.js';

export const createEventSchema = z.object({
  body: z.object({
    module: z.enum(PROGRESS_MODULES),
    page: z.string().trim().min(1, 'page is required').max(120),
    kind: z.enum(PROGRESS_KINDS),
    date: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid ISO date')
      .optional(),
    durationSec: z.number().min(0).optional(),
    passed: z.boolean().optional(),
    score: z.number().optional(),
    metrics: z.record(z.any()).optional(),
    meta: z.record(z.any()).optional(),
    dedupeKey: z.string().trim().min(1).max(180).optional(),
  }),
});

export const calendarQuerySchema = z.object({
  query: z.object({
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD')
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD')
      .optional(),
    module: z.enum(PROGRESS_MODULES).optional(),
    tz: z.string().optional(),
  }),
});

export const postProgressEvent = asyncHandler(async (req, res) => {
  const { event, deduped } = await recordProgressEvent(
    req.user._id,
    req.body,
    req.user.timezone
  );

  res.status(deduped ? 200 : 201).json({
    success: true,
    deduped,
    data: { event },
  });
});

export const getSummary = asyncHandler(async (req, res) => {
  const tz = req.query.tz || req.user.timezone;
  const summary = await getProgressSummary(req.user._id, { timezone: tz });

  res.status(200).json({
    success: true,
    data: summary,
  });
});

export const getCalendar = asyncHandler(async (req, res) => {
  const { from, to, module, tz } = req.query;
  const calendar = await getProgressCalendar(req.user._id, {
    from,
    to,
    module,
    timezone: tz || req.user.timezone,
  });

  res.status(200).json({
    success: true,
    data: calendar,
  });
});
