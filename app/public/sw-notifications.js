// Loaded into the generated service worker (see app/vite.config.js).
// A click on a system notification brings Dayclear to the front.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((client) => 'focus' in client);
      if (existing) return existing.focus();
      return self.clients.openWindow(self.registration.scope);
    })(),
  );
});
