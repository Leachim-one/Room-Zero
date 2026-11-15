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
import { patchProgress } from '../controllers/curriculum.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getGroqClient } from '../services/groqService.js';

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

// AI Diagnostics Health Endpoint (Development Mode Only)
router.get('/health/ai', async (req, res) => {
  if (env.NODE_ENV !== 'development') {
    return res.status(404).json({
      success: false,
      message: 'AI diagnostics endpoint is only accessible in development mode.',
    });
  }

  const client = getGroqClient();
  if (!client) {
    return res.status(200).json({
      ok: false,
      model: env.GROQ_MODEL,
      reason: 'Groq client uninitialized (GROQ_API_KEY is missing or set to placeholder).',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const start = Date.now();
    const chat = await client.chat.completions.create(
      {
        messages: [{ role: 'user', content: 'Say OK' }],
        model: env.GROQ_MODEL,
        max_tokens: 10,
      },
      { signal: controller.signal }
    );
    clearTimeout(timeoutId);

    const latencyMs = Date.now() - start;
    return res.status(200).json({
      ok: true,
      model: env.GROQ_MODEL,
      latencyMs,
      response: chat.choices[0]?.message?.content?.trim() || 'OK',
    });
  } catch (error) {
    clearTimeout(timeoutId);
    const sanitizedReason = error.message
      ? error.message.replace(/gsk_[a-zA-Z0-9_-]+/g, '[REDACTED]')
      : 'Groq API request failed or timed out.';
    return res.status(200).json({
      ok: false,
      model: env.GROQ_MODEL,
      reason: sanitizedReason,
    });
  }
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

// Spec alias: PATCH /api/v1/progress/:itemId
router.patch('/progress/:itemId', requireAuth, validate(progressSchema), patchProgress);

export default router;
