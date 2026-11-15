import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createEventSchema,
  calendarQuerySchema,
  postProgressEvent,
  getSummary,
  getCalendar,
} from '../controllers/progressEvents.controller.js';

const router = Router();

router.use(requireAuth);

router.post('/events', validate(createEventSchema), postProgressEvent);
router.get('/summary', getSummary);
router.get('/calendar', validate(calendarQuerySchema), getCalendar);

export default router;
