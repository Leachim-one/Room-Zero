import { Router } from 'express';
import { z } from 'zod';
import { getPrompt, submitWriting } from '../controllers/writing.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireUnlocked } from '../middleware/requireUnlocked.middleware.js';
import { requireFeature } from '../middleware/requireFeature.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const getPromptSchema = z.object({
  query: z
    .object({
      promptId: z.string().optional(),
      mode: z.enum(['narration', 'category']).optional(),
      category: z.string().optional(),
      excludePromptId: z.string().optional(),
    })
    .optional(),
});

const submitWritingSchema = z.object({
  body: z.object({
    promptId: z.string().min(1, 'Prompt ID is required'),
    text: z.string().min(1, 'Writing submission cannot be empty'),
    clientElapsedMs: z.number().nonnegative().optional().default(0),
    targetWords: z
      .array(
        z.union([
          z.string(),
          z.object({
            word: z.string().min(1),
            english: z.string().optional(),
            partOfSpeech: z.string().optional(),
            gender: z.string().optional(),
            theme: z.string().optional(),
            irregularPlural: z.string().optional(),
            acceptedForms: z.array(z.string()).optional(),
            source: z.string().optional(),
          }),
        ])
      )
      .optional(),
  }),
});

router.use(requireAuth);
router.use(requireFeature('languages.write'));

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
