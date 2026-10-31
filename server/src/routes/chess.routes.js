import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import {
  getProfile,
  submitGame,
  resignHandler,
  getGames,
  getGame,
  analyzeGame,
  getLeaks,
} from '../controllers/chess.controller.js';

const router = Router();

// All chess routes require auth
router.use(requireAuth);

router.get('/profile', getProfile);
router.get('/leaks', getLeaks);
router.post('/game', submitGame);
router.post('/resign', resignHandler);
router.get('/games', getGames);
router.get('/games/:gameId', getGame);
router.post('/games/:gameId/analyze', analyzeGame);

export default router;
