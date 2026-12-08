import type { QueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/api/auth.api';
import { ApiClientError } from '@/api/client';
import { fetchSyncChanges, type SyncChangesResponse, type SyncDeltaBucket } from '@/api/sync.api';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSyncStore } from '@/state/syncStore';

function hasDelta(bucket?: SyncDeltaBucket): boolean {
  if (!bucket) return false;
  return (
    (bucket.created?.length || 0) > 0 ||
    (bucket.updated?.length || 0) > 0 ||
    (bucket.deleted?.length || 0) > 0
  );
}

export function collectAffectedQueryKeys(changes: SyncChangesResponse['changes']): string[][] {
  const keys = new Map<string, string[]>();
  const addKey = (queryKey: string[]) => {
    keys.set(queryKey[0], queryKey);
  };

  if (hasDelta(changes.dayLogs) || hasDelta(changes.whyAnchors)) {
    addKey(['dashboard']);
  }
  if (hasDelta(changes.workouts)) {
    addKey(['bodyForge']);
  }
  if (hasDelta(changes.cardioRuns)) {
    addKey(['cardio']);
  }
  if (hasDelta(changes.calendarEvents)) {
    addKey(['calendar']);
  }
  if (
    hasDelta(changes.treasuryTransactions) ||
    hasDelta(changes.treasuryGoals) ||
    hasDelta(changes.treasuryBudgets)
  ) {
    addKey(['treasury']);
  }

  return Array.from(keys.values());
}

export function isPermanentConflictError(err: unknown): boolean {
  if (!(err instanceof ApiClientError)) return false;
  return err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 408 && err.status !== 429;
}

export async function runDeltaSync(queryClient: QueryClient): Promise<{
  synced: boolean;
  domainsUpdated: string[];
  serverTime?: string;
}> {
  const syncStore = useSyncStore.getState();
  if (syncStore.isSyncing) {
    return { synced: false, domainsUpdated: [] };
  }

  syncStore.setSyncing(true);
  syncStore.setSyncError(null);

  try {
    const res = await fetchSyncChanges(syncStore.lastSyncedAt);
    const affectedKeys = collectAffectedQueryKeys(res.changes);

    if (res.notificationPreferences) {
      affectedKeys.push(['notifications']);
    }

    await Promise.all(
      affectedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    );

    if (res.serverTime) {
      await useSyncStore.getState().setCursor(res.serverTime);
    }

    const domainsUpdated = affectedKeys.map((k) => k[0]);
    useSyncStore.getState().setLastInvalidatedDomains(domainsUpdated);
    useSyncStore.getState().setSyncing(false);

    return {
      synced: true,
      domainsUpdated,
      serverTime: res.serverTime,
    };
  } catch (err) {
    useSyncStore.getState().setSyncError(err instanceof Error ? err.message : 'Sync failed');
    useSyncStore.getState().setSyncing(false);
    return { synced: false, domainsUpdated: [] };
  }
}

export async function flushOfflineQueueNow(
  queryClient: QueryClient,
  options?: { ignoreBackoff?: boolean; nowMs?: number }
): Promise<{ processed: number; failed: number; dropped: number }> {
  let dropped = 0;
  const res = await useOfflineQueueStore.getState().flush(
    (item) =>
      apiRequest(item.path, {
        method: item.method,
        body: item.body,
        idempotencyKey: item.idempotencyKey,
      }),
    {
      ignoreBackoff: options?.ignoreBackoff,
      nowMs: options?.nowMs,
      isPermanentConflict: isPermanentConflictError,
      onConflictDrop: (item) => {
        dropped += 1;
        useSyncStore
          .getState()
          .setConflictNotice(
            `Server state won for "${item.label}". Local data has been refreshed.`
          );
      },
    }
  );

  if (res.processed > 0 || dropped > 0) {
    await runDeltaSync(queryClient);
  }

  return { ...res, dropped };
}
