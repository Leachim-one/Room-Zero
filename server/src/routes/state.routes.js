import { Router } from 'express';
import { getState } from '../controllers/state.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', getState);

export default router;
