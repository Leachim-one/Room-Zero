import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  getFeatureSettings,
  putFeatureSettings,
} from '../controllers/settings.controller.js';

const router = Router();

const updateFeaturesSchema = z.object({
  body: z
    .object({
      disabledFeatureIds: z.array(z.string().trim().min(1)).max(100).optional(),
      featureId: z.string().trim().min(1).optional(),
      enabled: z.boolean().optional(),
      autoEnableParent: z.boolean().optional(),
    })
    .refine(
      (b) =>
        Array.isArray(b.disabledFeatureIds) ||
        (typeof b.featureId === 'string' && typeof b.enabled === 'boolean'),
      {
        message: 'Provide disabledFeatureIds array or { featureId, enabled }.',
      }
    ),
});

router.use(requireAuth);

router.get('/features', getFeatureSettings);
router.put('/features', validate(updateFeaturesSchema), putFeatureSettings);

export default router;
