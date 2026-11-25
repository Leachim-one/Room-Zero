import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import api from '../api/axios';
import { createClockStore, DEFAULT_TIMEZONE } from '../utils/liveClock';

async function fetchServerTimeFromApi() {
  const res = await api.get('/time');
  return res?.data?.data?.epochMs ?? null;
}

const fallbackStore = createClockStore({
  fetchServerTime: fetchServerTimeFromApi,
  defaultTimezone: DEFAULT_TIMEZONE,
});

const NowContext = createContext(fallbackStore);

const BACKGROUND_RESYNC_MS = 5 * 60 * 1000;

export function NowProvider({
  children,
  store: customStore = null,
  resyncIntervalMs = BACKGROUND_RESYNC_MS,
}) {
  const store = useMemo(
    () =>
      customStore ||
      createClockStore({
        fetchServerTime: fetchServerTimeFromApi,
        defaultTimezone: DEFAULT_TIMEZONE,
      }),
    [customStore]
  );

  useEffect(() => {
    void store.resync();

    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        store.handleWakeOrVisibility();
      }
    };
    const onFocusOrOnline = () => {
      store.handleWakeOrVisibility();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocusOrOnline);
      window.addEventListener('online', onFocusOrOnline);
    }

    const driftInterval =
      resyncIntervalMs > 0
        ? setInterval(() => {
            void store.resync();
          }, resyncIntervalMs)
        : null;

    return () => {
      if (driftInterval) clearInterval(driftInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocusOrOnline);
        window.removeEventListener('online', onFocusOrOnline);
      }
      if (!customStore) {
        store.stop();
      }
    };
  }, [store, customStore, resyncIntervalMs]);

  return <NowContext.Provider value={store}>{children}</NowContext.Provider>;
}

/**
 * Subscribe to the shared Room Zero clock aligned to exact second/minute boundaries.
 * Components re-render only on their own requested interval boundary or server resync.
 */
export function useNow(intervalMs = 1000) {
  const store = useContext(NowContext) || fallbackStore;

  const subscribe = useCallback(
    (onStoreChange) => store.subscribe(onStoreChange, intervalMs),
    [store, intervalMs]
  );
  const getSnapshot = useCallback(
    () => store.getSnapshot(intervalMs),
    [store, intervalMs]
  );

  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return useMemo(
    () => ({
      epochMs: snap.epochMs,
      date: new Date(snap.epochMs),
      offsetMs: snap.offsetMs,
      synced: snap.synced,
      resync: store.resync,
      applyServerNow: store.applyServerNow,
      getNowMs: store.getNowMs,
    }),
    [snap, store]
  );
}

/**
 * Access imperative clock methods (timestamps in submit/click handlers) without subscribing to ticks.
 */
export function useNowActions() {
  const store = useContext(NowContext) || fallbackStore;
  return useMemo(
    () => ({
      getNowMs: store.getNowMs,
      resync: store.resync,
      applyServerNow: store.applyServerNow,
    }),
    [store]
  );
}
