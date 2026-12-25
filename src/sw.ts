/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

// Cache Google Fonts assets
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'ramadan1448-google-fonts',
  })
);

// Cache generated/uploaded audio clips & custom icons for smooth offline use
registerRoute(
  ({ url }) =>
    url.pathname.startsWith('/api/audio/file/') ||
    url.pathname.startsWith('/api/tts/cache/') ||
    url.pathname.startsWith('/api/pwa/icon/'),
  new CacheFirst({
    cacheName: 'ramadan1448-media-cache',
  })
);

// Network-first for live state and manifest so offline mode shows last downloaded timetable
registerRoute(
  ({ url }) =>
    url.pathname === '/api/state' || url.pathname === '/manifest.webmanifest',
  new NetworkFirst({
    cacheName: 'ramadan1448-state-cache',
  })
);

interface PushPayload {
  title?: string;
  body?: string;
  tag?: string;
  url?: string;
  alertType?: string;
  lang?: string;
  audioUrl?: string | null;
  playAdhan?: boolean;
  adhanUrl?: string | null;
}

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushPayload = {};
  if (event.data) {
    try {
      payload = event.data.json() as PushPayload;
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'Ramadan 1448 - Jamia Islamia';
  const options: NotificationOptions = {
    body: payload.body || 'Scheduled Ramadan reminder or madrasa notice.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.tag || 'ramadan-1448-alert',
    renotify: true,
    requireInteraction: Boolean(payload.playAdhan || payload.alertType === 'notice'),
    data: {
      url: payload.url || '/',
      payload,
    },
  } as NotificationOptions;

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clientList) {
        client.postMessage({
          type: 'NOOR_PUSH_ALERT',
          payload,
        });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url || '/';

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'NOOR_NOTIFICATION_CLICK',
            payload: (event.notification.data as { payload?: PushPayload } | undefined)?.payload,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});
