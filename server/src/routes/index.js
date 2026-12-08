import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import curriculumRoutes from './curriculum.routes.js';
import dayRoutes from './day.routes.js';
import stateRoutes from './state.routes.js';
import drillRoutes from './drill.routes.js';
import instructorRoutes from './instructor.routes.js';
import writingRoutes from './writing.routes.js';
import statsRoutes from './stats.routes.js';
import accountRoutes from './account.routes.js';
import languagesRoutes from './languages.routes.js';
import bodyweightRoutes from './bodyweight.routes.js';
import chessRoutes from './chess.routes.js';
import cardioRoutes from './cardio.routes.js';
import progressRoutes from './progress.routes.js';
import csMentorRoutes from './csMentor.routes.js';
import telegramRoutes from './telegram.routes.js';
import settingsRoutes from './settings.routes.js';
import calendarRoutes from './calendar.routes.js';
import ttsRoutes from './tts.routes.js';
import moduleNavigationRoutes from '../modules/navigation/navigation.routes.js';
import motivationRoutes from '../modules/motivation/motivation.routes.js';
import conquestRoutes from '../modules/conquest/conquest.routes.js';
import treasuryRoutes from '../modules/treasury/treasury.routes.js';
import calendarSearchRoutes from '../modules/calendar-search/calendarSearch.routes.js';
import cardioLiveRoutes from '../modules/cardio-live/cardioLive.routes.js';
import igboStudioRoutes from '../modules/igbo-studio/igboStudio.routes.js';
import readingRoutes from '../modules/reading/reading.routes.js';
import scentGuideRoutes from '../modules/scent-guide/scentGuide.routes.js';
import devicesRoutes from './devices.routes.js';
import syncRoutes from './sync.routes.js';
import { patchProgress } from '../controllers/curriculum.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { idempotencyMiddleware } from '../middleware/idempotency.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getGroqClient, getGroqObservabilityStats, pingGroqHealth, sanitizeSecrets } from '../services/groqService.js';
import { aiGateway } from '../services/aiGateway.service.js';
import { getAuthoritativeNow, sanitizeTimezone } from '../services/csClock.service.js';

const router = Router();

// Health Check Endpoint
router.get('/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

  res.status(200).json({
    success: true,
    status: 'operational',
    service: 'Room Zero API',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbStatus,
    timezone: env.DEFAULT_TZ,
    unlockAll: env.UNLOCK_ALL,
  });
});

// Single consolidated AI Gateway + optional Groq connectivity/resilience probe (?probe=1)
router.get('/ai/health', async (req, res) => {
  const gatewayHealth = aiGateway.getHealth();
  if (req.query?.probe !== '1') {
    return res.status(200).json({
      success: true,
      data: gatewayHealth,
    });
  }

  if (env.NODE_ENV === 'production' && !req.cookies?.token && !req.headers?.authorization) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required for AI diagnostics in production.',
    });
  }

  const client = getGroqClient();
  if (!client) {
    return res.status(200).json({
      success: true,
      data: gatewayHealth,
      ok: false,
      model: env.GROQ_MODEL,
      reason: 'Groq client uninitialized (GROQ_API_KEY is missing or set to placeholder).',
      resilience: getGroqObservabilityStats(),
    });
  }

  try {
    const ping = await pingGroqHealth();
    return res.status(200).json({
      success: true,
      data: gatewayHealth,
      ...ping,
      resilience: getGroqObservabilityStats(),
    });
  } catch (error) {
    const sanitizedReason = sanitizeSecrets(
      error.message || 'Groq API request failed or timed out.'
    );
    return res.status(200).json({
      success: true,
      data: gatewayHealth,
      ok: false,
      model: env.GROQ_MODEL,
      reason: sanitizedReason,
      resilience: getGroqObservabilityStats(),
    });
  }
});

// Authoritative Server Clock Endpoint for client offset synchronization
router.get('/time', (req, res) => {
  const tz = sanitizeTimezone(req.query?.tz || env.DEFAULT_TZ);
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.status(200).json({
    success: true,
    data: getAuthoritativeNow(tz),
  });
});

const progressSchema = z.object({
  params: z.object({
    itemId: z.string().min(1, 'Item ID is required'),
  }),
  body: z.object({
    completed: z.boolean(),
    itemType: z.enum(['topic', 'project', 'requirement']),
    levelId: z.string().min(1, 'Level ID is required'),
  }),
});

// Optional Idempotency-Key deduplication for offline retry safety on POST mutations
router.use(idempotencyMiddleware);

// Mount modular sub-routes
router.use('/auth', authRoutes);
router.use('/curriculum', curriculumRoutes);
router.use('/day', dayRoutes);
router.use('/state', stateRoutes);
router.use('/drills', drillRoutes);
router.use('/instructors', instructorRoutes);
router.use('/writing', writingRoutes);
router.use('/stats', statsRoutes);
router.use('/account', accountRoutes);
router.use('/languages', languagesRoutes);
router.use('/bodyweight', bodyweightRoutes);
router.use('/chess', chessRoutes);
router.use('/cardio', cardioRoutes);
router.use('/progress', progressRoutes);
router.use('/cs-mentor', csMentorRoutes);
router.use('/telegram', telegramRoutes);
router.use('/settings', settingsRoutes);
router.use('/calendar', calendarRoutes);
router.use('/tts', ttsRoutes);
router.use('/modules', moduleNavigationRoutes);
router.use('/motivation', motivationRoutes);
router.use('/conquest', conquestRoutes);
router.use('/treasury', treasuryRoutes);
router.use('/calendar-search', calendarSearchRoutes);
router.use('/cardio-live', cardioLiveRoutes);
router.use('/igbo-studio', igboStudioRoutes);
router.use('/reading', readingRoutes);
router.use('/scent-guide', scentGuideRoutes);
router.use('/devices', devicesRoutes);
router.use('/sync', syncRoutes);

// Spec alias: PATCH /api/v1/progress/:itemId
router.patch('/progress/:itemId', requireAuth, validate(progressSchema), patchProgress);

export default router;
