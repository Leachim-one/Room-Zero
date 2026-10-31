import { Router } from 'express';
import { z } from 'zod';
import { getToday, patchChecklist, closeDay } from '../controllers/day.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireUnlocked } from '../middleware/requireUnlocked.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const checklistSchema = z.object({
  body: z.object({
    item: z.enum(['bodyweight', 'chess', 'biology']),
    completed: z.boolean(),
  }),
});

router.use(requireAuth);

router.get('/today', getToday);
router.patch(
  '/checklist',
  validate(checklistSchema),
  requireUnlocked((req) => req.body.item),
  patchChecklist
);
router.post('/close', closeDay);

export default router;
