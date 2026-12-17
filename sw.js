/* Minelike offline cache. The game is fetched fresh when you're online and played from this cache when you're not. */
const CACHE = 'minelike-v9';
const ART = [
  'bag', 'bomb', 'book', 'cart', 'coin', 'compass', 'dizzy', 'dusk', 'field', 'flag', 'gear', 'gold',
  'j-bearer', 'j-gambler', 'land-glass', 'land-gold', 'land-lucky', 'land-plain', 'land-twin',
  'logo', 'lost', 'map', 'mole', 'moon', 'pack-crew', 'pack-dynamite', 'pack-mine', 'pack-survey', 'pack-tool', 'paws', 'phone', 'plunger',
  'shake', 'shop', 'shovel', 'speaker', 'speed', 'stars', 'topo', 'trophy', 'valley', 'voucher', 'wink', 'workshop',
];
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'fonts/Rubik-latin.woff2',
  'css/scenes.css', 'css/field.css', 'css/shop.css', 'css/payday.css', 'css/plain.css', 'css/plain-more.css', 'fonts/LilitaOne-Regular.ttf', ...ART.map(id => `art/${id}.webp`),
  'js/util.js', 'js/data.js', 'js/solver.js', 'js/engine.js', 'js/icons.js', 'js/audio.js', 'js/fx.js',
  'js/ui.js', 'js/ui-flow.js', 'js/payday.js', 'js/scenes.js', 'js/plain.js', 'js/shop.js', 'js/main.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // One missing file shouldn't stop the rest from being saved for offline play.
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('minelike-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const fresh = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    if (res.ok && !res.redirected) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  });
  e.waitUntil(fresh.then(() => {}, () => {}));
  // Pictures, fonts and icons come straight from the cache (refreshed in the background for next
  // time), so on a slow phone connection nothing on screen waits for the network to appear.
  const still = /\/(art|fonts|icons)\//.test(url.pathname);
  e.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (!cached) return fresh.catch(() => caches.match('index.html'));
    if (still) return cached;
    // Online: use the fresh copy. Offline or a slow connection: play from the cache straight away.
    const slow = new Promise((r) => setTimeout(() => r(cached), 2500));
    return Promise.race([fresh.then((res) => (res.ok ? res : cached), () => cached), slow]);
  })());
});
