import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { apiClient } from '@/api/auth.api';
import { ApiClientError } from '@/api/client';
import { useAuthStore } from '@/state/authStore';
import { computeBackoffDelayMs, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSyncStore } from '@/state/syncStore';
import {
  collectAffectedQueryKeys,
  flushOfflineQueueNow,
  runDeltaSync,
} from '@/sync/syncEngine';
import { OfflineBanner } from '@/components/OfflineBanner';

let activeQc: QueryClient | null = null;

function createTestQueryClient() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  activeQc = qc;
  return qc;
}

describe('Phase 5 Two-Way Delta Sync & Offline Queue Hardening', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await useOfflineQueueStore.getState().clearQueue();
    await useSyncStore.getState().resetSyncState();
    await useAuthStore.getState().setSession({
      user: { name: 'Tester', email: 'test@roomzero.local' },
      accessToken: 'jwt-access-p5',
      refreshToken: 'jwt-refresh-p5',
      sessionId: 'sess-p5',
      familyId: 'fam-p5',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    cleanup();
    activeQc?.clear();
    activeQc = null;
  });

  test('collectAffectedQueryKeys maps creates, updates, and tombstones across domains', () => {
    const emptyBucket = { created: [], updated: [], deleted: [] };
    const keys = collectAffectedQueryKeys({
      dayLogs: { created: [{ _id: 'd1' }], updated: [], deleted: [] },
      workouts: emptyBucket,
      cardioRuns: { created: [], updated: [], deleted: ['run_deleted_1'] },
      calendarEvents: { created: [], updated: [{ _id: 'ev1' }], deleted: [] },
      treasuryTransactions: { created: [{ id: 'tx1' }], updated: [], deleted: [] },
      treasuryGoals: emptyBucket,
      treasuryBudgets: emptyBucket,
      whyAnchors: emptyBucket,
    });

    expect(keys).toEqual([['dashboard'], ['cardio'], ['calendar'], ['treasury']]);
  });

  test('runDeltaSync passes since cursor, invalidates updated query domains, and saves new serverTime cursor', async () => {
    const qc = createTestQueryClient();
    const invalidateSpy = jest.spyOn(qc, 'invalidateQueries').mockResolvedValue(undefined);
    await useSyncStore.getState().setCursor('2026-12-08T10:00:00.000Z');

    const emptyBucket = { created: [], updated: [], deleted: [] };
    const reqSpy = jest.spyOn(apiClient, 'request').mockResolvedValue({
      serverTime: '2026-12-08T10:05:00.000Z',
      timezone: 'Africa/Porto-Novo',
      localDate: '2026-12-08',
      since: '2026-12-08T10:00:00.000Z',
      hasMore: false,
      changes: {
        dayLogs: emptyBucket,
        workouts: emptyBucket,
        cardioRuns: { created: [], updated: [], deleted: ['run_99'] },
        calendarEvents: emptyBucket,
        treasuryTransactions: { created: [{ id: 'tx_web_1', amount: 4500 }], updated: [], deleted: [] },
        treasuryGoals: emptyBucket,
        treasuryBudgets: emptyBucket,
        whyAnchors: emptyBucket,
      },
      notificationPreferences: null,
    });

    const res = await runDeltaSync(qc);
    expect(reqSpy).toHaveBeenCalledWith(
      '/sync/changes?since=2026-12-08T10%3A00%3A00.000Z&limit=200',
      undefined
    );
    expect(res.synced).toBe(true);
    expect(res.domainsUpdated).toEqual(['cardio', 'treasury']);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['cardio'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['treasury'] });
    expect(useSyncStore.getState().lastSyncedAt).toBe('2026-12-08T10:05:00.000Z');
  });

  test('computeBackoffDelayMs grows exponentially up to 30 seconds', () => {
    expect(computeBackoffDelayMs(0)).toBe(1000);
    expect(computeBackoffDelayMs(1)).toBe(2000);
    expect(computeBackoffDelayMs(2)).toBe(4000);
    expect(computeBackoffDelayMs(5)).toBe(30000);
  });

  test('flushOfflineQueueNow replays with Idempotency-Key, backs off transient errors, and resolves 409 conflict as server-wins', async () => {
    const qc = createTestQueryClient();
    const q = useOfflineQueueStore.getState();

    await q.enqueue({
      method: 'POST',
      path: '/treasury/transactions',
      body: { amount: 1500 },
      label: 'Coffee 1500',
      idempotencyKey: 'idem_tx_1',
    });
    await q.enqueue({
      method: 'PATCH',
      path: '/calendar/events/missing',
      body: { title: 'Stale Edit' },
      label: 'Stale Calendar Edit',
      idempotencyKey: 'idem_cal_conflict',
    });

    const emptyBucket = { created: [], updated: [], deleted: [] };
    jest.spyOn(apiClient, 'request').mockImplementation(async (path, opts) => {
      if (path === '/treasury/transactions' && opts?.idempotencyKey === 'idem_tx_1') {
        throw new Error('Network unavailable');
      }
      if (path === '/calendar/events/missing') {
        throw new ApiClientError('Version conflict', 409);
      }
      if (path.startsWith('/sync/changes')) {
        return {
          serverTime: '2026-12-08T10:15:00.000Z',
          timezone: 'Africa/Porto-Novo',
          localDate: '2026-12-08',
          since: null,
          hasMore: false,
          changes: {
            dayLogs: emptyBucket,
            workouts: emptyBucket,
            cardioRuns: emptyBucket,
            calendarEvents: { created: [], updated: [], deleted: ['missing'] },
            treasuryTransactions: emptyBucket,
            treasuryGoals: emptyBucket,
            treasuryBudgets: emptyBucket,
            whyAnchors: emptyBucket,
          },
          notificationPreferences: null,
        };
      }
      return {};
    });

    const baseTime = 1700000000000;
    const first = await flushOfflineQueueNow(qc, { nowMs: baseTime });
    expect(first).toEqual({ processed: 0, failed: 1, dropped: 1 });
    expect(useSyncStore.getState().conflictNotice).toContain('Server state won');
    expect(useOfflineQueueStore.getState().items.length).toBe(1);
    expect(useOfflineQueueStore.getState().items[0].nextRetryAt).toBe(baseTime + 1000);

    // Before backoff expires, normal flush skips item
    const skipped = await flushOfflineQueueNow(qc, { nowMs: baseTime + 500 });
    expect(skipped).toEqual({ processed: 0, failed: 0, dropped: 0 });

    // After reconnect + backoff expires, item succeeds with same Idempotency-Key
    jest.spyOn(apiClient, 'request').mockResolvedValue({
      serverTime: '2026-12-08T10:16:00.000Z',
      timezone: 'Africa/Porto-Novo',
      localDate: '2026-12-08',
      since: null,
      hasMore: false,
      changes: {
        dayLogs: emptyBucket,
        workouts: emptyBucket,
        cardioRuns: emptyBucket,
        calendarEvents: emptyBucket,
        treasuryTransactions: { created: [{ id: 'tx_replayed' }], updated: [], deleted: [] },
        treasuryGoals: emptyBucket,
        treasuryBudgets: emptyBucket,
        whyAnchors: emptyBucket,
      },
      notificationPreferences: null,
    });

    const second = await flushOfflineQueueNow(qc, { nowMs: baseTime + 2000 });
    expect(second).toEqual({ processed: 1, failed: 0, dropped: 0 });
    expect(useOfflineQueueStore.getState().items.length).toBe(0);
  });

  test('OfflineBanner supports manual Sync Now and dismisses conflict notice', async () => {
    const qc = createTestQueryClient();
    await useOfflineQueueStore.getState().enqueue({
      method: 'POST',
      path: '/treasury/transactions',
      body: { amount: 900 },
      label: 'Snack 900',
      idempotencyKey: 'idem_banner_1',
    });
    useSyncStore.getState().setConflictNotice('Server state won for "Old Item".');

    const emptyBucket = { created: [], updated: [], deleted: [] };
    jest.spyOn(apiClient, 'request').mockResolvedValue({
      serverTime: '2026-12-08T10:20:00.000Z',
      timezone: 'Africa/Porto-Novo',
      localDate: '2026-12-08',
      since: null,
      hasMore: false,
      changes: {
        dayLogs: emptyBucket,
        workouts: emptyBucket,
        cardioRuns: emptyBucket,
        calendarEvents: emptyBucket,
        treasuryTransactions: emptyBucket,
        treasuryGoals: emptyBucket,
        treasuryBudgets: emptyBucket,
        whyAnchors: emptyBucket,
      },
      notificationPreferences: null,
    });

    const screen = await render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <OfflineBanner />
        </ThemeProvider>
      </QueryClientProvider>
    );

    expect(screen.getByText(/Pending offline sync: 1 item queued/i)).toBeTruthy();
    expect(screen.getByTestId('sync-conflict-banner')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('sync-conflict-dismiss-btn'));
    expect(useSyncStore.getState().conflictNotice).toBeNull();

    await fireEvent.press(screen.getByTestId('offline-sync-now-btn'));
    await waitFor(() => {
      expect(useOfflineQueueStore.getState().items.length).toBe(0);
    });
  });
});
