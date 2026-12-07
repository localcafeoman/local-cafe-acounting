/* Fast start: big library files come from the phone's cache straight away;
   the page and app code are fetched fresh, falling back to the cache if the network is slow. */
/* Change C (local-v4 → v5…) whenever fb.js or icons.js change, so phones pick up the new copy. */
const C = 'local-v4';
const LIBS = ['./fb.js', './icons.js', './qrcode.js', './logo-white.png', './logo-green.png', './icon-192.png', './icon-512.png'];
const FILES = ['./', './index.html', './app.js', './i18n-dict.js', './firebase-config.js', './manifest.webmanifest', './manifest-menu.webmanifest', ...LIBS];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))); self.clients.claim(); });
const isLib = u => LIBS.some(f => u.pathname.endsWith(f.slice(1)));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (isLib(u)) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); return res; }))); return; }
  e.respondWith(new Promise(resolve => {
    let done = false; const fin = r => { if (!done && r) { done = true; resolve(r); } };
    const net = fetch(e.request).then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); fin(res); return res; });
    setTimeout(() => caches.match(e.request).then(fin), 2500);
    net.catch(() => caches.match(e.request).then(r => r ? fin(r) : net.then(fin, () => fin(Response.error()))));
  }));
});
