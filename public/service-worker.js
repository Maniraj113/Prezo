// public/service-worker.js
// MEU AMOR PWA Service Worker — v4
//
// Rules (see DEVELOPER_SOP.md §3):
//   1. NEVER cache navigation (HTML) responses. Page loads always go to the
//      network; only when the network is unreachable is the pre-cached
//      /offline.html shown. Redirects pass through untouched.
//   2. Auth routes, Supabase and non-GET requests are never intercepted.
//   3. Hashed build assets, icons and fonts are cache-first.
//   4. Everything else (RSC payloads, API calls) is NOT intercepted, so
//      Next.js receives genuine network errors instead of fake JSON 503s.
//
// The cache name is versioned by the ?v= query string the page registers
// with (NEXT_PUBLIC_APP_BUILD_ID), so each deploy clears old caches.

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const CACHE_NAME = `meu-amor-${VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRE_CACHE = [
  OFFLINE_URL,
  '/manifest.json',
  '/icon.png',
  '/icon-maskable-192.png',
];

const PASSTHROUGH_PATTERNS = [
  /^\/login/,
  /^\/signup/,
  /^\/auth\//,
  /^\/api\//,
  /\/_next\/webpack-hmr/,
];

function isPassthrough(url) {
  if (url.hostname.endsWith('supabase.co')) return true;
  if (url.searchParams.has('redirectedFrom')) return true;
  return PASSTHROUGH_PATTERNS.some((pattern) => pattern.test(url.pathname));
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icon') ||
    url.pathname === '/manifest.json' ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRE_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('meu-amor-') && name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      ),
    ])
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (isPassthrough(url)) return;

  // 1. Navigations: network only, offline page on network failure (never cached)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((offline) => offline || Response.error())
      )
    );
    return;
  }

  // 2. Static assets: cache-first (never for a dev build: dev chunk URLs are
  //    not content-hashed, so caching them serves old JavaScript after changes)
  if (VERSION !== 'dev' && isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type !== 'opaque') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }

  // 3. Everything else: not intercepted (browser default network behaviour)
});
