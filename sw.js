// Netz zuerst, damit neue Stände sofort ankommen; ohne Netz aus dem Speicher.
const C = 'humanmed-47', DATEIEN = ['./', '/baukasten/aussehen.js', '/baukasten/menue.js', '/baukasten/drehen.js', '/baukasten/stand.js', 'manifest.webmanifest', 'icon-192.png', 'modelle/gelenke.json', 'modelle/skelett.bin'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(DATEIEN.map(d => new Request(d, { cache:'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  // nur eigene alte Speicher löschen, andere Apps teilen sich die Adresse
  for (const k of await caches.keys()) if (k.startsWith('humanmed-') && k !== C) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('humanmed.html')) return;
  e.respondWith(fetch(e.request).then(a => { if (a.ok) { const k = a.clone(); caches.open(C).then(c => c.put(u.pathname, k)); } return a; })
    .catch(async () => { const c = await caches.open(C); return (await c.match(u.pathname)) || (await c.match('./')); }));
});
