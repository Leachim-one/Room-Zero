import { apiRequest } from './auth.api';

export interface SyncDeltaResponse {
  serverTime: string;
  timezone: string;
  localDate: string;
  since: string | null;
  hasMore: boolean;
  changes: Record<
    string,
    {
      created: Array<Record<string, unknown>>;
      updated: Array<Record<string, unknown>>;
      deleted: string[];
    }
  >;
}

export function fetchSyncChanges(since?: string | null, limit = 200) {
  const qs = new URLSearchParams();
  if (since) qs.set('since', since);
  qs.set('limit', String(limit));
  return apiRequest<SyncDeltaResponse>(`/sync/changes?${qs.toString()}`);
}

export function fetchNotificationSchedule(days = 7) {
  return apiRequest<{
    timezone: string;
    generatedAt: string;
    quietHours: { start: string; end: string };
    dailySlots: Array<{
      id: string;
      typeKey: string;
      dateKey: string;
      localTimeHHMM: string;
      title: string;
      deepLinkPath: string;
      channelId: string;
    }>;
  }>(`/sync/schedule?days=${days}`);
}
