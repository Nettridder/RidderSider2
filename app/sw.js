/* Service worker: only for push notifications (no offline cache, no fetch handling).
   It must sit in app/ so its scope covers the whole app. Registered from js/global.js and the settings page.

   The server (api/_lib/webpush.php) sends {title, body, url}. url is relative to app/ (e.g. noter/sanger.html)
   or a full https address. */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch (error) { message = { body: event.data && event.data.text() }; }
  event.waitUntil(Promise.all([
    self.registration.showNotification(message.title || 'Arme Riddere', {
      body: message.body || '',
      icon: 'img/icon-192.png',
      badge: 'img/icon-192.png',
      data: { url: message.url || 'index.html' },
    }),
    // Tells an open settings page that the push arrived, so it can check that notifications really work (see verifyPush in js/members.js).
    // BroadcastChannel reaches every open page, also ones this worker does not control yet.
    new Promise(resolve => { const channel = new BroadcastChannel('push'); channel.postMessage({ type: 'push-received' }); channel.close(); resolve(); }),
  ]));
});

/* Tap on the notification: focus the app if it is open, otherwise open it at the link. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || 'index.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    for (const client of windows) {
      if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
        return client.focus().then(focused => 'navigate' in focused ? focused.navigate(target) : focused);
      }
    }
    return self.clients.openWindow(target);
  }));
});
