import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  testTelegramSchema,
  devTriggerNudgeSchema,
  telegramPreferencesSchema,
  testRingAlertSchema,
  ringActionSchema,
  sendEncouragementSchema,
  getTelegramStatus,
  putTelegramPreferences,
  postTestTelegram,
  postDetectTelegramChatId,
  getActiveRingAlerts,
  postTestRingAlert,
  postRingAlertAction,
  postSendEncouragement,
  postDevTriggerNudge,
  postTelegramWebhook,
} from '../controllers/telegram.controller.js';

const router = Router();

// Webhook endpoint receives unauthenticated Telegram Bot API updates verified by X-Telegram-Bot-Api-Secret-Token
router.post('/webhook', postTelegramWebhook);

router.use(requireAuth);

router.get('/status', getTelegramStatus);
router.put('/preferences', validate(telegramPreferencesSchema), putTelegramPreferences);
router.post('/test', validate(testTelegramSchema), postTestTelegram);
router.post('/detect-chat-id', postDetectTelegramChatId);
router.get('/ring/active', getActiveRingAlerts);
router.post('/ring/test', validate(testRingAlertSchema), postTestRingAlert);
router.post('/ring/:id/action', validate(ringActionSchema), postRingAlertAction);
router.post('/encouragement/send', validate(sendEncouragementSchema), postSendEncouragement);
router.post('/dev/trigger-nudge', validate(devTriggerNudgeSchema), postDevTriggerNudge);

export default router;
