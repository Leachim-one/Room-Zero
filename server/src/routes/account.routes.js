import { Router } from 'express';
import { z } from 'zod';
import { resetAccount } from '../controllers/account.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const resetSchema = z.object({
  body: z.object({
    scope: z.enum([
      'everything',
      'cs',
      'maths',
      'languages',
      'bodyweight',
      'chess',
      'instructors',
    ]),
    confirmation: z.literal('RESET', {
      errorMap: () => ({ message: 'You must type RESET to confirm this operation.' }),
    }),
  }),
});

router.use(requireAuth);

// POST /api/v1/account/reset
router.post('/reset', validate(resetSchema), resetAccount);

export default router;
