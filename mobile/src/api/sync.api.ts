import { apiRequest } from './auth.api';

export interface SyncDeltaBucket<T = Record<string, unknown>> {
  created: T[];
  updated: T[];
  deleted: string[];
}

export interface SyncChangesResponse {
  serverTime: string;
  timezone: string;
  localDate: string;
  since: string | null;
  hasMore: boolean;
  changes: {
    dayLogs: SyncDeltaBucket;
    workouts: SyncDeltaBucket;
    cardioRuns: SyncDeltaBucket;
    calendarEvents: SyncDeltaBucket;
    treasuryTransactions: SyncDeltaBucket;
    treasuryGoals: SyncDeltaBucket;
    treasuryBudgets: SyncDeltaBucket;
    whyAnchors: SyncDeltaBucket;
  };
  notificationPreferences: {
    updatedAt?: string;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    mobilePushEnabled?: boolean;
  } | null;
}

export interface NotificationScheduleSlot {
  id: string;
  typeKey: string;
  dateKey: string;
  localTimeHHMM: string;
  title: string;
  deepLinkPath: string;
  channelId: string;
}

export interface CalendarReminderSlot {
  id: string;
  eventId: string;
  triggerAt: string;
  title: string;
  category: string;
  channelId: string;
  deepLinkPath: string;
}

export interface NotificationScheduleResponse {
  timezone: string;
  generatedAt: string;
  quietHours: {
    start: string;
    end: string;
  };
  perTypeChannel: Record<string, string>;
  calendarReminders: CalendarReminderSlot[];
  dailySlots: NotificationScheduleSlot[];
}

export function fetchSyncChanges(since?: string | null, limit = 200) {
  const params = new URLSearchParams();
  if (since && since.trim()) {
    params.set('since', since.trim());
  }
  params.set('limit', String(limit));
  return apiRequest<SyncChangesResponse>(`/sync/changes?${params.toString()}`);
}

export function fetchNotificationSchedule(days = 3) {
  return apiRequest<NotificationScheduleResponse>(`/sync/schedule?days=${days}`);
}
