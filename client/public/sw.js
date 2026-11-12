/**
 * sw.js - Service Worker for Room Zero / Body Forge Exercise Media
 * Caches pre-baked realistic 3D exercise video loops, posters, and manifests
 * with a 20 MB LRU eviction cap for offline workout capability.
 */

const CACHE_NAME = 'exercise-media-cache-v1';
const MAX_CACHE_BYTES = 20 * 1024 * 1024; // 20 MB Cap

// Install event
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Helper to track LRU metadata in Cache Storage headers / timestamps
const accessTimestamps = new Map();

async function enforceLRUCap(cache) {
  try {
    const requests = await cache.keys();
    if (requests.length <= 50) return; // Below safety threshold

    // Estimate size and evict oldest if necessary
    let estimatedSize = 0;
    const entries = [];

    for (const req of requests) {
      const res = await cache.match(req);
      if (res) {
        const cl = res.headers.get('content-length');
        const size = cl ? parseInt(cl, 10) : 100 * 1024; // Default 100KB estimate
        const lastAccess = accessTimestamps.get(req.url) || 0;
        entries.push({ request: req, size, lastAccess });
        estimatedSize += size;
      }
    }

    if (estimatedSize > MAX_CACHE_BYTES) {
      // Sort oldest accessed first
      entries.sort((a, b) => a.lastAccess - b.lastAccess);

      while (estimatedSize > MAX_CACHE_BYTES * 0.85 && entries.length > 0) {
        const oldest = entries.shift();
        await cache.delete(oldest.request);
        accessTimestamps.delete(oldest.request.url);
        estimatedSize -= oldest.size;
      }
    }
  } catch (err) {
    console.warn('[SW] LRU eviction error:', err);
  }
}

// Intercept fetch requests for /media/exercises/
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Only handle GET requests for /media/exercises/
  if (event.request.method !== 'GET' || !url.pathname.includes('/media/exercises/')) {
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      // 1. Cache hit
      const cachedResponse = await cache.match(event.request);
      if (cachedResponse) {
        accessTimestamps.set(event.request.url, Date.now());
        return cachedResponse;
      }

      // 2. Network fetch
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.status === 200) {
          accessTimestamps.set(event.request.url, Date.now());
          // Clone and store in cache
          cache.put(event.request, networkResponse.clone()).then(() => {
            enforceLRUCap(cache);
          });
        }
        return networkResponse;
      } catch (err) {
        // Offline and not cached
        if (cachedResponse) return cachedResponse;
        throw err;
      }
    })
  );
});
