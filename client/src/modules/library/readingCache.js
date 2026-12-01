const DB_NAME = 'room_zero_reading_v1';
const DB_VERSION = 1;
const STORES = ['files', 'chapters', 'covers', 'epubLocations'];

let overviewSnapshot = null;
const bookMetaCache = new Map();
const chapterTextCache = new Map();
const chapterInflight = new Map();
const fileBufferCache = new Map();
const fileInflight = new Map();
const coverUrlCache = new Map();
const coverFailSet = new Set();
const coverInflight = new Map();

let dbPromise = null;

function openReadingDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name);
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(storeName, key) {
  const db = await openReadingDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(storeName, key, val) {
  const db = await openReadingDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeletePrefix(storeName, prefix) {
  const db = await openReadingDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.openKeyCursor();
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (!cursor) return;
        if (String(cursor.key).startsWith(prefix)) {
          store.delete(cursor.key);
        }
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// --- Overview & Book Metadata Memory Cache ---

export function getCachedOverview() {
  return overviewSnapshot;
}

export function setCachedOverview(data) {
  if (!data) return;
  overviewSnapshot = data;
}

export function updateCachedOverviewBooks(updater) {
  if (!overviewSnapshot) return;
  const nextBooks = updater(overviewSnapshot.books || []);
  overviewSnapshot = { ...overviewSnapshot, books: nextBooks };
}

export function updateCachedOverviewSettings(patch) {
  if (!overviewSnapshot || !patch) return;
  overviewSnapshot = {
    ...overviewSnapshot,
    settings: { ...(overviewSnapshot.settings || {}), ...patch },
  };
}

export function getCachedBookMeta(bookId) {
  return bookMetaCache.get(String(bookId)) || null;
}

export function setCachedBookMeta(book) {
  if (!book?._id) return;
  bookMetaCache.set(String(book._id), book);
  updateCachedOverviewBooks((prev) =>
    prev.map((b) => (String(b._id) === String(book._id) ? { ...b, ...book } : b))
  );
}

// --- Full Book Binary (IndexedDB + small RAM LRU) ---

export async function getCachedBookFile(bookId, storageKey, fetcher) {
  const key = `${bookId}:${storageKey || 'default'}`;
  if (fileBufferCache.has(key)) {
    return fileBufferCache.get(key);
  }
  if (fileInflight.has(key)) {
    return fileInflight.get(key);
  }

  const p = (async () => {
    const idbVal = await idbGet('files', key);
    if (idbVal instanceof ArrayBuffer && idbVal.byteLength > 0) {
      rememberFileBuffer(key, idbVal);
      return idbVal;
    }
    const fresh = await fetcher();
    if (fresh instanceof ArrayBuffer && fresh.byteLength > 0) {
      rememberFileBuffer(key, fresh);
      idbSet('files', key, fresh).catch(() => {});
    }
    return fresh;
  })();

  fileInflight.set(key, p);
  try {
    return await p;
  } finally {
    fileInflight.delete(key);
  }
}

function rememberFileBuffer(key, buf) {
  if (fileBufferCache.size >= 3) {
    const firstKey = fileBufferCache.keys().next().value;
    if (firstKey && firstKey !== key) fileBufferCache.delete(firstKey);
  }
  fileBufferCache.set(key, buf);
}

// --- Chapter Text Cache + Prefetch ---

export async function getCachedChapterText(bookId, chapterIndex, fetcher) {
  const idx = Math.max(0, Number(chapterIndex) || 0);
  const key = `${bookId}:ch:${idx}`;
  if (chapterTextCache.has(key)) {
    return chapterTextCache.get(key);
  }
  if (chapterInflight.has(key)) {
    return chapterInflight.get(key);
  }

  const p = (async () => {
    const idbVal = await idbGet('chapters', key);
    if (typeof idbVal === 'string' && idbVal.length > 0) {
      chapterTextCache.set(key, idbVal);
      return idbVal;
    }
    const text = await fetcher();
    const safeText = typeof text === 'string' ? text : '';
    chapterTextCache.set(key, safeText);
    if (safeText.length > 0) {
      idbSet('chapters', key, safeText).catch(() => {});
    }
    return safeText;
  })();

  chapterInflight.set(key, p);
  try {
    return await p;
  } finally {
    chapterInflight.delete(key);
  }
}

export function prefetchChapterText(bookId, chapterIndex, fetcher) {
  const idx = Math.max(0, Number(chapterIndex) || 0);
  const key = `${bookId}:ch:${idx}`;
  if (chapterTextCache.has(key) || chapterInflight.has(key)) return;
  getCachedChapterText(bookId, idx, fetcher).catch(() => {});
}

// --- EPUB Precomputed Locations Cache (instant % across reopens) ---

export async function getCachedEpubLocations(bookId, storageKey) {
  const key = `${bookId}:${storageKey || 'default'}:loc`;
  const val = await idbGet('epubLocations', key);
  return typeof val === 'string' && val.length > 2 ? val : null;
}

export async function setCachedEpubLocations(bookId, storageKey, jsonString) {
  if (!jsonString || typeof jsonString !== 'string') return;
  const key = `${bookId}:${storageKey || 'default'}:loc`;
  await idbSet('epubLocations', key, jsonString);
}

// --- Cover Blob + Object URL Cache ---

export async function getCachedCoverUrl(bookId, coverKey, fetcher) {
  const key = `${bookId}:${coverKey || 'none'}`;
  if (coverUrlCache.has(key)) return coverUrlCache.get(key);
  if (coverFailSet.has(key)) throw new Error('Cover previously failed');
  if (coverInflight.has(key)) return coverInflight.get(key);

  const p = (async () => {
    try {
      const idbBlob = await idbGet('covers', key);
      if (idbBlob instanceof Blob && idbBlob.size > 0) {
        const url = URL.createObjectURL(idbBlob);
        coverUrlCache.set(key, url);
        return url;
      }
      const blob = await fetcher();
      if (!(blob instanceof Blob) || blob.size === 0) {
        throw new Error('Empty cover blob');
      }
      const url = URL.createObjectURL(blob);
      coverUrlCache.set(key, url);
      idbSet('covers', key, blob).catch(() => {});
      return url;
    } catch (err) {
      coverFailSet.add(key);
      throw err;
    }
  })();

  coverInflight.set(key, p);
  try {
    return await p;
  } finally {
    coverInflight.delete(key);
  }
}

export function getSyncCachedCoverUrl(bookId, coverKey) {
  return coverUrlCache.get(`${bookId}:${coverKey || 'none'}`) || '';
}

// --- Cache Invalidation ---

export function invalidateShelfCache() {
  overviewSnapshot = null;
}

export async function invalidateBookCache(bookId) {
  const id = String(bookId);
  bookMetaCache.delete(id);
  for (const key of chapterTextCache.keys()) {
    if (key.startsWith(`${id}:`)) chapterTextCache.delete(key);
  }
  for (const key of fileBufferCache.keys()) {
    if (key.startsWith(`${id}:`)) fileBufferCache.delete(key);
  }
  for (const key of coverUrlCache.keys()) {
    if (key.startsWith(`${id}:`)) {
      const url = coverUrlCache.get(key);
      if (url) try { URL.revokeObjectURL(url); } catch {}
      coverUrlCache.delete(key);
    }
  }
  await Promise.all([
    idbDeletePrefix('files', `${id}:`),
    idbDeletePrefix('chapters', `${id}:`),
    idbDeletePrefix('covers', `${id}:`),
    idbDeletePrefix('epubLocations', `${id}:`),
  ]);
}
