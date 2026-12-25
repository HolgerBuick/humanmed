// Netz zuerst, damit neue Stände sofort ankommen; ohne Netz aus dem Speicher.
const C = 'humanmed-1', DATEIEN = ['./', 'manifest.webmanifest', 'icon-192.png', 'modelle/gelenke.json', 'modelle/skelett.bin'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(DATEIEN))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('humanmed.html')) return;
  e.respondWith(fetch(e.request).then(a => { if (a.ok) { const k = a.clone(); caches.open(C).then(c => c.put(u.pathname, k)); } return a; })
    .catch(async () => (await caches.match(u.pathname)) || (await caches.match('./'))));
});
