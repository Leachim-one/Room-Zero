import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { WhyAnchor } from './WhyAnchor.model.js';
import {
  MotivationMessage,
  MOTIVATION_MODULES,
  MOTIVATION_TRIGGERS,
} from './MotivationMessage.model.js';
import { MotivationSetting } from './MotivationSetting.model.js';
import { MotivationDelivery } from './MotivationDelivery.model.js';
import { MotivationVault } from './MotivationVault.model.js';
import { MotivationWisdom, WISDOM_SOURCES } from './MotivationWisdom.model.js';
import { encryptFieldText } from '../security/fieldCrypto.js';
import {
  ensureMotivationVaultAndWisdomSeeded,
  decryptVaultDoc,
  composeMotivationMessage,
  validateMotivationTone,
} from './motivationComposer.service.js';
import {
  ensureUserMotivationSeeded,
  getTodaysWhyPayload,
  triggerMotivationEvent,
  recordMotivationFeedback,
  buildMotivationDeliveryPayloads,
  interpolateMotivationTokens,
  resolveUserTokenContext,
} from './motivationEngine.service.js';
import { getServerNotificationEnvStatus } from '../../services/csNotifications.service.js';

const router = Router();

const motivationWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 45 : 5000,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many motivation updates. Please wait a moment.',
  },
});

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateSettingsSchema = z.object({
  body: z.object({
    enabled: z.boolean().optional(),
    intensity: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    max_per_day: z.number().int().min(1).max(12).optional(),
    quiet_hours: z
      .object({
        enabled: z.boolean().optional(),
        start: z.string().regex(hhmmRegex, 'Use HH:MM 24h format').optional(),
        end: z.string().regex(hhmmRegex, 'Use HH:MM 24h format').optional(),
      })
      .optional(),
    lockscreen_safe: z.boolean().optional(),
    rest_aware: z.boolean().optional(),
    channels: z
      .object({
        inApp: z.boolean().optional(),
        webPush: z.boolean().optional(),
        telegram: z.boolean().optional(),
      })
      .optional(),
    schedule: z
      .object({
        morningTime: z.string().regex(hhmmRegex).optional(),
        nameReminderTime: z.string().regex(hhmmRegex).optional(),
        fridayCheckpointTime: z.string().regex(hhmmRegex).optional(),
        eveningTime: z.string().regex(hhmmRegex).optional(),
      })
      .optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
  }),
});

const createAnchorSchema = z.object({
  body: z.object({
    key: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[a-z0-9_]+$/i, 'Key must use letters, numbers, or underscores'),
    title: z.string().trim().max(120).optional().default(''),
    text: z.string().trim().min(2).max(500),
    privacy: z.enum(['normal', 'private']).optional().default('normal'),
    enabled: z.boolean().optional().default(true),
  }),
});

const updateAnchorSchema = z.object({
  body: z.object({
    title: z.string().trim().max(120).optional(),
    text: z.string().trim().min(2).max(500).optional(),
    privacy: z.enum(['normal', 'private']).optional(),
    enabled: z.boolean().optional(),
  }),
});

const createMessageSchema = z.object({
  body: z.object({
    text: z.string().trim().min(4).max(600),
    triggers: z
      .array(z.enum(MOTIVATION_TRIGGERS))
      .min(1, 'Select at least one trigger')
      .max(8),
    module: z.enum(MOTIVATION_MODULES).optional().default('all'),
    intensity: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(2),
    privacy: z.enum(['normal', 'private']).optional().default('normal'),
    enabled: z.boolean().optional().default(true),
  }),
});

const updateMessageSchema = z.object({
  body: z.object({
    text: z.string().trim().min(4).max(600).optional(),
    triggers: z.array(z.enum(MOTIVATION_TRIGGERS)).min(1).max(8).optional(),
    module: z.enum(MOTIVATION_MODULES).optional(),
    intensity: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    privacy: z.enum(['normal', 'private']).optional(),
    enabled: z.boolean().optional(),
  }),
});

const feedbackSchema = z.object({
  body: z.object({
    action: z.enum(['up', 'down', 'more_like_this']),
    deliveryId: z.string().trim().optional(),
  }),
});

const triggerSchema = z.object({
  body: z.object({
    trigger: z.enum(MOTIVATION_TRIGGERS).optional().default('morning'),
    module: z.enum(MOTIVATION_MODULES).optional().default('all'),
    context: z
      .object({
        name: z.string().max(80).optional(),
        goal: z.string().max(140).optional(),
        streak: z.union([z.number(), z.string().max(32)]).optional(),
        next_step: z.string().max(160).optional(),
      })
      .optional()
      .default({}),
    channels: z.array(z.enum(['inApp', 'webPush', 'telegram'])).optional(),
    bypassQuietHours: z.boolean().optional().default(false),
    bypassCap: z.boolean().optional().default(false),
  }),
});

function assertObjectId(id, label = 'Resource') {
  if (!mongoose.isValidObjectId(String(id))) {
    throw ApiError.badRequest(`Invalid ${label} ID`);
  }
}

router.use(requireAuth);

// Dashboard "Today's why" widget endpoint
router.get(
  '/today',
  asyncHandler(async (req, res) => {
    const refresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
    const data = await getTodaysWhyPayload(req.user._id, { refresh });
    res.status(200).json({ success: true, data });
  })
);

// In-App Notification Center inbox
router.get(
  '/inbox',
  asyncHandler(async (req, res) => {
    const setting = await ensureUserMotivationSeeded(req.user._id);
    if (!setting.enabled) {
      return res.status(200).json({
        success: true,
        data: { enabled: false, unreadCount: 0, items: [] },
      });
    }

    const limit = Math.min(50, Math.max(1, Number(req.query?.limit || 20)));
    const [items, unreadCount] = await Promise.all([
      MotivationDelivery.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      MotivationDelivery.countDocuments({ userId: req.user._id, readAt: null }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        enabled: true,
        unreadCount,
        items: items.map((d) => ({
          id: String(d._id),
          messageId: d.messageId ? String(d.messageId) : null,
          localDate: d.localDate,
          trigger: d.trigger,
          module: d.module,
          intensity: d.intensity,
          title: d.inAppTitle,
          body: d.inAppBody,
          lockScreenTitle: d.lockScreenTitle,
          lockScreenBody: d.lockScreenBody,
          targetUrl: d.targetUrl,
          isPrivate: Boolean(d.isPrivate),
          isRecoveryMode: Boolean(d.isRecoveryMode),
          isHeavySupport: Boolean(d.isHeavySupport),
          readAt: d.readAt,
          feedback: d.feedback || 'none',
          createdAt: d.createdAt,
        })),
      },
    });
  })
);

router.post(
  '/inbox/read-all',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    await MotivationDelivery.updateMany(
      { userId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );
    res.status(200).json({ success: true, data: { unreadCount: 0 } });
  })
);

router.post(
  '/inbox/:id/read',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'notification');
    await MotivationDelivery.updateOne(
      { _id: req.params.id, userId: req.user._id },
      { $set: { readAt: new Date() } }
    );
    const unreadCount = await MotivationDelivery.countDocuments({
      userId: req.user._id,
      readAt: null,
    });
    res.status(200).json({ success: true, data: { unreadCount } });
  })
);

// Settings CRUD
router.get(
  '/settings',
  asyncHandler(async (req, res) => {
    const setting = await ensureUserMotivationSeeded(req.user._id);
    const envStatus = getServerNotificationEnvStatus();
    res.status(200).json({
      success: true,
      data: {
        settings: setting.toJSON(),
        channelCapabilities: {
          inApp: { ready: true },
          webPush: envStatus.webPush,
          telegram: envStatus.telegram,
        },
        catalog: {
          modules: MOTIVATION_MODULES,
          triggers: MOTIVATION_TRIGGERS,
        },
      },
    });
  })
);

router.put(
  '/settings',
  motivationWriteLimiter,
  validate(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const setting = await ensureUserMotivationSeeded(req.user._id);
    const b = req.body;

    if (typeof b.enabled === 'boolean') setting.enabled = b.enabled;
    if (b.intensity !== undefined) setting.intensity = b.intensity;
    if (b.max_per_day !== undefined) setting.max_per_day = b.max_per_day;
    if (typeof b.lockscreen_safe === 'boolean') setting.lockscreen_safe = b.lockscreen_safe;
    if (typeof b.rest_aware === 'boolean') setting.rest_aware = b.rest_aware;
    if (b.timezone) setting.timezone = b.timezone;
    if (b.quiet_hours) {
      setting.quiet_hours = {
        enabled: b.quiet_hours.enabled ?? setting.quiet_hours?.enabled ?? true,
        start: b.quiet_hours.start ?? setting.quiet_hours?.start ?? '23:00',
        end: b.quiet_hours.end ?? setting.quiet_hours?.end ?? '06:00',
      };
    }
    if (b.channels) {
      setting.channels = {
        inApp: b.channels.inApp ?? setting.channels?.inApp ?? true,
        webPush: b.channels.webPush ?? setting.channels?.webPush ?? true,
        telegram: b.channels.telegram ?? setting.channels?.telegram ?? false,
      };
    }
    if (b.schedule) {
      setting.schedule = {
        morningTime: b.schedule.morningTime ?? setting.schedule?.morningTime ?? '07:00',
        nameReminderTime: b.schedule.nameReminderTime ?? setting.schedule?.nameReminderTime ?? '12:30',
        fridayCheckpointTime:
          b.schedule.fridayCheckpointTime ?? setting.schedule?.fridayCheckpointTime ?? '17:00',
        eveningTime: b.schedule.eveningTime ?? setting.schedule?.eveningTime ?? '21:15',
      };
    }

    await setting.save();
    res.status(200).json({
      success: true,
      message: 'Motivation Engine settings updated.',
      data: { settings: setting.toJSON() },
    });
  })
);

// Why Anchors CRUD
router.get(
  '/anchors',
  asyncHandler(async (req, res) => {
    await ensureUserMotivationSeeded(req.user._id);
    const anchors = await WhyAnchor.find({ userId: req.user._id }).sort({ createdAt: 1 });
    res.status(200).json({
      success: true,
      data: { anchors: anchors.map((a) => a.toJSON()) },
    });
  })
);

router.post(
  '/anchors',
  motivationWriteLimiter,
  validate(createAnchorSchema),
  asyncHandler(async (req, res) => {
    await ensureUserMotivationSeeded(req.user._id);
    const key = req.body.key.toLowerCase();
    const existing = await WhyAnchor.findOne({ userId: req.user._id, key }).lean();
    if (existing) {
      throw ApiError.conflict(`An anchor with key "${key}" already exists.`);
    }
    const anchor = await WhyAnchor.create({
      userId: req.user._id,
      key,
      title: req.body.title || key,
      text: req.body.text,
      privacy: req.body.privacy,
      enabled: req.body.enabled,
      isSeed: false,
    });
    res.status(201).json({ success: true, data: { anchor: anchor.toJSON() } });
  })
);

router.put(
  '/anchors/:id',
  motivationWriteLimiter,
  validate(updateAnchorSchema),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'anchor');
    const anchor = await WhyAnchor.findOne({ _id: req.params.id, userId: req.user._id });
    if (!anchor) throw ApiError.notFound('Why anchor not found.');
    if (req.body.title !== undefined) anchor.title = req.body.title;
    if (req.body.text !== undefined) anchor.text = req.body.text;
    if (req.body.privacy !== undefined) anchor.privacy = req.body.privacy;
    if (req.body.enabled !== undefined) anchor.enabled = req.body.enabled;
    await anchor.save();
    res.status(200).json({ success: true, data: { anchor: anchor.toJSON() } });
  })
);

router.delete(
  '/anchors/:id',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'anchor');
    const deleted = await WhyAnchor.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) throw ApiError.notFound('Why anchor not found.');
    res.status(200).json({ success: true, message: 'Why anchor deleted.' });
  })
);

// Messages Library CRUD
router.get(
  '/messages',
  asyncHandler(async (req, res) => {
    await ensureUserMotivationSeeded(req.user._id);
    const query = { userId: req.user._id };
    if (req.query?.module && MOTIVATION_MODULES.includes(req.query.module)) {
      query.module = req.query.module;
    }
    if (req.query?.trigger && MOTIVATION_TRIGGERS.includes(req.query.trigger)) {
      query.triggers = req.query.trigger;
    }
    if (req.query?.intensity && ['1', '2', '3'].includes(String(req.query.intensity))) {
      query.intensity = Number(req.query.intensity);
    }
    const messages = await MotivationMessage.find(query).sort({ isSeed: -1, createdAt: 1 });
    res.status(200).json({
      success: true,
      data: { messages: messages.map((m) => m.toJSON()) },
    });
  })
);

router.post(
  '/messages',
  motivationWriteLimiter,
  validate(createMessageSchema),
  asyncHandler(async (req, res) => {
    await ensureUserMotivationSeeded(req.user._id);
    const msg = await MotivationMessage.create({
      userId: req.user._id,
      text: req.body.text,
      triggers: req.body.triggers,
      module: req.body.module,
      intensity: req.body.intensity,
      privacy: req.body.privacy,
      enabled: req.body.enabled,
      isSeed: false,
    });
    res.status(201).json({ success: true, data: { message: msg.toJSON() } });
  })
);

router.put(
  '/messages/:id',
  motivationWriteLimiter,
  validate(updateMessageSchema),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'message');
    const msg = await MotivationMessage.findOne({ _id: req.params.id, userId: req.user._id });
    if (!msg) throw ApiError.notFound('Motivation message not found.');
    if (req.body.text !== undefined) msg.text = req.body.text;
    if (req.body.triggers !== undefined) msg.triggers = req.body.triggers;
    if (req.body.module !== undefined) msg.module = req.body.module;
    if (req.body.intensity !== undefined) msg.intensity = req.body.intensity;
    if (req.body.privacy !== undefined) msg.privacy = req.body.privacy;
    if (req.body.enabled !== undefined) msg.enabled = req.body.enabled;
    await msg.save();
    res.status(200).json({ success: true, data: { message: msg.toJSON() } });
  })
);

router.delete(
  '/messages/:id',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'message');
    const deleted = await MotivationMessage.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!deleted) throw ApiError.notFound('Motivation message not found.');
    res.status(200).json({ success: true, message: 'Motivation message deleted.' });
  })
);

// Feedback (thumbs up / thumbs down / more like this)
router.post(
  '/messages/:id/feedback',
  motivationWriteLimiter,
  validate(feedbackSchema),
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'message');
    const result = await recordMotivationFeedback(req.user._id, req.params.id, req.body);
    if (!result) throw ApiError.notFound('Motivation message not found.');
    res.status(200).json({ success: true, data: result });
  })
);

// Trigger motivation notification (used by modules and Admin test preview)
router.post(
  '/trigger',
  motivationWriteLimiter,
  validate(triggerSchema),
  asyncHandler(async (req, res) => {
    const result = await triggerMotivationEvent({
      userId: req.user._id,
      trigger: req.body.trigger,
      module: req.body.module,
      context: req.body.context,
      requestedChannels: req.body.channels || null,
      bypassQuietHours: Boolean(req.body.bypassQuietHours),
      bypassCap: Boolean(req.body.bypassCap),
    });
    res.status(200).json({ success: true, data: result });
  })
);

// Side-by-side preview of lock-screen vs in-app rendering for any message
router.post(
  '/preview',
  validate(
    z.object({
      body: z.object({
        messageId: z.string().trim().optional(),
        text: z.string().trim().max(600).optional(),
        privacy: z.enum(['normal', 'private']).optional(),
        trigger: z.enum(MOTIVATION_TRIGGERS).optional().default('morning'),
        module: z.enum(MOTIVATION_MODULES).optional().default('all'),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const setting = await ensureUserMotivationSeeded(req.user._id);
    const tokenCtx = await resolveUserTokenContext(req.user._id, {}, { timezone: setting.timezone });
    let msg = {
      text: req.body.text || 'Good morning, {name}. One small step today still counts.',
      privacy: req.body.privacy || 'normal',
    };
    if (req.body.messageId && mongoose.isValidObjectId(req.body.messageId)) {
      const found = await MotivationMessage.findOne({
        _id: req.body.messageId,
        userId: req.user._id,
      }).lean();
      if (found) msg = found;
    }
    const renderedText = interpolateMotivationTokens(msg.text, tokenCtx.tokens);
    const preview = buildMotivationDeliveryPayloads({
      message: msg,
      renderedText,
      trigger: req.body.trigger,
      module: req.body.module,
      lockscreenSafe: setting.lockscreen_safe,
      privateAnchorKeys: tokenCtx.privateAnchorKeys,
    });
    res.status(200).json({ success: true, data: preview });
  })
);

// Encrypted "My Reasons" Vault
router.get(
  '/vault',
  asyncHandler(async (req, res) => {
    const vault = await ensureMotivationVaultAndWisdomSeeded(req.user._id);
    res.status(200).json({ success: true, data: decryptVaultDoc(vault) });
  })
);

router.patch(
  '/vault',
  motivationWriteLimiter,
  validate(
    z.object({
      body: z.object({
        excludedThemes: z.array(z.string().trim().max(40)).max(10).optional(),
        chessMetaphorsEnabled: z.boolean().optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const vault = await ensureMotivationVaultAndWisdomSeeded(req.user._id);
    if (Array.isArray(req.body.excludedThemes)) vault.excludedThemes = req.body.excludedThemes;
    if (typeof req.body.chessMetaphorsEnabled === 'boolean') {
      vault.chessMetaphorsEnabled = req.body.chessMetaphorsEnabled;
    }
    await vault.save();
    res.status(200).json({ success: true, data: decryptVaultDoc(vault) });
  })
);

router.post(
  '/vault/entries',
  motivationWriteLimiter,
  validate(
    z.object({
      body: z.object({
        text: z.string().trim().min(3).max(500),
        theme: z
          .enum(['family', 'family_hardship', 'identity', 'ambition', 'resilience', 'custom'])
          .optional()
          .default('custom'),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const vault = await ensureMotivationVaultAndWisdomSeeded(req.user._id);
    vault.entries.push({
      key: `reason_${Date.now()}`,
      theme: req.body.theme,
      textEnc: encryptFieldText(req.body.text),
      enabled: true,
    });
    await vault.save();
    res.status(201).json({ success: true, data: decryptVaultDoc(vault) });
  })
);

router.delete(
  '/vault/entries/:entryId',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    const vault = await ensureMotivationVaultAndWisdomSeeded(req.user._id);
    vault.entries = vault.entries.filter((e) => String(e._id) !== String(req.params.entryId));
    await vault.save();
    res.status(200).json({ success: true, data: decryptVaultDoc(vault) });
  })
);

// Wisdom Library (+ @thepawnwise note importer)
router.get(
  '/wisdom',
  asyncHandler(async (req, res) => {
    await ensureMotivationVaultAndWisdomSeeded(req.user._id);
    const entries = await MotivationWisdom.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: { entries } });
  })
);

router.post(
  '/wisdom',
  motivationWriteLimiter,
  validate(
    z.object({
      body: z.object({
        text: z.string().trim().min(5).max(600),
        source: z.enum(WISDOM_SOURCES).optional().default('channel_note'),
        attribution: z.string().trim().max(140).optional().default(''),
        sourceUrl: z.string().trim().max(400).optional().default(''),
        tags: z.array(z.string().trim().max(32)).max(10).optional().default([]),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const tone = validateMotivationTone(req.body.text);
    if (!tone.ok) {
      throw ApiError.badRequest(
        `Entry violates motivation safety rules (${tone.violations.join(', ')}).`
      );
    }
    const created = await MotivationWisdom.create({
      userId: req.user._id,
      text: req.body.text,
      source: req.body.source,
      attribution: req.body.attribution,
      sourceUrl: req.body.sourceUrl,
      tags: req.body.tags,
      useCount: 0,
      enabled: true,
    });
    res.status(201).json({ success: true, data: { entry: created.toJSON() } });
  })
);

router.delete(
  '/wisdom/:id',
  motivationWriteLimiter,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id, 'wisdom');
    await MotivationWisdom.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.status(200).json({ success: true, data: { deletedId: req.params.id } });
  })
);

// On-demand "Motivate me" structured composer
router.post(
  '/compose',
  motivationWriteLimiter,
  validate(
    z.object({
      body: z.object({
        trigger: z
          .enum(['morning', 'pre_task', 'midday', 'evening', 'setback', 'milestone'])
          .optional()
          .default('morning'),
        intensity: z.enum(['gentle', 'steady', 'fire']).optional(),
        userText: z.string().trim().max(400).optional().default(''),
        useAi: z.boolean().optional().default(true),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const composed = await composeMotivationMessage(req.user._id, req.body);
    res.status(200).json({ success: true, data: composed });
  })
);

export default router;
