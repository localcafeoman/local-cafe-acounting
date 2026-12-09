/* Pages and app code always come fresh from the server (the cached copy is only used offline),
   so a phone never mixes an old file with a new one. fb.js (the Firebase library) never changes
   between releases, so it is served from the phone's cache straight away.
   Change C (local-v5 → v6…) if fb.js is ever replaced. */
const C = 'local-v5';
const FILES = ['./', './index.html', './app.js', './i18n-dict.js', './icons.js', './fb.js', './firebase-config.js', './manifest.webmanifest', './manifest-menu.webmanifest', './logo-white.png', './logo-green.png', './logo-cream.png', './gift-bg.jpg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/fb.js')) { e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); return res; }))); return; }
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(res => { if (res.ok) { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return res; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./index.html'))));
});
