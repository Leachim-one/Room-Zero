/**
 * sw.js - Installable Static-Shell Service Worker for White Room
 * Caches static UI shell/icons only and NEVER caches /api/*, /uploads/*, or authenticated responses.
 */
const SW_VERSION = 'white-room-shell-v3';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-mark.svg',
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
          keys.map((key) => (key !== SW_VERSION ? caches.delete(key) : Promise.resolve()))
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

  // Never intercept or cache API calls, uploads, or HMR dev streams
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/uploads') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/')
  ) {
    return;
  }

  // Navigation requests: network-first, fallback to cached shell '/'
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/'))
    );
    return;
  }

  // Static shell icons/manifest/assets: network-first with static cache fallback
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(SW_VERSION).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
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

// Phase 3: Background alarm & notification handler for CS Track session timer
self.addEventListener('message', (event) => {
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
