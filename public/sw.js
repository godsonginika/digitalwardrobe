/* The app and its data come from the network first, so updates show at once, and from
   the saved copy when there is no connection. Photos never change, so saved copies win. */
const APP = 'app-v1', PHOTOS = 'photos-v1';
const FILES = ['/', 'css/app.css', 'css/phone.css', 'manifest.webmanifest', 'icons/icon-192.png', ...['drawings', 'storage', 'state', 'pairing', 'image', 'backup', 'showcase', 'views', 'app', 'install'].map(n => `js/${n}.js`)];
addEventListener('install', e => { e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => skipWaiting())); });
addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== PHOTOS).map(k => caches.delete(k)))).then(() => clients.claim())); });
const savedFirst = async (req, name) => {
  const c = await caches.open(name), hit = await c.match(req); if (hit) return hit;
  const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
};
const networkFirst = async req => {
  const c = await caches.open(APP);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone()); else if (r.status === 401) { c.delete('/api/state'); caches.delete(PHOTOS); }
    return r;
  } catch (e) {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }) || (req.mode === 'navigate' && await c.match('/')); if (!hit) throw e;
    const h = new Headers(hit.headers); h.set('x-offline', '1'); return new Response(hit.body, { status: 200, headers: h });
  }
};
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.pathname === '/api/image' && u.origin === location.origin) e.respondWith(savedFirst(e.request, PHOTOS));
  else if (/^fonts\.g(oogleapis|static)\.com$/.test(u.hostname)) e.respondWith(savedFirst(e.request, PHOTOS));
  else if (u.origin === location.origin) e.respondWith(networkFirst(e.request));
});
