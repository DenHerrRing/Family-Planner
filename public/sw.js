const CACHE_NAME = 'family-planner-shell-v10';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/notification-badge.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            const key = request.mode === 'navigate' ? '/index.html' : request;
            caches.open(CACHE_NAME).then((cache) => cache.put(key, clone));
          }
          return response;
        })
        .catch(() => caches.match(request.mode === 'navigate' ? '/index.html' : request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

/**
 * Web Push handler for Firebase Cloud Messaging (FCM):
 * - If a visible/focused app window is open -> post message to show an In-App Toast
 * - Otherwise (PWA closed / Android screen off) -> show native OS notification
 */
self.addEventListener('push', (event) => {
  let raw = {};
  if (event.data) {
    try {
      raw = event.data.json();
    } catch {
      raw = { data: { title: 'Family Planner', body: event.data.text() } };
    }
  }

  const data = raw.data || raw.notification || raw || {};
  const title = data.title || 'Family Planner';
  const body = data.body || '';
  const url = typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/';
  const tag = data.tag || 'family-planner';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        const visibleClients = windowClients.filter(
          (c) => c.visibilityState === 'visible' || c.focused
        );

        if (visibleClients.length > 0) {
          visibleClients.forEach((client) => {
            client.postMessage({
              type: 'FAMILY_PLANNER_PUSH',
              payload: { title, body, url, tag },
            });
          });
          return;
        }

        return self.registration.showNotification(title, {
          body,
          icon: '/icon-192.png',
          badge: '/notification-badge.png',
          tag,
          renotify: true,
          data: { url },
        });
      })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin)) {
            client.postMessage({ type: 'FAMILY_PLANNER_NAVIGATE', url: targetPath });
            if ('focus' in client) return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
