/* PresuVoz Pro — Service Worker Offline-First (Network-First limpio) */

const CACHE_NAME = 'presuvoz-pro-v4';

const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './vendor/three.min.js',
  './vendor/OrbitControls.js',
  './vendor/jspdf.umd.min.js',
  './js/bom_engine.js',
  './js/voice_parser.js',
  './js/auth_manager.js',
  './js/cloud_adapter.js',
  './js/studio3d.js',
  './js/pdf_export.js',
  './js/app.js',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // No cachear consultas vivas a Supabase REST / Auth API
  if (url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/')) {
    return;
  }

  // Network-first para navegación HTML y recursos locales / CDN estáticos
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
          const clone = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, clone).catch(() => {});
          });
        }
        return networkRes;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});
