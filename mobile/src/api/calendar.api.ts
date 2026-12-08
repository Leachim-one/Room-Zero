import { apiRequest } from './auth.api';

export type CalendarEventCategory =
  | 'custom'
  | 'document_expiry'
  | 'birthday'
  | 'catholic'
  | 'muslim'
  | 'milestone'
  | 'appointment';

export interface CalendarEventItem {
  _id?: string;
  id?: string;
  title: string;
  description?: string;
  category?: CalendarEventCategory | string;
  date: string;
  time?: string;
  allDay?: boolean;
}

export interface CalendarSubscriptions {
  cbcnHolyDays?: boolean;
  catholicMajorFeasts?: boolean;
  muslimFestivals?: boolean;
  nigerianPublicHolidays?: boolean;
  notifyOnSubscribed?: boolean;
}

export function fetchCalendarEvents(from: string, to: string) {
  return apiRequest<{ events?: CalendarEventItem[] }>(
    `/calendar/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  );
}

export function createCalendarEvent(
  payload: {
    title: string;
    date: string;
    category: CalendarEventCategory;
    time?: string;
    allDay?: boolean;
    description?: string;
    recurrence?: { freq: 'none' | 'yearly' | 'monthly' | 'weekly' };
  },
  idempotencyKey?: string
) {
  return apiRequest('/calendar/events', {
    method: 'POST',
    body: payload,
    idempotencyKey,
  });
}

export function deleteCalendarEvent(id: string) {
  return apiRequest(`/calendar/events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchCalendarSubscriptions() {
  return apiRequest<{ subscription?: CalendarSubscriptions } & CalendarSubscriptions>(
    '/calendar/subscriptions'
  );
}

export function updateCalendarSubscriptions(payload: Partial<CalendarSubscriptions>) {
  return apiRequest('/calendar/subscriptions', {
    method: 'PUT',
    body: payload,
  });
}
