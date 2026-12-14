const scope = new URL(self.registration.scope);
const cachePrefix = `hofapotheke-arbeitszeit|${scope.pathname}|`;
const cacheName = `${cachePrefix}v3`;
const shell = new URL('aktuell.html', scope);
const entryPaths = new Set([scope.pathname, new URL('index.html', scope).pathname, shell.pathname]);
const assets = [
  'aktuell.html', 'styles.css?v=2', 'app.mjs?v=3', 'model.mjs', 'storage.mjs', 'manifest.webmanifest?v=2',
  'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2', 'icons/icon-maskable.png?v=2', 'icons/apple-touch-icon.png?v=2'
].map(path => new URL(path, scope).href);
const assetUrls = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin) return;
  if (event.request.mode === 'navigate' && entryPaths.has(url.pathname)) {
    event.respondWith(loadPage());
  } else if (assetUrls.has(url.href)) {
    event.respondWith(fromShell(url.href, event.request));
  }
});

async function loadPage() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(shell.href, { cache: 'no-cache', signal: controller.signal });
    if (response.ok) return response;
  } catch {
    // The complete installed release is available in the offline cache.
  } finally {
    clearTimeout(timeout);
  }
  const cache = await caches.open(cacheName);
  return (await cache.match(shell.href)) ?? Response.error();
}

async function fromShell(url, request) {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) ?? fetch(request);
}
