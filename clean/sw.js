/* Keeps the app on the device, so it opens with no internet. When there is internet, a newer version is fetched for the next opening. */
const C = 'prius-clean', FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-32.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function refresh(key, req) {
  const r = await fetch(req, { cache: 'no-cache' });
  if (!r.ok || r.redirected) return r;
  const c = await caches.open(C), old = await c.match(key), copy = r.clone();
  if (key === './' && old) {
    const [a, b] = await Promise.all([old.text(), r.clone().text()]);
    if (a !== b) { await c.put(key, copy); (await self.clients.matchAll()).forEach(w => w.postMessage({ type: 'updated' })); }
  } else await c.put(key, copy);
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const page = e.request.mode === 'navigate', key = page ? './' : e.request;
  e.respondWith((async () => {
    const hit = await (await caches.open(C)).match(key), net = refresh(key, page ? './' : e.request);
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});
