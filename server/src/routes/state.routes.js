import { Router } from 'express';
import { getState, getCrucibleIndex } from '../controllers/state.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', getState);
router.get('/crucible-index', getCrucibleIndex);

export default router;
