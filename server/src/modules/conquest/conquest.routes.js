import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';
import { LEAD_CHANNELS, LEAD_STATUSES } from './MetaAdsLead.model.js';
import { MetaAdsTemplate, TEMPLATE_CATEGORIES } from './MetaAdsTemplate.model.js';
import { MetaAdsJob, JOB_OFFERS, JOB_CURRENCIES } from './MetaAdsJob.model.js';
import { MetaAdsPriceMenu } from './MetaAdsPriceMenu.model.js';
import {
  getConquestOverview,
  getConquestNextStepSummary,
  completeExclusiveTrack,
  acceptReadyTrack,
  deferReadyTrack,
  updateTrackStep,
  updateTrackCheckpoint,
  upsertDailyLog,
  createMetaAdsLead,
  updateMetaAdsLead,
  toggleLeadFollowup,
  deleteMetaAdsLead,
  exportLeadsAsCsv,
  importLeadsFromCsv,
  createMetaAdsJob,
  updateMetaAdsJob,
  getConquestCalendarEvents,
  getTreasuryIncomeFeed,
} from './conquest.service.js';
import { VentureChapter } from './VentureChapter.model.js';
import {
  rebaseTrackPlan,
  pauseAndSwitchExclusiveTrack,
  computeVentureCapacity,
  draftChapterWithAi,
  getVentureExtensionsPayload,
} from './ventureExtensions.service.js';

const router = Router();

const conquestWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 60 : 5000,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many Conquest updates. Please wait a moment.',
  },
});

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format');

const completeTrackSchema = z.object({
  body: z.object({
    confirmed: z.boolean(),
  }),
});

const acceptTrackSchema = z.object({
  body: z.object({
    startDate: dateKeySchema.optional(),
  }),
});

const updateStepSchema = z.object({
  body: z.object({
    done: z.boolean().optional(),
    evidence_note: z.string().max(1000).optional(),
    due_date: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
  }),
});

const updateCheckpointSchema = z.object({
  body: z.object({
    actual: z.string().max(800).optional(),
    status: z.enum(['pending', 'hit', 'missed']).optional(),
  }),
});

const dailyLogSchema = z.object({
  body: z.object({
    track_id: z.string().optional(),
    date: dateKeySchema.optional(),
    hours: z.number().min(0).max(24).optional(),
    incrementMessages: z.number().int().min(-50).max(200).optional(),
    counters: z
      .object({
        messages: z.number().int().min(0).max(10000).optional(),
        replies: z.number().int().min(0).max(10000).optional(),
        previews: z.number().int().min(0).max(10000).optional(),
        quotes: z.number().int().min(0).max(10000).optional(),
        deposits: z.number().int().min(0).max(10000).optional(),
        income: z.number().min(0).max(1000000000).optional(),
      })
      .optional(),
    lesson: z.string().max(2000).optional(),
  }),
});

const createLeadSchema = z.object({
  body: z.object({
    business: z.string().trim().min(1, 'Business name is required').max(160),
    niche: z.string().trim().max(120).optional().default(''),
    channel: z.enum(LEAD_CHANNELS).optional().default('Instagram'),
    observation: z.string().trim().max(600).optional().default(''),
    status: z.enum(LEAD_STATUSES).optional().default('found'),
    date_messaged: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
    notes: z.string().trim().max(1500).optional().default(''),
  }),
});

const updateLeadSchema = z.object({
  body: z.object({
    business: z.string().trim().min(1).max(160).optional(),
    niche: z.string().trim().max(120).optional(),
    channel: z.enum(LEAD_CHANNELS).optional(),
    observation: z.string().trim().max(600).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    date_messaged: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
    notes: z.string().trim().max(1500).optional(),
  }),
});

const followupToggleSchema = z.object({
  body: z.object({
    done: z.boolean(),
  }),
});

const importCsvSchema = z.object({
  body: z.object({
    csv: z.string().min(5, 'CSV content is required').max(400000),
  }),
});

const createTemplateSchema = z.object({
  body: z.object({
    category: z.enum(TEMPLATE_CATEGORIES),
    title: z.string().trim().min(2).max(160),
    placeholderHint: z.string().trim().max(400).optional().default(''),
    content: z.string().max(8000).optional().default(''),
  }),
});

const updateTemplateSchema = z.object({
  body: z.object({
    category: z.enum(TEMPLATE_CATEGORIES).optional(),
    title: z.string().trim().min(2).max(160).optional(),
    placeholderHint: z.string().trim().max(400).optional(),
    content: z.string().max(8000).optional(),
  }),
});

const createJobSchema = z.object({
  body: z.object({
    leadId: z.string().nullable().optional(),
    client: z.string().trim().min(1, 'Client name is required').max(160),
    offer: z.enum(JOB_OFFERS).default('Starter'),
    price: z.number().min(0).max(1000000000),
    currency: z.enum(JOB_CURRENCIES).optional().default('NGN'),
    fxRateUsed: z.number().min(1).max(100000).optional(),
    depositReceived: z.boolean().optional().default(false),
    balancePaid: z.boolean().optional().default(false),
    cleanFilesReleased: z.boolean().optional().default(false),
    revisionRoundUsed: z.number().int().min(0).max(20).optional().default(0),
    deliveryDate: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
    testimonialReceived: z.boolean().optional().default(false),
    notes: z.string().trim().max(1500).optional().default(''),
  }),
});

const updateJobSchema = z.object({
  body: z.object({
    client: z.string().trim().min(1).max(160).optional(),
    offer: z.enum(JOB_OFFERS).optional(),
    price: z.number().min(0).max(1000000000).optional(),
    currency: z.enum(JOB_CURRENCIES).optional(),
    fxRateUsed: z.number().min(1).max(100000).optional(),
    depositReceived: z.boolean().optional(),
    balancePaid: z.boolean().optional(),
    cleanFilesReleased: z.boolean().optional(),
    revisionRoundUsed: z.number().int().min(0).max(20).optional(),
    deliveryDate: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
    testimonialReceived: z.boolean().optional(),
    notes: z.string().trim().max(1500).optional(),
  }),
});

const updatePriceMenuSchema = z.object({
  body: z.object({
    fxRateNgnPerUsd: z.number().min(1).max(100000).optional(),
    fxReminderNote: z.string().trim().max(300).optional(),
    tiers: z
      .array(
        z.object({
          key: z.string().trim().min(1).max(64),
          label: z.string().trim().min(1).max(140),
          minNgn: z.number().min(0),
          maxNgn: z.number().min(0),
          unit: z.string().trim().max(60).optional().default('per video'),
          notes: z.string().trim().max(300).optional().default(''),
        })
      )
      .min(1)
      .max(20)
      .optional(),
  }),
});

// All Conquest endpoints require authentication
router.use(requireAuth);

// Treasury income feed can be read when EITHER Conquest OR Treasury is enabled
router.get(
  '/treasury-feed',
  asyncHandler(async (req, res, next) => {
    const [conquestOn, treasuryOn] = await Promise.all([
      isModuleEnabledForUser(req.user._id, 'conquest'),
      isModuleEnabledForUser(req.user._id, 'treasury'),
    ]);
    if (!conquestOn && !treasuryOn) {
      return next(
        ApiError.forbidden('Enable Conquest or Treasury in Settings -> Modules.', {
          code: 'module_disabled',
        })
      );
    }
    const data = await getTreasuryIncomeFeed(req.user._id);
    return res.status(200).json({ success: true, data });
  })
);

// All remaining Conquest endpoints require the Conquest module flag to be ON
router.use(requireModule('conquest'));

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const data = await getConquestOverview(req.user._id);
    res.status(200).json({ success: true, data });
  })
);

router.get(
  '/next-step',
  asyncHandler(async (req, res) => {
    const data = await getConquestNextStepSummary(req.user._id);
    res.status(200).json({ success: true, data });
  })
);

router.get(
  '/calendar',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : null;
    const to = typeof req.query.to === 'string' ? req.query.to : null;
    const events = await getConquestCalendarEvents(req.user._id, { from, to });
    res.status(200).json({ success: true, data: { events } });
  })
);

// Exclusive track transitions
router.post(
  '/tracks/:trackId/complete',
  conquestWriteLimiter,
  validate(completeTrackSchema),
  asyncHandler(async (req, res) => {
    const data = await completeExclusiveTrack(req.user._id, req.params.trackId, {
      confirmed: req.body.confirmed,
      reason: 'manual',
    });
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/tracks/:trackId/accept',
  conquestWriteLimiter,
  validate(acceptTrackSchema),
  asyncHandler(async (req, res) => {
    const data = await acceptReadyTrack(req.user._id, req.params.trackId, {
      startDate: req.body.startDate || null,
    });
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/tracks/:trackId/defer',
  conquestWriteLimiter,
  asyncHandler(async (req, res) => {
    const track = await deferReadyTrack(req.user._id, req.params.trackId);
    res.status(200).json({ success: true, data: { track } });
  })
);

// Steps & checkpoints
router.patch(
  '/steps/:stepId',
  conquestWriteLimiter,
  validate(updateStepSchema),
  asyncHandler(async (req, res) => {
    const data = await updateTrackStep(req.user._id, req.params.stepId, req.body);
    res.status(200).json({ success: true, data });
  })
);

router.patch(
  '/checkpoints/:checkpointId',
  conquestWriteLimiter,
  validate(updateCheckpointSchema),
  asyncHandler(async (req, res) => {
    const checkpoint = await updateTrackCheckpoint(
      req.user._id,
      req.params.checkpointId,
      req.body
    );
    res.status(200).json({ success: true, data: { checkpoint } });
  })
);

// 3-minute Daily Log
router.put(
  '/daily-log',
  conquestWriteLimiter,
  validate(dailyLogSchema),
  asyncHandler(async (req, res) => {
    const log = await upsertDailyLog(req.user._id, req.body);
    res.status(200).json({ success: true, data: { log } });
  })
);

// Meta AI Ads Leads + CSV Import/Export + Follow-ups
router.get(
  '/leads/export.csv',
  asyncHandler(async (req, res) => {
    const csv = await exportLeadsAsCsv(req.user._id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="meta-ads-leads.csv"');
    res.status(200).send(csv);
  })
);

router.post(
  '/leads/import',
  conquestWriteLimiter,
  validate(importCsvSchema),
  asyncHandler(async (req, res) => {
    const data = await importLeadsFromCsv(req.user._id, req.body.csv);
    res.status(201).json({ success: true, data });
  })
);

router.post(
  '/leads',
  conquestWriteLimiter,
  validate(createLeadSchema),
  asyncHandler(async (req, res) => {
    const lead = await createMetaAdsLead(req.user._id, req.body);
    res.status(201).json({ success: true, data: { lead } });
  })
);

router.patch(
  '/leads/:leadId',
  conquestWriteLimiter,
  validate(updateLeadSchema),
  asyncHandler(async (req, res) => {
    const lead = await updateMetaAdsLead(req.user._id, req.params.leadId, req.body);
    res.status(200).json({ success: true, data: { lead } });
  })
);

router.patch(
  '/leads/:leadId/followups/:dayOffset',
  conquestWriteLimiter,
  validate(followupToggleSchema),
  asyncHandler(async (req, res) => {
    const lead = await toggleLeadFollowup(
      req.user._id,
      req.params.leadId,
      req.params.dayOffset,
      req.body.done
    );
    res.status(200).json({ success: true, data: { lead } });
  })
);

router.delete(
  '/leads/:leadId',
  conquestWriteLimiter,
  asyncHandler(async (req, res) => {
    const data = await deleteMetaAdsLead(req.user._id, req.params.leadId);
    res.status(200).json({ success: true, data });
  })
);

// Templates CRUD
router.post(
  '/templates',
  conquestWriteLimiter,
  validate(createTemplateSchema),
  asyncHandler(async (req, res) => {
    const template = await MetaAdsTemplate.create({
      userId: req.user._id,
      category: req.body.category,
      title: req.body.title,
      placeholderHint: req.body.placeholderHint || '',
      content: req.body.content || '',
      isSeed: false,
    });
    res.status(201).json({ success: true, data: { template: template.toJSON() } });
  })
);

router.patch(
  '/templates/:templateId',
  conquestWriteLimiter,
  validate(updateTemplateSchema),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.templateId))) {
      throw ApiError.badRequest('Invalid template ID.');
    }
    const template = await MetaAdsTemplate.findOneAndUpdate(
      { _id: req.params.templateId, userId: req.user._id },
      { $set: req.body },
      { new: true }
    );
    if (!template) throw ApiError.notFound('Template not found.');
    res.status(200).json({ success: true, data: { template: template.toJSON() } });
  })
);

router.delete(
  '/templates/:templateId',
  conquestWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.templateId))) {
      throw ApiError.badRequest('Invalid template ID.');
    }
    const deleted = await MetaAdsTemplate.findOneAndDelete({
      _id: req.params.templateId,
      userId: req.user._id,
    });
    if (!deleted) throw ApiError.notFound('Template not found.');
    res.status(200).json({ success: true, data: { deletedId: String(deleted._id) } });
  })
);

// Jobs CRUD (with strict Balance Paid -> Release Clean Files gate & Treasury feed)
router.post(
  '/jobs',
  conquestWriteLimiter,
  validate(createJobSchema),
  asyncHandler(async (req, res) => {
    const data = await createMetaAdsJob(req.user._id, req.body);
    res.status(201).json({ success: true, data });
  })
);

router.patch(
  '/jobs/:jobId',
  conquestWriteLimiter,
  validate(updateJobSchema),
  asyncHandler(async (req, res) => {
    const data = await updateMetaAdsJob(req.user._id, req.params.jobId, req.body);
    res.status(200).json({ success: true, data });
  })
);

router.delete(
  '/jobs/:jobId',
  conquestWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.jobId))) {
      throw ApiError.badRequest('Invalid job ID.');
    }
    const deleted = await MetaAdsJob.findOneAndDelete({
      _id: req.params.jobId,
      userId: req.user._id,
    });
    if (!deleted) throw ApiError.notFound('Job not found.');
    res.status(200).json({ success: true, data: { deletedId: String(deleted._id) } });
  })
);

// Editable Price Menu
router.put(
  '/price-menu',
  conquestWriteLimiter,
  validate(updatePriceMenuSchema),
  asyncHandler(async (req, res) => {
    const menu = await MetaAdsPriceMenu.findOneAndUpdate(
      { userId: req.user._id },
      { $set: req.body },
      { upsert: true, new: true }
    );
    res.status(200).json({ success: true, data: { priceMenu: menu.toJSON() } });
  })
);

// P3 Ventures Extensions: 14-Chapter Playbook, Rebase, Capacity Check, Pause-and-Switch
router.get(
  '/extensions',
  asyncHandler(async (req, res) => {
    const data = await getVentureExtensionsPayload(req.user._id);
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/tracks/:trackId/rebase',
  conquestWriteLimiter,
  validate(z.object({ body: z.object({ newStartDate: dateKeySchema }) })),
  asyncHandler(async (req, res) => {
    const data = await rebaseTrackPlan(req.user._id, req.params.trackId, {
      newStartDate: req.body.newStartDate,
    });
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/tracks/:trackId/pause-switch',
  conquestWriteLimiter,
  validate(z.object({ body: z.object({ confirmedMomentumLoss: z.boolean() }) })),
  asyncHandler(async (req, res) => {
    const data = await pauseAndSwitchExclusiveTrack(req.user._id, req.params.trackId, {
      confirmedMomentumLoss: req.body.confirmedMomentumLoss,
    });
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/capacity',
  validate(
    z.object({
      body: z.object({
        internshipHoursPerWeek: z.number().min(0).max(80).optional(),
        csHoursPerWeek: z.number().min(0).max(60).optional(),
        languagesHoursPerWeek: z.number().min(0).max(40).optional(),
        workoutsHoursPerWeek: z.number().min(0).max(40).optional(),
        ventureHoursPerWeek: z.number().min(0).max(60).optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const data = computeVentureCapacity(req.body);
    res.status(200).json({ success: true, data });
  })
);

router.patch(
  '/chapters/:chapterId',
  conquestWriteLimiter,
  validate(
    z.object({
      body: z.object({
        content: z.string().max(15000),
        sourceStatus: z.enum(['user_imported', 'imported_from_source', 'ai_drafted_needs_review']).optional(),
        reviewedByUser: z.boolean().optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.chapterId))) {
      throw ApiError.badRequest('Invalid chapter ID.');
    }
    const ch = await VentureChapter.findOneAndUpdate(
      { _id: req.params.chapterId, userId: req.user._id },
      {
        $set: {
          content: req.body.content,
          sourceStatus: req.body.sourceStatus || 'user_imported',
          reviewedByUser: req.body.reviewedByUser !== false,
          aiDisclaimer: '',
        },
      },
      { new: true }
    );
    if (!ch) throw ApiError.notFound('Chapter not found.');
    res.status(200).json({ success: true, data: { chapter: ch.toJSON() } });
  })
);

router.post(
  '/chapters/:chapterId/draft-ai',
  conquestWriteLimiter,
  asyncHandler(async (req, res) => {
    const chapter = await draftChapterWithAi(req.user._id, req.params.chapterId);
    res.status(200).json({ success: true, data: { chapter } });
  })
);

export default router;
