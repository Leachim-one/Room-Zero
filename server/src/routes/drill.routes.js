import { Router } from 'express';
import { z } from 'zod';
import { startDrill, submitDrill } from '../controllers/drill.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireUnlocked } from '../middleware/requireUnlocked.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const SUPPORTED_DRILL_TRACKS = [
  'maths',
  'working_memory',
  'logic',
  'processing_speed',
  'french_spelling',
  'english_spelling',
];

const startSchema = z.object({
  params: z.object({
    track: z.enum(SUPPORTED_DRILL_TRACKS),
  }),
});

const submitSchema = z.object({
  params: z.object({
    track: z.enum(SUPPORTED_DRILL_TRACKS),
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

const resolveDrillFeature = (req) => {
  const track = req.params?.track;
  if (track === 'french_spelling') return 'languages.french';
  if (track === 'english_spelling') return 'languages.english';
  return 'drills';
};

// Both start and submit are guarded by requireFeature (user choice) and requireUnlocked (progression)
router.post(
  '/:track/start',
  validate(startSchema),
  requireFeature(resolveDrillFeature),
  requireUnlocked((req) => req.params.track),
  startDrill
);

router.post(
  '/:track/submit',
  validate(submitSchema),
  requireFeature(resolveDrillFeature),
  requireUnlocked((req) => req.params.track),
  submitDrill
);

export default router;
