// Change VERSION whenever any file changes, so phones pick up the update
const VERSION = 'rdc-mix-v1';
const FILES = ['./','index.html','styles.css','rdc-mix-design.js','pwa.js','manifest.webmanifest','icons/icon-180.png','icons/icon-192.png','icons/icon-512.png','vendor/xlsx.full.min.js','vendor/html2canvas.min.js','vendor/jspdf.umd.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(async c => { await c.addAll(FILES); await c.add('logo.png').catch(() => {}); await self.skipWaiting(); })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('rdc-mix-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(r => r || fetch(e.request))); });
