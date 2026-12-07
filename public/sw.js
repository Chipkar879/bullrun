self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) {}
  event.waitUntil(
    self.registration.showNotification(d.title || 'Bull Run', {
      body: d.body || 'Your daily quiz is ready.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: d.url || '/quiz' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/quiz';
  event.waitUntil(clients.openWindow(url));
});