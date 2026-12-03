/* Ça Pousse ! — service worker: lets the app open and work without network.
 * - app files & habitat data: served from cache, refreshed in the background
 * - weather (Open-Meteo): network first, cached copy when offline
 * - map tiles (IGN): cache first, kept for the areas already viewed */
const APP = 'cp-app-v2';
const DATA = 'cp-data-v1';
const TILES = 'cp-tiles-v1';
const ZONE = 'cp-zone-v1'; // « Télécharger cette zone », never trimmed
const MAX_TILES = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(['./', './index.html', './manifest.json', './maplibre-gl-worker.mjs'])).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cp-app-') && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function staleWhileRevalidate(req, cacheName) {
  const c = await caches.open(cacheName);
  const hit = await c.match(req, { ignoreSearch: false });
  const net = fetch(req)
    .then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || net;
}

async function networkFirst(req, cacheName) {
  const c = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) c.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(req);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req, cacheName) {
  const saved = await (await caches.open(ZONE)).match(req.url);
  if (saved) return saved;
  const c = await caches.open(cacheName);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    c.put(req, res.clone());
    trim(cacheName, MAX_TILES);
  }
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('open-meteo.com')) return e.respondWith(networkFirst(req, DATA));
  if (url.hostname === 'data.geopf.fr') return e.respondWith(cacheFirst(req, TILES));
  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') return e.respondWith(networkFirst(req, APP).catch(() => caches.match('./index.html')));
    if (url.pathname.includes('/data/'))
      return e.respondWith(staleWhileRevalidate(req, DATA).then((r) => r || caches.open(ZONE).then((z) => z.match(req.url))));
    return e.respondWith(staleWhileRevalidate(req, APP));
  }
});
