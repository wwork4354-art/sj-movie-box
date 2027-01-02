const SHELL_CACHE = 'sj-movie-box-shell-v4';
const RUNTIME_CACHE = 'sj-movie-box-runtime-v4';
const IMAGE_CACHE = 'sj-movie-box-images-v4';

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json?v=3',
  '/icon.svg?v=3',
  '/pwa-192x192.png?v=3',
  '/pwa-512x512.png?v=3',
  '/pwa-maskable-512x512.png?v=3',
  '/apple-touch-icon.png?v=3',
  '/assets/aistudio/image_65073403_7bad0fb2.jpg',
];

const IMAGE_HOSTS = [
  'image.tmdb.org',
  'i.ytimg.com',
  'archive.org',
  's1.dmcdn.net',
  's2.dmcdn.net',
  'i.vimeocdn.com',
  'usercontent.jamendo.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const allowed = new Set([SHELL_CACHE, RUNTIME_CACHE, IMAGE_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (allowed.has(key) ? undefined : caches.delete(key)))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isImageHost(hostname) {
  return IMAGE_HOSTS.some(
    (host) => hostname === host || hostname.endsWith('.' + host)
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never intercept video/audio range streaming requests
  if (req.headers.has('range')) return;

  // Never intercept Vite dev server / unbundled source / dependency optimization modules
  // (caching mismatched .vite/deps hashes causes duplicate React instances & Invalid Hook Call errors)
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/node_modules/') ||
      url.pathname.startsWith('/@vite/') ||
      url.pathname.startsWith('/@fs/') ||
      url.pathname.startsWith('/@id/') ||
      url.pathname.startsWith('/@react-refresh') ||
      url.pathname.startsWith('/src/') ||
      /\.(tsx?|jsx?)(\?|$)/.test(url.pathname) && !url.pathname.startsWith('/assets/'))
  ) {
    return;
  }

  // Navigation requests: network-first with cached app-shell fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((m) => m || caches.match('/')))
    );
    return;
  }

  // Google Fonts: cache-first for fast typography
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  // Remote poster/thumbnail images: cache-first with background refresh
  if (req.destination === 'image' && isImageHost(url.hostname)) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const network = fetch(req)
            .then((res) => {
              if (res.ok || res.type === 'opaque') {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached || Response.error());
          return cached || network;
        })
      )
    );
    return;
  }

  // Same-origin static assets (JS/CSS/local artwork): stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const network = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached || Response.error());
          return cached || network;
        })
      )
    );
  }
});
