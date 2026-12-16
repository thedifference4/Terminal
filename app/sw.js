// Ağababa mobile: the app shell is cached (works offline with the last data); data is network-first, cache as fallback.
const SHELL = 'agb-shell-v1', DATA = 'agb-data-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const shell = u.origin === location.origin && FILES.some((f) => u.pathname.endsWith(f.replace('./', '/app/')) || (f === './' && u.pathname.endsWith('/app/')));
  if (shell) { e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(SHELL).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request))); return; }
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(DATA).then((x) => x.put(e.request.url.split('?')[0], c)); } return r; }).catch(() => caches.match(e.request.url.split('?')[0])));
});
