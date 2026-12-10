/* Pages and app code always come fresh from the server (the cached copy is only used offline),
   so a phone never mixes an old file with a new one. fb.js (the Firebase library) never changes
   between releases, so it is served from the phone's cache straight away.
   Change C (local-v5 → v6…) if fb.js is ever replaced. */
const C = 'local-v6';
const FILES = ['./', './index.html', './app.js', './i18n-dict.js', './icons.js', './fb.js', './firebase-config.js', './manifest.webmanifest', './manifest-menu.webmanifest', './manifest-track.webmanifest', './logo-white.png', './logo-green.png', './logo-cream.png', './gift-bg.jpg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/fb.js')) { e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); return res; }))); return; }
  e.respondWith(fetch(e.request, {cache: 'no-cache'}).then(res => { if (res.ok) { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return res; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./index.html'))));
});

/* Order updates for the customer (sent by the café's server when staff change the order's status). */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (er) { d = {body: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(d.title || 'Local Cafe', {body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || 'order', renotify: true, dir: 'rtl', lang: 'ar', vibrate: [200, 100, 200], data: {url: d.url || './#menu'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL(e.notification.data && e.notification.data.url || './#menu', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => {
    const same = cs.find(c => c.url.split('#')[1] === url.split('#')[1]) || cs[0];
    if (same) return same.navigate ? same.navigate(url).then(c => (c || same).focus()).catch(() => same.focus()) : same.focus();
    return self.clients.openWindow(url);
  }));
});
