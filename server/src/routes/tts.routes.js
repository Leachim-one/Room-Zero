import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { getCatalog, postSynthesize } from '../controllers/tts.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/catalog', getCatalog);
router.post('/synthesize', postSynthesize);

export default router;
