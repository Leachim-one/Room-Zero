import { Router } from 'express';
import { z } from 'zod';
import {
  getCurrent,
  patchProgress,
  triggerSeed,
  revealHint,
  reviewProject,
} from '../controllers/curriculum.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';

const router = Router();

const progressSchema = z.object({
  params: z.object({
    itemId: z.string().min(1, 'Item ID is required'),
  }),
  body: z.object({
    completed: z.boolean(),
    itemType: z.enum(['topic', 'project', 'requirement']),
    levelId: z.string().min(1, 'Level ID is required'),
  }),
});

const hintSchema = z.object({
  params: z.object({
    projectId: z.string().min(1, 'Project ID is required'),
  }),
  body: z.object({
    levelId: z.string().min(1, 'Level ID is required'),
  }),
});

const reviewSchema = z.object({
  body: z.object({
    projectId: z.string().min(1, 'Project ID is required'),
    levelId: z.string().min(1, 'Level ID is required'),
    repoUrl: z.string().optional().default(''),
    notes: z.string().optional().default(''),
    codeSnippet: z.string().optional().default(''),
  }),
});

router.use(requireAuth);

router.get('/current', getCurrent);
router.post('/seed', triggerSeed);
router.patch('/progress/:itemId', validate(progressSchema), patchProgress);
router.patch('/projects/:projectId/hint', validate(hintSchema), revealHint);
router.post('/review', validate(reviewSchema), reviewProject);

export default router;
