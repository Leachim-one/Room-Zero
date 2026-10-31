import { Router } from 'express';
import { z } from 'zod';
import { startDrill, submitDrill } from '../controllers/drill.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireUnlocked } from '../middleware/requireUnlocked.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const startSchema = z.object({
  params: z.object({
    track: z.enum(['maths', 'french_spelling']),
  }),
});

const submitSchema = z.object({
  params: z.object({
    track: z.enum(['maths', 'french_spelling']),
  }),
  body: z.object({
    sessionId: z.string().min(1, 'Session ID is required'),
    answers: z.array(
      z.object({
        id: z.string().min(1),
        answer: z.union([z.string(), z.number(), z.null()]).optional(),
        clientElapsedMs: z.number().nonnegative().optional(),
      })
    ),
  }),
});

router.use(requireAuth);

// Both start and submit are guarded by requireUnlocked
router.post(
  '/:track/start',
  validate(startSchema),
  requireUnlocked((req) => req.params.track),
  startDrill
);

router.post(
  '/:track/submit',
  validate(submitSchema),
  requireUnlocked((req) => req.params.track),
  submitDrill
);

export default router;
