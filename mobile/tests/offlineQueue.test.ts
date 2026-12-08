import AsyncStorage from '@react-native-async-storage/async-storage';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';

describe('Offline mutation queue store', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await useOfflineQueueStore.getState().clearQueue();
  });

  test('enqueues, persists, retries failed writes, and removes succeeded items cleanly', async () => {
    const item1 = await useOfflineQueueStore.getState().enqueue({
      method: 'POST',
      path: '/treasury/transactions',
      body: { amount: 2500 },
      label: 'Coffee quick log',
      idempotencyKey: 'idem-fixed-1',
    });
    const item2 = await useOfflineQueueStore.getState().enqueue({
      method: 'POST',
      path: '/workouts',
      body: { sets: 3 },
      label: 'Pushups workout',
    });

    expect(item1.idempotencyKey).toBe('idem-fixed-1');
    expect(item2.idempotencyKey).toBeTruthy();
    expect(useOfflineQueueStore.getState().items).toHaveLength(2);

    const summary = await useOfflineQueueStore.getState().flush(async (item) => {
      if (item.path === '/workouts') {
        throw new Error('Still offline');
      }
      return { ok: true };
    });

    expect(summary).toEqual({ processed: 1, failed: 1 });
    const remaining = useOfflineQueueStore.getState().items;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].path).toBe('/workouts');
    expect(remaining[0].attempts).toBe(1);
    expect(remaining[0].lastError).toBe('Still offline');
  });
});
