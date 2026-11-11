import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { CARDIO_CONFIG } from '../config/cardioConfig.js';
import { env } from '../config/env.js';
import {
  handleGenerateRoute,
  handleSnapCoordinates,
  handleGetElevation,
  handleRecordRun,
  handleGetRuns,
  handleDeleteRun,
  handleGetPersonalBests,
  generateRouteSchema,
  snapSchema,
  elevationSchema,
  createRunSchema,
} from '../controllers/cardio.controller.js';

const router = Router();

// Rate limiter for route generation
const cardioLimiter = rateLimit({
  windowMs: CARDIO_CONFIG.RATE_LIMIT_WINDOW_MS,
  max: env.NODE_ENV === 'production' ? CARDIO_CONFIG.RATE_LIMIT_MAX : 5000,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many route generation requests. Please wait a moment before trying again.',
  },
});

// Route Generation (accessible via both /route and /routes/generate)
router.post(
  '/routes/generate',
  requireAuth,
  cardioLimiter,
  validate(generateRouteSchema),
  handleGenerateRoute
);
router.post(
  '/route',
  requireAuth,
  cardioLimiter,
  validate(generateRouteSchema),
  handleGenerateRoute
);

// Road Snapping Proxy
router.post('/snap', requireAuth, validate(snapSchema), handleSnapCoordinates);

// Route Elevation Profile Proxy
router.post('/elevation', requireAuth, validate(elevationSchema), handleGetElevation);

// Run Telemetry Logging & History
router.post('/runs', requireAuth, validate(createRunSchema), handleRecordRun);
router.get('/runs', requireAuth, handleGetRuns);
router.delete('/runs/:id', requireAuth, handleDeleteRun);

// Personal Bests (Derived dynamically without duplicate counters)
router.get('/bests', requireAuth, handleGetPersonalBests);

export default router;
