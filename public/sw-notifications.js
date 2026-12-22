// Loaded into the generated service worker (see vite.config.js).
// A click on a system notification brings Tagesklar to the front.
// Version: 3 (Strich-Icon)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((client) => 'focus' in client);
      if (existing) return existing.focus();
      // Works locally at / and hosted under /daily/.
      return self.clients.openWindow(self.registration.scope);
    })(),
  );
});
