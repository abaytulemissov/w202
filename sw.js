// Офлайн-кэш: оболочка сайта и библиотека 3D. Данные всегда сначала из сети.
const CACHE = 'w202-v10';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'data.js', 'nodes.js', 'car3d.js', 'maintenance.js', 'plans.js', 'config.js', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.includes('script.google')) return;
  // свои файлы всегда сверяем с сайтом (иначе браузер до 10 минут показывает старую версию)
  const req = u.origin === location.origin ? new Request(e.request, { cache: 'no-cache' }) : e.request;
  e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; })
    .catch(() => caches.match(e.request)));
});
