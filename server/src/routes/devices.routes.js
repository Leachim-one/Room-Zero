import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { DeviceRegistration } from '../models/DeviceRegistration.js';
import { CsNotificationSetting } from '../models/CsNotificationSetting.js';
import {
  DEFAULT_CHANNEL_PREFS,
  PUSH_TYPE_KEYS,
  sendMobilePushForUser,
} from '../services/pushNotification.service.js';

const router = Router();
router.use(requireAuth);

const registerDeviceSchema = z.object({
  body: z.object({
    platform: z.enum(['android', 'ios']).optional().default('android'),
    pushToken: z.string().trim().min(10, 'Valid pushToken is required').max(512),
    provider: z.enum(['expo', 'fcm']).optional().default('expo'),
    appVersion: z.string().trim().max(32).optional().default('1.0.0'),
    deviceName: z.string().trim().max(80).optional().default('Android Phone'),
  }),
});

const CHANNEL_MODE_ENUM = z.enum(['telegram', 'push', 'both']);

const updatePreferencesSchema = z.object({
  body: z.object({
    mobilePushEnabled: z.boolean().optional(),
    perTypeChannel: z
      .object({
        training: CHANNEL_MODE_ENUM.optional(),
        calendar: CHANNEL_MODE_ENUM.optional(),
        prayer: CHANNEL_MODE_ENUM.optional(),
        birthdays: CHANNEL_MODE_ENUM.optional(),
        motivation: CHANNEL_MODE_ENUM.optional(),
        chess: CHANNEL_MODE_ENUM.optional(),
        treasury: CHANNEL_MODE_ENUM.optional(),
        languages: CHANNEL_MODE_ENUM.optional(),
        csTrack: CHANNEL_MODE_ENUM.optional(),
      })
      .optional(),
    quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  }),
});

const testPushSchema = z.object({
  body: z
    .object({
      typeKey: z.enum(['training', 'calendar', 'prayer', 'birthdays', 'motivation', 'chess', 'treasury', 'languages', 'csTrack']).optional().default('training'),
      title: z.string().trim().min(1).max(120).optional().default('Room Zero Test Notification'),
      text: z.string().trim().min(1).max(300).optional().default('Push delivery verified on your Android device.'),
      deepLinkPath: z.string().trim().max(120).optional().default('/bodyweight'),
    })
    .optional()
    .default({}),
});

router.post(
  '/',
  validate(registerDeviceSchema),
  asyncHandler(async (req, res) => {
    const { platform, pushToken, provider, appVersion, deviceName } = req.body;
    const now = new Date();
    const doc = await DeviceRegistration.findOneAndUpdate(
      { userId: req.user._id, pushToken },
      {
        $set: {
          platform,
          provider,
          appVersion,
          deviceName,
          sessionId: req.authSessionId || null,
          status: 'active',
          invalidReason: '',
          lastSeenAt: now,
        },
      },
      { upsert: true, new: true }
    );

    res.status(201).json({
      success: true,
      data: { device: doc },
    });
  })
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const devices = await DeviceRegistration.find({ userId: req.user._id })
      .sort({ lastSeenAt: -1 })
      .lean();
    res.status(200).json({
      success: true,
      data: {
        devices: devices.map((d) => ({
          id: String(d._id),
          platform: d.platform,
          provider: d.provider,
          deviceName: d.deviceName,
          appVersion: d.appVersion,
          status: d.status,
          invalidReason: d.invalidReason || '',
          lastSeenAt: d.lastSeenAt,
        })),
      },
    });
  })
);

router.delete(
  '/',
  asyncHandler(async (req, res) => {
    const pushToken = String(req.body?.pushToken || req.query?.pushToken || '').trim();
    if (!pushToken) {
      throw ApiError.badRequest('pushToken is required.');
    }
    const del = await DeviceRegistration.deleteOne({ userId: req.user._id, pushToken });
    res.status(200).json({
      success: true,
      data: { removed: del.deletedCount || 0 },
    });
  })
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.id))) {
      throw ApiError.badRequest('Invalid device ID.');
    }
    const del = await DeviceRegistration.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.status(200).json({
      success: true,
      data: { removed: del.deletedCount || 0 },
    });
  })
);

router.get(
  '/preferences',
  asyncHandler(async (req, res) => {
    const setting = await CsNotificationSetting.findOne({ userId: req.user._id }).lean();
    const stored = setting?.channels?.mobilePush?.perTypeChannel || {};
    const perTypeChannel = {};
    for (const k of PUSH_TYPE_KEYS) {
      perTypeChannel[k] = stored[k] || DEFAULT_CHANNEL_PREFS[k];
    }

    res.status(200).json({
      success: true,
      data: {
        mobilePushEnabled: setting?.channels?.mobilePush?.enabled !== false,
        perTypeChannel,
        quietHoursStart: setting?.schedule?.quietHoursStart || '22:00',
        quietHoursEnd: setting?.schedule?.quietHoursEnd || '06:30',
      },
    });
  })
);

router.put(
  '/preferences',
  validate(updatePreferencesSchema),
  asyncHandler(async (req, res) => {
    const { mobilePushEnabled, perTypeChannel, quietHoursStart, quietHoursEnd } = req.body;
    const setObj = {};
    if (typeof mobilePushEnabled === 'boolean') {
      setObj['channels.mobilePush.enabled'] = mobilePushEnabled;
    }
    if (perTypeChannel) {
      for (const [k, v] of Object.entries(perTypeChannel)) {
        if (v) setObj[`channels.mobilePush.perTypeChannel.${k}`] = v;
      }
    }
    if (quietHoursStart) setObj['schedule.quietHoursStart'] = quietHoursStart;
    if (quietHoursEnd) setObj['schedule.quietHoursEnd'] = quietHoursEnd;

    const updated = await CsNotificationSetting.findOneAndUpdate(
      { userId: req.user._id },
      { $set: setObj },
      { upsert: true, new: true }
    ).lean();

    const stored = updated?.channels?.mobilePush?.perTypeChannel || {};
    const merged = {};
    for (const k of PUSH_TYPE_KEYS) {
      merged[k] = stored[k] || DEFAULT_CHANNEL_PREFS[k];
    }

    res.status(200).json({
      success: true,
      data: {
        mobilePushEnabled: updated?.channels?.mobilePush?.enabled !== false,
        perTypeChannel: merged,
        quietHoursStart: updated?.schedule?.quietHoursStart || '22:00',
        quietHoursEnd: updated?.schedule?.quietHoursEnd || '06:30',
      },
    });
  })
);

router.post(
  '/test-push',
  validate(testPushSchema),
  asyncHandler(async (req, res) => {
    const { typeKey, title, text, deepLinkPath } = req.body;
    const result = await sendMobilePushForUser(req.user._id, {
      source: typeKey === 'training' ? 'body_forge' : typeKey === 'treasury' ? 'treasury' : typeKey,
      typeKey,
      title,
      text,
      deepLinkPath,
      dedupeKey: `test_push:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      bypassChannelPreference: true,
      bypassQuietHours: true,
      bypassMute: true,
    });
    res.status(200).json({ success: true, data: result });
  })
);

export default router;
