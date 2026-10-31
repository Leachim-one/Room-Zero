import { Router } from 'express';
import { getLatest } from '../controllers/instructor.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/latest', getLatest);

export default router;
