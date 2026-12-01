import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { WhyAnchor } from './WhyAnchor.model.js';
import { ensureUserMotivationSeeded } from './motivationEngine.service.js';
import { sendTelegramMotivationForUser } from './telegramMotivation.service.js';
import { sanitizeMotivationTypography } from './typographySanitizer.js';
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
    message: 'Too many motivation requests. Please wait a moment.',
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
        telegram: z.boolean().optional(),
      })
      .optional(),
    timezone: z.string().trim().min(2).max(64).optional(),
  }),
});

const sendMotivationSchema = z.object({
  body: z
    .object({
      trigger: z.enum(['button']).optional().default('button'),
    })
    .optional()
    .default({ trigger: 'button' }),
});

router.use(requireAuth);

/**
 * GET /api/v1/motivation/why
 * Returns saved personal Why anchors ONLY (no generated motivation copy in-app).
 */
router.get(
  '/why',
  asyncHandler(async (req, res) => {
    const setting = await ensureUserMotivationSeeded(req.user._id);
    const showTextInApp =
      String(
        process.env.TODAYS_WHY_SHOW_TEXT_IN_APP ?? env.TODAYS_WHY_SHOW_TEXT_IN_APP ?? 'true'
      ).toLowerCase() !== 'false';

    if (!setting.enabled) {
      return res.status(200).json({
        success: true,
        data: { enabled: false, showTextInApp, whys: [] },
      });
    }

    const anchors = await WhyAnchor.find({ userId: req.user._id, active: true })
      .sort({ isPrivate: 1, sortOrder: 1, createdAt: 1 })
      .lean();

    const safeWhys = anchors
      .filter((a) => !a.isPrivate)
      .map((a) => ({
        key: a.key,
        title: sanitizeMotivationTypography(a.title || ''),
        text: sanitizeMotivationTypography(a.text || ''),
      }))
      .filter((w) => Boolean(w.text));

    res.status(200).json({
      success: true,
      data: {
        enabled: true,
        showTextInApp,
        whys: showTextInApp ? safeWhys : [],
      },
    });
  })
);

/**
 * POST /api/v1/motivation/send
 * Generates a unique motivation message based on today's pending work and sends it
 * strictly to Michael's Telegram. NEVER returns the generated message body to the client.
 */
router.post(
  '/send',
  motivationWriteLimiter,
  validate(sendMotivationSchema),
  asyncHandler(async (req, res) => {
    const result = await sendTelegramMotivationForUser({
      userId: req.user._id,
      trigger: 'button',
    });

    res.status(200).json({
      success: true,
      data: {
        ok: true,
        sent: !result.skipped,
        skipped: Boolean(result.skipped),
        reason: result.reason || null,
        activityType: result.activityType,
        sentAt: result.sentAt,
        telegramMessageId: result.telegramMessageId || null,
        dryRun: Boolean(result.dryRun),
      },
    });
  })
);

// Settings CRUD (Telegram-only Motivation configuration)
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
          telegram: envStatus.telegram,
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
    if (b.channels && typeof b.channels.telegram === 'boolean') {
      setting.channels = {
        inApp: false,
        webPush: false,
        telegram: b.channels.telegram,
      };
    }

    await setting.save();
    res.status(200).json({
      success: true,
      message: 'Telegram motivation settings updated.',
      data: { settings: setting.toJSON() },
    });
  })
);

export default router;
