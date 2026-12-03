/**
 * sw.js - Installable Static-Shell & Safe SWR Service Worker for Room Zero (Phase 5 v5)
 * - Cache-first for fonts, icons, and hashed Vite /assets/* for instant repeat loads.
 * - Stale-while-revalidate for safe, non-sensitive GET APIs (/progress, /curriculum, /languages, /bodyweight).
 * - STRICTLY NEVER caches /api/v1/auth, /api/v1/treasury, /api/v1/motivation/vault,
 *   /api/v1/reading/books, /api/v1/igbo-studio/voice/audio, or /uploads/*.
 */
const SW_VERSION = 'room-zero-v5';
const API_CACHE = 'room-zero-api-v5';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-mark.svg',
];

const NEVER_CACHE_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/treasury',
  '/api/v1/motivation/vault',
  '/api/v1/reading/books',
  '/api/v1/igbo-studio/voice/audio',
  '/api/v1/account',
  '/uploads',
  '/@',
  '/src/',
];

const SAFE_API_SWR_PREFIXES = [
  '/api/v1/progress/',
  '/api/v1/curriculum/',
  '/api/v1/bodyweight/',
  '/api/v1/languages/',
  '/api/v1/modules',
  '/api/v1/state',
  '/api/v1/instructors/latest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SW_VERSION)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) =>
            key !== SW_VERSION && key !== API_CACHE ? caches.delete(key) : Promise.resolve()
          )
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Hard exclusion for all sensitive endpoints
  if (NEVER_CACHE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return;
  }

  // Safe non-sensitive GET APIs: network-first with quick offline cache fallback (SWR-ready)
  if (url.pathname.startsWith('/api/')) {
    const isSafeRead = SAFE_API_SWR_PREFIXES.some((p) => url.pathname.startsWith(p));
    if (!isSafeRead) return;

    event.respondWith(
      caches.open(API_CACHE).then((cache) =>
        fetch(request)
          .then((res) => {
            if (res && res.status === 200) {
              cache.put(request, res.clone());
            }
            return res;
          })
          .catch(() => cache.match(request))
      )
    );
    return;
  }

  // Navigation requests: network-first, fallback to cached shell '/'
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }

  // Hashed static assets, fonts & icons: cache-first for near-instant repeat loads
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    /\.(woff2?|ttf|svg|png|webp)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(SW_VERSION).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((res) => {
              if (res && res.status === 200) {
                cache.put(request, res.clone());
              }
              return res;
            })
            .catch(() => cached);
        })
      )
    );
  }
});

// Phase 5 / C7: Web Push background handler (fires even when Room Zero tabs are closed)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Room Zero — Lock In Now',
    body: 'Time is moving. Open CS Track and execute today’s next block.',
    url: '/cs',
    tag: 'r0-cs-lockin',
    unreadCount: null,
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text() || payload.body;
    }
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, {
        body: payload.body,
        tag: payload.tag || 'r0-cs-nudge',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { url: payload.url || '/cs' },
        requireInteraction: true,
      }),
      Promise.resolve().then(() => {
        if (
          typeof self.navigator !== 'undefined' &&
          typeof self.navigator.setAppBadge === 'function' &&
          Number(payload.unreadCount) > 0
        ) {
          return self.navigator.setAppBadge(Number(payload.unreadCount)).catch(() => {});
        }
        return undefined;
      }),
    ])
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_AUTH_CACHES') {
    event.waitUntil(caches.delete(API_CACHE).catch(() => {}));
    return;
  }
  if (event.data && event.data.type === 'CS_TIMER_ALARM') {
    const { title, body, tag } = event.data;
    if (self.registration && typeof self.registration.showNotification === 'function') {
      self.registration.showNotification(title || 'Room Zero Timer Complete', {
        body: body || 'Your learning block finished — time to build!',
        tag: tag || 'r0-cs-timer-alarm',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        requireInteraction: true,
      });
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/cs';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          if ('navigate' in client && client.url && !client.url.endsWith(targetUrl)) {
            client.navigate(targetUrl).catch(() => {});
          }
          client.focus();
          client.postMessage({ type: 'CS_TIMER_NOTIFICATION_CLICKED', url: targetUrl });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
