import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { CARDIO_CONFIG } from '../config/cardioConfig.js';
import {
  handleGenerateRoute,
  handleSnapCoordinates,
  handleGetElevation,
  handleRecordRun,
  handleGetRuns,
  handleDeleteRun,
  handleGetPersonalBests,
  handleGetSavedRoutes,
  handleSaveRoute,
  handleDeleteSavedRoute,
  generateRouteSchema,
  saveCardioRouteSchema,
  snapSchema,
  elevationSchema,
  createRunSchema,
} from '../controllers/cardio.controller.js';

const router = Router();
router.use(requireAuth, requireFeature('bodyweight.cardio'));

// Rate limiter for route generation (30 requests per minute per user)
const cardioLimiter = rateLimit({
  windowMs: CARDIO_CONFIG.RATE_LIMIT_WINDOW_MS,
  max: CARDIO_CONFIG.RATE_LIMIT_MAX || 30,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const resetMs = req.rateLimit?.resetTime?.getTime?.() || Date.now() + CARDIO_CONFIG.RATE_LIMIT_WINDOW_MS;
    const retryAfter = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({
      success: false,
      message: `Too many route generation requests. Wait ${retryAfter}s before trying again or use Free Run.`,
      retryAfter,
    });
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

// Saved Reusable Routes (planned routes & saved Free Run tracks)
router.get('/saved-routes', requireAuth, handleGetSavedRoutes);
router.post('/saved-routes', requireAuth, validate(saveCardioRouteSchema), handleSaveRoute);
router.delete('/saved-routes/:id', requireAuth, handleDeleteSavedRoute);

export default router;
