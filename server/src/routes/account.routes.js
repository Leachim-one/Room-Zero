import { Router } from 'express';
import { z } from 'zod';
import {
  resetAccount,
  exportAccountData,
  importAccountData,
  getHomeLocation,
  updateHomeLocation,
} from '../controllers/account.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { sensitiveActionLimiter } from '../middleware/rateLimit.middleware.js';
import { PROGRESS_MODULES, PROGRESS_KINDS } from '../models/ProgressEvent.js';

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
    resetSettings: z.boolean().optional().default(false),
  }),
});

const importSchema = z.object({
  body: z.object({
    schemaVersion: z.string().optional(),
    trackStates: z
      .array(
        z
          .object({
            track: z.enum([
              'cs',
              'maths',
              'working_memory',
              'logic',
              'processing_speed',
              'french_spelling',
              'english_spelling',
              'chess',
              'french_writing',
              'biology',
            ]),
            level: z.number().min(1).optional(),
            currentLevelId: z.string().nullable().optional(),
            timeScale: z.number().positive().optional(),
            csQuota: z.number().min(1).optional(),
            csStreak: z.number().min(0).optional(),
            completedLevels: z.array(z.string()).optional(),
            unlocked: z.boolean().optional(),
          })
          .passthrough()
      )
      .max(20)
      .optional(),
    missedWords: z
      .array(
        z
          .object({
            language: z.enum(['french', 'english', 'igbo']),
            word: z.string().min(1).max(160),
            normalizedWord: z.string().min(1).max(160).optional(),
            translation: z.string().max(400).nullable().optional(),
            meaning: z.string().max(1200).nullable().optional(),
            exampleSentence: z.string().max(1200).nullable().optional(),
            mastered: z.boolean().optional(),
            repetitions: z.number().int().min(0).optional(),
            intervalDays: z.number().min(0).optional(),
            easeFactor: z.number().min(1.3).optional(),
          })
          .passthrough()
      )
      .max(2000)
      .optional(),
    progressEvents: z
      .array(
        z
          .object({
            module: z.enum(PROGRESS_MODULES),
            page: z.string().min(1).max(120),
            kind: z.enum(PROGRESS_KINDS),
            date: z.union([z.string(), z.date()]),
            timezone: z.string().max(64).optional(),
            durationSec: z.number().min(0).nullable().optional(),
            passed: z.boolean().nullable().optional(),
            score: z.number().nullable().optional(),
            metrics: z.record(z.unknown()).optional(),
            meta: z.record(z.unknown()).optional(),
            dedupeKey: z.string().max(200).nullable().optional(),
          })
          .passthrough()
      )
      .max(5000)
      .optional(),
    dayLogs: z
      .array(
        z
          .object({
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            dayNumber: z.number().int().min(1).optional(),
            topicsCompleted: z.array(z.string()).optional(),
            projectsCompleted: z.array(z.string()).optional(),
            csQuota: z.number().optional(),
            csQuotaMet: z.boolean().optional(),
            closed: z.boolean().optional(),
          })
          .passthrough()
      )
      .max(730)
      .optional(),
  }),
});

const homeLocationSchema = z.object({
  body: z.object({
    city: z.string().trim().max(80).optional(),
    lat: z.number().min(-90).max(90).nullable().optional(),
    lng: z.number().min(-180).max(180).nullable().optional(),
    timezone: z
      .string()
      .trim()
      .max(64)
      .refine((tz) => {
        if (!tz) return true;
        try {
          Intl.DateTimeFormat('en-US', { timeZone: tz });
          return true;
        } catch {
          return false;
        }
      }, 'Invalid IANA timezone')
      .optional(),
  }),
});

router.use(requireAuth);

// GET & PUT /api/v1/account/home-location
router.get('/home-location', getHomeLocation);
router.put('/home-location', validate(homeLocationSchema), updateHomeLocation);

// GET /api/v1/account/export
router.get('/export', sensitiveActionLimiter, exportAccountData);

// POST /api/v1/account/import
router.post('/import', sensitiveActionLimiter, validate(importSchema), importAccountData);

// POST /api/v1/account/reset
router.post('/reset', sensitiveActionLimiter, validate(resetSchema), resetAccount);

export default router;
