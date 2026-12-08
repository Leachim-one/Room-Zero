import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const QUEUE_STORAGE_KEY = 'roomzero.offline.queue.v1';

export interface OfflineMutationItem {
  id: string;
  idempotencyKey: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  label: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
  nextRetryAt?: number;
}

export interface OfflineExecutor {
  (item: OfflineMutationItem): Promise<unknown>;
}

export interface OfflineFlushOptions {
  ignoreBackoff?: boolean;
  nowMs?: number;
  isPermanentConflict?: (err: unknown) => boolean;
  onConflictDrop?: (item: OfflineMutationItem, err: unknown) => void;
}

export function computeBackoffDelayMs(attempts: number): number {
  const exp = Math.max(0, Number(attempts) || 0);
  return Math.min(30_000, 1000 * Math.pow(2, exp));
}

interface OfflineQueueState {
  hydrated: boolean;
  items: OfflineMutationItem[];
  flushing: boolean;
  hydrate: () => Promise<void>;
  enqueue: (
    item: Omit<OfflineMutationItem, 'id' | 'idempotencyKey' | 'createdAt' | 'attempts'> & {
      idempotencyKey?: string;
    }
  ) => Promise<OfflineMutationItem>;
  removeItem: (id: string) => Promise<void>;
  clearQueue: () => Promise<void>;
  flush: (
    executor: OfflineExecutor,
    options?: OfflineFlushOptions
  ) => Promise<{ processed: number; failed: number }>;
}

async function persistQueue(items: OfflineMutationItem[]) {
  await AsyncStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(items)).catch(() => {});
}

export function makeIdempotencyKey(prefix = 'rzm'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export const useOfflineQueueStore = create<OfflineQueueState>((set, get) => ({
  hydrated: false,
  items: [],
  flushing: false,

  hydrate: async () => {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as OfflineMutationItem[]) : [];
      set({ hydrated: true, items: Array.isArray(parsed) ? parsed : [] });
    } catch {
      set({ hydrated: true, items: [] });
    }
  },

  enqueue: async (input) => {
    const item: OfflineMutationItem = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      idempotencyKey: input.idempotencyKey || makeIdempotencyKey('offline'),
      method: input.method,
      path: input.path,
      body: input.body,
      label: input.label,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    const next = [...get().items, item];
    set({ items: next });
    await persistQueue(next);
    return item;
  },

  removeItem: async (id) => {
    const next = get().items.filter((x) => x.id !== id);
    set({ items: next });
    await persistQueue(next);
  },

  clearQueue: async () => {
    set({ items: [] });
    await persistQueue([]);
  },

  flush: async (executor, options) => {
    if (get().flushing) return { processed: 0, failed: 0 };
    const snapshot = [...get().items];
    if (snapshot.length === 0) return { processed: 0, failed: 0 };

    const nowMs = options?.nowMs ?? Date.now();
    set({ flushing: true });
    let processed = 0;
    let failed = 0;
    const remaining: OfflineMutationItem[] = [];

    for (const item of snapshot) {
      if (!options?.ignoreBackoff && item.nextRetryAt && item.nextRetryAt > nowMs) {
        remaining.push(item);
        continue;
      }

      try {
        await executor(item);
        processed += 1;
      } catch (err) {
        if (options?.isPermanentConflict?.(err)) {
          options.onConflictDrop?.(item, err);
          continue;
        }
        failed += 1;
        const nextAttempts = item.attempts + 1;
        remaining.push({
          ...item,
          attempts: nextAttempts,
          nextRetryAt: nowMs + computeBackoffDelayMs(item.attempts),
          lastError: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    set({ items: remaining, flushing: false });
    await persistQueue(remaining);
    return { processed, failed };
  },
}));
