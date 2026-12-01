import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { searchCalendarUnified } from './calendarResolver.js';

const router = Router();
router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 160);
    const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.today || ''))
      ? String(req.query.today)
      : new Date().toISOString().slice(0, 10);
    const allowExternal = req.query.external === '1' || req.query.external === 'true';

    const data = await searchCalendarUnified(req.user._id, q, { todayKey, allowExternal });
    res.status(200).json({ success: true, data });
  })
);

export default router;
