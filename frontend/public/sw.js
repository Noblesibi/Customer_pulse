/* CustomerPulse Web Push Service Worker */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : 'You have a new update in CustomerPulse.' };
  }

  const title = data.title || 'CustomerPulse Notification';
  const options = {
    body: data.body || 'You have a new update in CustomerPulse.',
    icon: data.icon || '/CustomerPulse/nest_icon.png',
    badge: data.badge || '/CustomerPulse/nest_icon.png',
    tag: data.tag || `cp-push-${Date.now()}`,
    renotify: true,
    data: {
      url: data.url || '/CustomerPulse/dashboard',
      notif: data.notif || {},
    },
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // If user is actively focused inside CustomerPulse, skip OS popup (in-app toast handles it)
      const isActivelyViewing = windowClients.some(
        (c) => c.focused && c.url && c.url.includes('/CustomerPulse')
      );
      if (isActivelyViewing) return;
      return self.registration.showNotification(title, options);
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification.data || {};
  const targetUrl = payload.url || '/CustomerPulse/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      // 1. If CustomerPulse is already open in a tab, focus it and let the app route based on login state
      for (const client of windowClients) {
        if (client.url && client.url.includes('/CustomerPulse') && 'focus' in client) {
          return client.focus().then((focusedClient) => {
            if (focusedClient) {
              focusedClient.postMessage({
                type: 'CP_PUSH_NAVIGATE',
                url: targetUrl,
                notif: payload.notif || {},
              });
            }
          });
        }
      }

      // 2. If all tabs were closed, open CustomerPulse directly to the target URL
      //    (ProtectedRoute automatically redirects unauthenticated users to the index page '/')
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
