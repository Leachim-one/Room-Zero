import { z } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { CalendarReminder } from '../models/CalendarReminder.js';
import {
  getCalendarBundleForRange,
  createCalendarEventForUser,
  updateCalendarEventForUser,
  deleteCalendarEventForUser,
  getOrCreateCalendarSubscription,
  syncObservanceRemindersForUser,
} from '../services/calendar.service.js';

const reminderRuleSchema = z.object({
  unit: z.enum(['minutes', 'hours', 'days', 'weeks', 'months']).default('days'),
  value: z.number().min(0).max(365).default(1),
  channel: z.enum(['in_app', 'telegram', 'both']).default('both'),
  ringMode: z.boolean().default(false),
});

export const createCalendarEventSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Event title is required').max(140),
    description: z.string().trim().max(1000).optional(),
    category: z
      .enum([
        'custom',
        'document_expiry',
        'birthday',
        'catholic',
        'muslim',
        'milestone',
        'appointment',
      ])
      .optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
    time: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    allDay: z.boolean().optional(),
    timezone: z.string().max(80).optional(),
    recurrence: z
      .object({
        freq: z.enum(['none', 'yearly', 'monthly', 'weekly']).default('none'),
        interval: z.number().int().min(1).max(52).optional(),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      })
      .optional(),
    reminders: z.array(reminderRuleSchema).min(1).max(8).optional(),
    templateKey: z.string().max(40).optional(),
  }),
});

export const updateCalendarEventSchema = z.object({
  params: z.object({
    id: z.string().min(1),
  }),
  body: z.object({
    title: z.string().trim().min(1).max(140).optional(),
    description: z.string().trim().max(1000).optional(),
    category: z
      .enum([
        'custom',
        'document_expiry',
        'birthday',
        'catholic',
        'muslim',
        'milestone',
        'appointment',
      ])
      .optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    time: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    allDay: z.boolean().optional(),
    timezone: z.string().max(80).optional(),
    recurrence: z
      .object({
        freq: z.enum(['none', 'yearly', 'monthly', 'weekly']).optional(),
        interval: z.number().int().min(1).max(52).optional(),
        endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      })
      .optional(),
    reminders: z.array(reminderRuleSchema).min(1).max(8).optional(),
    completed: z.boolean().optional(),
  }),
});

export const updateSubscriptionSchema = z.object({
  body: z.object({
    cbcnHolyDays: z.boolean().optional(),
    catholicMajorFeasts: z.boolean().optional(),
    muslimFestivals: z.boolean().optional(),
    nigerianPublicHolidays: z.boolean().optional(),
    showInCalendarGrid: z.boolean().optional(),
    notifyOnSubscribed: z.boolean().optional(),
    defaultLeadDays: z.number().int().min(0).max(30).optional(),
    mutedObservanceKeys: z.array(z.string().max(80)).max(100).optional(),
  }),
});

export const getCalendarEvents = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const data = await getCalendarBundleForRange({
    userId: req.user._id,
    fromKey: typeof from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : undefined,
    toKey: typeof to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : undefined,
    timezone: req.user?.timezone || 'Africa/Lagos',
  });
  res.status(200).json({ success: true, data });
});

export const postCalendarEvent = asyncHandler(async (req, res) => {
  const event = await createCalendarEventForUser(req.user._id, req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Calendar event created and reminders scheduled.',
    data: { event: event.toJSON() },
  });
});

export const putCalendarEvent = asyncHandler(async (req, res) => {
  const event = await updateCalendarEventForUser(req.user._id, req.params.id, req.body);
  if (!event) {
    throw ApiError.notFound('Calendar event not found.');
  }
  res.status(200).json({
    success: true,
    message: 'Calendar event updated.',
    data: { event: event.toJSON() },
  });
});

export const deleteCalendarEvent = asyncHandler(async (req, res) => {
  const deleted = await deleteCalendarEventForUser(req.user._id, req.params.id);
  if (!deleted) {
    throw ApiError.notFound('Calendar event not found.');
  }
  res.status(200).json({
    success: true,
    message: 'Calendar event removed.',
    data: { id: req.params.id },
  });
});

export const getCalendarSubscriptions = asyncHandler(async (req, res) => {
  const sub = await getOrCreateCalendarSubscription(req.user._id);
  res.status(200).json({ success: true, data: { subscription: sub.toJSON() } });
});

export const putCalendarSubscriptions = asyncHandler(async (req, res) => {
  const sub = await getOrCreateCalendarSubscription(req.user._id);
  const b = req.body || {};
  for (const field of [
    'cbcnHolyDays',
    'catholicMajorFeasts',
    'muslimFestivals',
    'nigerianPublicHolidays',
    'showInCalendarGrid',
    'notifyOnSubscribed',
    'defaultLeadDays',
    'mutedObservanceKeys',
  ]) {
    if (b[field] !== undefined) sub[field] = b[field];
  }
  await sub.save();
  await syncObservanceRemindersForUser(req.user._id, {
    timezone: req.user?.timezone || 'Africa/Lagos',
  });
  res.status(200).json({
    success: true,
    message: 'Calendar observance subscriptions updated.',
    data: { subscription: sub.toJSON() },
  });
});

export const postDismissCalendarReminder = asyncHandler(async (req, res) => {
  const rem = await CalendarReminder.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { status: 'dismissed', readAt: new Date() } },
    { new: true }
  );
  if (!rem) {
    throw ApiError.notFound('Reminder not found.');
  }
  res.status(200).json({
    success: true,
    message: 'Reminder dismissed.',
    data: { reminder: rem.toJSON() },
  });
});
