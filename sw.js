// ABCO Team app: keeps the site's own files on the phone so it opens fast, and always tries the
// network first so updates show up straight away. Data calls (Google Apps Script) are never cached.
const CACHE = 'abco-v10';
const SHELL = ['lite.html', 'index.html', 'login.html', 'chat.html', 'estimation.html', 'pm.html', 'calendar.html', 'tracking.html', 'files.html',
  'users.html', 'app.js', 'styles.css', 'config.js', 'logo.webp', 'logo-light.webp', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// A tap on a notification opens (or brings forward) the site at the right page.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || 'index.html', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.indexOf(self.registration.scope) === 0);
    if (open) { open.navigate(url).catch(() => {}); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
