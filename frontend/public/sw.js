const shell = 'dentcare-shell-v2';
const publicFiles = ['/offline.html','/manifest.webmanifest','/icon-192.png','/icon-512.png','/dentcare-clinic.webp'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(shell).then((cache) => cache.addAll(publicFiles)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('dentcare-shell-') && key !== shell).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('Authorization')) return;
  if (request.mode === 'navigate' && !url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  if (publicFiles.includes(url.pathname) || url.pathname.startsWith('/assets/') && ['script','style','font'].includes(request.destination)) {
    event.respondWith(caches.match(request).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(shell);
        await cache.put(request,response.clone());
      }
      return response;
    }));
  }
});
