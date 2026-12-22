// ABCO Team app: keeps the site's own files on the phone so it opens fast, and always tries the
// network first so updates show up straight away. Data calls (Google Apps Script) are never cached.
const CACHE = 'abco-v42';
const SHELL = ['lite.html', 'index.html', 'login.html', 'chat.html', 'estimation.html', 'pm.html', 'calendar.html', 'tracking.html', 'files.html',
  'users.html', 'beamer.html', 'beamer.css', 'beamer-sheets.js', 'beamer-measure.js', 'beamer-data.js', 'beamer-pdf.js', 'beamer.js', 'pdf.min.mjs', 'pdf.worker.min.mjs', 'pdf.renderer.min.mjs', 'jbig2.wasm', 'jbig2_nowasm_fallback.js', 'openjpeg.wasm', 'openjpeg_nowasm_fallback.js', 'qcms_bg.wasm', 'CGATS001Compat-v2-micro.icc', 'FoxitDingbats.pfb', 'FoxitFixed.pfb', 'FoxitFixedBold.pfb', 'FoxitFixedBoldItalic.pfb', 'FoxitFixedItalic.pfb', 'FoxitSerif.pfb', 'FoxitSerifBold.pfb', 'FoxitSerifBoldItalic.pfb', 'FoxitSerifItalic.pfb', 'FoxitSymbol.pfb', 'LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-BoldItalic.ttf', 'app.js', 'assistant.js', 'styles.css', 'config.js', 'logo.webp', 'logo-light.webp', 'icon-192.png'];
// cache: 'reload' = straight from the server, never an older copy the browser kept
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // pages and files are always checked with the server (GitHub lets browsers keep old copies for 10 minutes otherwise)
  const live = e.request.mode === 'navigate' ? fetch(e.request, { cache: 'no-cache' }).catch(() => fetch(e.request)) : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' });
  e.respondWith(live.then(r => {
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
