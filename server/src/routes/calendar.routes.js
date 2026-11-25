import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createCalendarEventSchema,
  updateCalendarEventSchema,
  updateSubscriptionSchema,
  getCalendarEvents,
  postCalendarEvent,
  putCalendarEvent,
  deleteCalendarEvent,
  getCalendarSubscriptions,
  putCalendarSubscriptions,
  postDismissCalendarReminder,
} from '../controllers/calendar.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/events', getCalendarEvents);
router.post('/events', validate(createCalendarEventSchema), postCalendarEvent);
router.put('/events/:id', validate(updateCalendarEventSchema), putCalendarEvent);
router.delete('/events/:id', deleteCalendarEvent);

router.get('/subscriptions', getCalendarSubscriptions);
router.put('/subscriptions', validate(updateSubscriptionSchema), putCalendarSubscriptions);

router.post('/reminders/:id/dismiss', postDismissCalendarReminder);

export default router;
