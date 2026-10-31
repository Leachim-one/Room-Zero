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
import { patchProgress } from '../controllers/curriculum.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { z } from 'zod';
import { env } from '../config/env.js';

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
  });
});

const progressSchema = z.object({
  params: z.object({
    itemId: z.string().min(1, 'Item ID is required'),
  }),
  body: z.object({
    completed: z.boolean(),
    itemType: z.enum(['topic', 'project']),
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

// Spec alias: PATCH /api/v1/progress/:itemId
router.patch('/progress/:itemId', requireAuth, validate(progressSchema), patchProgress);

export default router;
