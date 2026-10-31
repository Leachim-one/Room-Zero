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
  getLessons,
  completeLesson,
  getNextPuzzle,
  submitAttempt,
} from '../controllers/chess.controller.js';

const router = Router();

// All chess routes require auth
router.use(requireAuth);

router.get('/profile', getProfile);
router.get('/leaks', getLeaks);
router.get('/lessons', getLessons);
router.post('/lessons/:lessonId/complete', completeLesson);
router.get('/puzzles/next', getNextPuzzle);
router.post('/puzzles/:puzzleId/attempt', submitAttempt);
router.post('/game', submitGame);
router.post('/resign', resignHandler);
router.get('/games', getGames);
router.get('/games/:gameId', getGame);
router.post('/games/:gameId/analyze', analyzeGame);

export default router;
