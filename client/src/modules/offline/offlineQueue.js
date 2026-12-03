/**
 * Offline Write Queue (IndexedDB with in-memory fallback) for Room Zero Growth Suite.
 * Queues non-blocking mutations (Treasury expenses, daily logs, track steps) when offline
 * and flushes them in timestamp order with last-write-wins conflict resolution upon reconnect.
 */

const DB_NAME = 'room_zero_offline_queue_v1';
const STORE_NAME = 'pending_writes';

function openQueueDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const memoryQueue = new Map();

function emitQueueStatus(syncing = false) {
  if (typeof window === 'undefined') return;
  listOfflineWrites()
    .then((rows) => {
      window.dispatchEvent(
        new CustomEvent('rz-sync-status', {
          detail: { pendingCount: rows.length, syncing },
        })
      );
    })
    .catch(() => {});
}

export function resolveLastWriteWins(existing, incoming) {
  if (!existing) return incoming;
  const tA = Number(existing.clientUpdatedAt || 0);
  const tB = Number(incoming.clientUpdatedAt || 0);
  return tB >= tA ? incoming : existing;
}

export async function enqueueOfflineWrite({ method = 'POST', url, body = null, dedupeKey = null }) {
  const entry = {
    id: dedupeKey || `ow_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    method: String(method).toUpperCase(),
    url,
    body,
    clientUpdatedAt: Date.now(),
    attempts: 0,
  };

  const db = await openQueueDb().catch(() => null);
  if (!db) {
    const prev = memoryQueue.get(entry.id);
    const saved = resolveLastWriteWins(prev, entry);
    memoryQueue.set(entry.id, saved);
    emitQueueStatus(false);
    return saved;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(entry.id);
    getReq.onsuccess = () => {
      const winner = resolveLastWriteWins(getReq.result, entry);
      store.put(winner);
      emitQueueStatus(false);
      resolve(winner);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function clearOfflineQueue() {
  memoryQueue.clear();
  const db = await openQueueDb().catch(() => null);
  if (db) {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    }).catch(() => {});
  }
  emitQueueStatus(false);
}

export async function listOfflineWrites() {
  const db = await openQueueDb().catch(() => null);
  if (!db) {
    return [...memoryQueue.values()].sort((a, b) => a.clientUpdatedAt - b.clientUpdatedAt);
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const rows = (req.result || []).sort((a, b) => a.clientUpdatedAt - b.clientUpdatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineWrite(id) {
  const db = await openQueueDb().catch(() => null);
  if (!db) {
    memoryQueue.delete(id);
    emitQueueStatus(false);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(id);
    req.onsuccess = () => {
      emitQueueStatus(false);
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function flushOfflineWrites(requestFn) {
  const pending = await listOfflineWrites();
  if (pending.length === 0) {
    emitQueueStatus(false);
    return { syncedCount: 0, failedCount: 0, synced: [], failed: [] };
  }
  emitQueueStatus(true);
  const synced = [];
  const failed = [];

  for (const item of pending) {
    try {
      await requestFn({
        method: item.method,
        url: item.url,
        data: item.body,
        headers: { 'X-Offline-Idempotency-Key': item.id },
      });
      await removeOfflineWrite(item.id);
      synced.push(item.id);
    } catch (err) {
      failed.push({ id: item.id, reason: err?.message || 'sync_failed' });
    }
  }

  emitQueueStatus(false);
  return { syncedCount: synced.length, failedCount: failed.length, synced, failed };
}

export function attachAutoOfflineSync(requestFn) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => {
    flushOfflineWrites(requestFn).catch(() => {});
  };
  window.addEventListener('online', handler);
  return () => window.removeEventListener('online', handler);
}
