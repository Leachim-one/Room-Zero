import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import {
  getProfile,
  submitGame,
  resignHandler,
  getGames,
  getGame,
  analyzeGame,
  getLeaks,
  getLessons,
  getLessonChallengeHandler,
  submitLessonAttemptHandler,
  completeLesson,
  lookupOpeningHandler,
  evaluateOpeningHandler,
  getNextPuzzle,
  submitAttempt,
  updateSettings,
  resetRating,
  getMyStyle,
} from '../controllers/chess.controller.js';

const router = Router();

// All chess routes require auth and enabled Chess Lab feature/sub-features
router.use(requireAuth);
router.use(requireFeature('chess'));
router.use('/puzzles', requireFeature('chess.puzzles'));
router.use('/lessons', requireFeature('chess.learn'));
router.use('/openings', requireFeature('chess.learn'));
router.use('/style', requireFeature('chess.style'));
router.use('/leaks', requireFeature('chess.style'));

router.get('/profile', getProfile);
router.put('/settings', updateSettings);
router.post('/reset-rating', resetRating);
router.get('/style', getMyStyle);
router.get('/leaks', getLeaks);
router.get('/lessons', getLessons);
router.get('/lessons/:lessonId/challenge', getLessonChallengeHandler);
router.post('/lessons/:lessonId/attempt', submitLessonAttemptHandler);
router.post('/lessons/:lessonId/complete', completeLesson);
router.get('/openings/lookup', lookupOpeningHandler);
router.post('/openings/evaluate', evaluateOpeningHandler);
router.get('/puzzles/next', getNextPuzzle);
router.post('/puzzles/:puzzleId/attempt', submitAttempt);
router.post('/game', submitGame);
router.post('/resign', resignHandler);
router.get('/games', getGames);
router.get('/games/:gameId', getGame);
router.post('/games/:gameId/analyze', analyzeGame);

export default router;
