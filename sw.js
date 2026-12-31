/* Crohnicals – Offline-Cache. Muss im selben Verzeichnis wie index.html liegen. */
const CACHE_NAME = 'crohnicals-offline-v1';
const APP_SHELL = ['./', './index.html'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache what is available; a failed optional shell URL must not block install.
    for (const url of APP_SHELL) {
      try {
        const response = await fetch(url, {cache: 'reload'});
        if (response.ok) await cache.put(url, response.clone());
      } catch (_) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('crohnicals-offline-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  // Cache-first for app files and external helper libraries once they have loaded online.
  // This includes PDF.js, its worker and SheetJS/XLSX.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, {ignoreVary: true});
    if (cached) {
      if (sameOrigin) {
        // Refresh app assets in the background when online; keep cached copy for offline use.
        fetch(request).then(response => { if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone()); }).catch(() => {});
      }
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque') && (sameOrigin || /cdnjs\.cloudflare\.com|cdn\.sheetjs\.com/.test(url.hostname))) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await cache.match('./index.html') || await cache.match('./');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
