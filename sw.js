// Change VERSION whenever any file changes, so phones pick up the update
const VERSION = 'rdc-mix-v5';
const FILES = ['./','logo.png','index.html','styles.css','rdc-mix-design.js','pwa.js','manifest.webmanifest','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','vendor/xlsx.full.min.js','vendor/html2canvas.min.js','vendor/jspdf.umd.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(async c => { await c.addAll(FILES.map(f => new Request(f, {cache: 'reload'}))); await self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('rdc-mix-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Network first, so a new version shows as soon as the phone is online; saved copy when offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, {cache: 'no-cache'})
    .then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(VERSION).then(c => c.put(e.request, copy))); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || Response.error())));
});
