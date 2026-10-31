import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  getSchedule,
  generateSession,
  swapExercise,
  submitSession,
  listExercises,
  getStats,
} from '../controllers/bodyweight.controller.js';

const router = Router();

// All bodyweight routes require authentication
router.use(requireAuth);

router.get('/schedule', getSchedule);
router.get('/session/generate', generateSession);
router.post('/session/swap', swapExercise);
router.post('/session/submit', submitSession);
router.get('/exercises', listExercises);
router.get('/stats', getStats);

export default router;
