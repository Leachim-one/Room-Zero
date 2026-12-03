/**
 * Local-First IndexedDB SWR cache for instant page paints (< 100ms) on weak or offline networks.
 */

const DB_NAME = 'room_zero_local_first_v1';
const STORE_NAME = 'snapshots';
const memoryCache = new Map();

function openCacheDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function buildKey(userId, cacheKey) {
  return `${userId || 'anon'}::${cacheKey}`;
}

export async function readLocalFirst(userId, cacheKey, maxAgeMs = 24 * 60 * 60 * 1000) {
  const fullKey = buildKey(userId, cacheKey);
  const now = Date.now();
  const mem = memoryCache.get(fullKey);
  if (mem && now - mem.savedAt <= maxAgeMs) {
    return mem.data;
  }

  const db = await openCacheDb().catch(() => null);
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(fullKey);
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec || now - rec.savedAt > maxAgeMs) {
          resolve(null);
          return;
        }
        memoryCache.set(fullKey, rec);
        resolve(rec.data);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeLocalFirst(userId, cacheKey, data) {
  const fullKey = buildKey(userId, cacheKey);
  const rec = { key: fullKey, savedAt: Date.now(), data };
  memoryCache.set(fullKey, rec);

  const db = await openCacheDb().catch(() => null);
  if (!db) return;

  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage quota failure
  }
}

export async function clearAllLocalFirstCaches() {
  memoryCache.clear();
  const db = await openCacheDb().catch(() => null);
  if (!db) return;
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
