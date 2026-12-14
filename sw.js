const scope = new URL(self.registration.scope);
const cachePrefix = `hofapotheke-arbeitszeit|${scope.pathname}|`;
const cacheName = `${cachePrefix}v2`;
const shell = new URL('index.html', scope).href;
const assets = [
  'index.html', 'styles.css?v=2', 'app.mjs', 'model.mjs', 'storage.mjs', 'manifest.webmanifest?v=2',
  'icons/icon-192.png?v=2', 'icons/icon-512.png?v=2', 'icons/icon-maskable.png?v=2', 'icons/apple-touch-icon.png?v=2'
].map(path => new URL(path, scope).href);
const assetUrls = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })));
    // This release changes the visual assets without changing the app or database modules.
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
  if (event.request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(shell).pathname)) {
    event.respondWith(fromShell(shell, event.request));
  } else if (assetUrls.has(url.href)) {
    event.respondWith(fromShell(url.href, event.request));
  }
});

async function fromShell(url, request) {
  const cache = await caches.open(cacheName);
  return (await cache.match(url)) ?? fetch(request);
}
