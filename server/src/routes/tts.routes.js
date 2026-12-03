import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { getCatalog, postSynthesize } from '../controllers/tts.controller.js';

const router = Router();

const synthesizeSchema = z.object({
  body: z.object({
    text: z.string().trim().min(1, 'text is required').max(1000, 'text too long'),
    voice: z.string().trim().max(80).optional(),
    voiceId: z.string().trim().max(80).optional(),
    persona: z.string().trim().max(80).optional(),
    speed: z.coerce.number().min(0.5).max(2.0).optional(),
  }),
});

router.use(requireAuth);

router.get('/catalog', getCatalog);
router.post('/synthesize', validate(synthesizeSchema), postSynthesize);

export default router;
