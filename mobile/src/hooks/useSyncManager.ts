import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSyncStore } from '@/state/syncStore';
import { flushOfflineQueueNow, runDeltaSync } from '@/sync/syncEngine';

export function useSyncManager(enabled: boolean) {
  const queryClient = useQueryClient();
  const hydrateSync = useSyncStore((s) => s.hydrate);
  const queueItems = useOfflineQueueStore((s) => s.items);

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;
    void hydrateSync().then(async () => {
      if (cancelled) return;
      await flushOfflineQueueNow(queryClient);
      if (!cancelled) {
        await runDeltaSync(queryClient);
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void flushOfflineQueueNow(queryClient).then(() => runDeltaSync(queryClient));
      }
    });

    const notifSub = Notifications.addNotificationReceivedListener(() => {
      void runDeltaSync(queryClient);
    });

    return () => {
      cancelled = true;
      appSub.remove();
      notifSub.remove();
    };
  }, [enabled, hydrateSync, queryClient]);

  useEffect(() => {
    if (!enabled || queueItems.length === 0) return undefined;

    const nowMs = Date.now();
    const earliestRetryAt = queueItems.reduce((earliest, item) => {
      const candidate = item.nextRetryAt || nowMs + 1500;
      return Math.min(earliest, candidate);
    }, Number.POSITIVE_INFINITY);

    const delayMs = Math.max(1500, earliestRetryAt - nowMs);
    const timer = setTimeout(() => {
      void flushOfflineQueueNow(queryClient);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [enabled, queueItems, queryClient]);
}
