import { Router } from 'express';
import { z } from 'zod';
import { getPrompt, submitWriting } from '../controllers/writing.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireUnlocked } from '../middleware/requireUnlocked.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const getPromptSchema = z.object({
  query: z
    .object({
      promptId: z.string().optional(),
    })
    .optional(),
});

const submitWritingSchema = z.object({
  body: z.object({
    promptId: z.string().min(1, 'Prompt ID is required'),
    text: z.string().min(1, 'Writing submission cannot be empty'),
    clientElapsedMs: z.number().nonnegative().optional().default(0),
  }),
});

router.use(requireAuth);

// GET /api/v1/writing/prompt - strictly requires french_writing unlocked (Day 11+)
router.get(
  '/prompt',
  validate(getPromptSchema),
  requireUnlocked('french_writing'),
  getPrompt
);

// POST /api/v1/writing/submit - strictly requires french_writing unlocked (Day 11+)
router.post(
  '/submit',
  validate(submitWritingSchema),
  requireUnlocked('french_writing'),
  submitWriting
);

export default router;
