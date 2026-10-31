import { Router } from 'express';
import { z } from 'zod';
import { getCurrent, patchProgress, triggerSeed } from '../controllers/curriculum.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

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

router.use(requireAuth);

router.get('/current', getCurrent);
router.post('/seed', triggerSeed);
router.patch('/progress/:itemId', validate(progressSchema), patchProgress);

export default router;
