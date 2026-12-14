/* Gaia Leaf service worker. Caches ONLY the app shell and static assets.
   API responses and uploaded images (/api/...) are never cached and never touched. */
const CACHE = 'gaia-leaf-shell-mxngqcbq';
const ASSETS = ["/","/assets/index-BlQ2bO7q.js","/assets/index-Bxs4-0kE.css","/fonts/OFL.txt","/fonts/fraunces-normal-latin-ext.woff2","/fonts/fraunces-normal-latin.woff2","/fonts/inter-normal-latin-ext.woff2","/fonts/inter-normal-latin.woff2","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-512.png","/index.html","/leaf.svg","/manifest.webmanifest"];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const {request} = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return; // straight to the network

  if (request.mode === 'navigate') {
    // Network first so updates show up; fall back to the cached shell when offline.
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok && url.pathname === '/') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy));
        }
        return response;
      }).catch(() => caches.match('/')),
    );
    return;
  }

  if (ASSETS.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
  }
});
