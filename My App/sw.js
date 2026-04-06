// Water Reminder Service Worker v2
const CACHE_NAME = 'water-reminder-v2';
const ASSETS = ['/', '/index.html', '/style.css', '/app.js', '/icon-192.png', '/icon-512.png', '/offline.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(cached => {
      // 1. Return cached if explicitly cached
      if (cached) return cached;
      
      // 2. Fetch from network
      return fetch(e.request).catch(error => {
        // 3. Fallback to offline page for navigation requests
        if (e.request.mode === 'navigate' || (e.request.method === 'GET' && e.request.headers.get('accept').includes('text/html'))) {
          return caches.match('/offline.html');
        }
        throw error;
      });
    })
  );
});

// Handle notification action clicks
self.addEventListener('notificationclick', e => {
  e.notification.close();

  if (e.action === 'drink') {
    // Tell main thread to log a drink
    e.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
        if (clientList.length > 0) {
          clientList[0].postMessage({ type: 'DRINK_ACTION' });
          return clientList[0].focus();
        }
        return clients.openWindow('/');
      })
    );
    return;
  }

  if (e.action === 'snooze') {
    // Show another notification in 10 minutes
    e.waitUntil(
      new Promise(resolve => {
        setTimeout(() => {
          self.registration.showNotification('💧 Water Reminder (Snoozed)', {
            body: "Your 10-minute snooze is up! Time to drink water 💧",
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            vibrate: [200, 100, 200],
            tag: 'water-reminder-snooze',
            requireInteraction: false,
            actions: [
              { action: 'drink', title: '✅ I drank!' },
              { action: 'snooze', title: '⏰ 10 min' }
            ]
          });
          resolve();
        }, 10 * 60 * 1000); // 10 minutes
      })
    );
    return;
  }

  // Default: focus / open the app
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      if (clientList.length > 0) return clientList[0].focus();
      return clients.openWindow('/');
    })
  );
});

// Handle push notifications from main thread
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SHOW_NOTIFICATION') {
    self.registration.showNotification('💧 Water Reminder', {
      body: e.data.body || "Time to drink water! Stay hydrated 💧",
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      vibrate: [200, 100, 200],
      tag: 'water-reminder',
      requireInteraction: false,
      actions: [
        { action: 'drink', title: '✅ I drank!' },
        { action: 'snooze', title: '⏰ 10 min' }
      ]
    });
  }
});
