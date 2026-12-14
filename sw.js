const scope = new URL(self.registration.scope);
const cachePrefix = `hofapotheke-arbeitszeit|${scope.pathname}|`;
const cacheName = `${cachePrefix}v1`;
const shell = new URL('index.html', scope).href;
const assets = [
  'index.html', 'styles.css', 'app.mjs', 'model.mjs', 'storage.mjs', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png', 'icons/apple-touch-icon.png'
].map(path => new URL(path, scope).href);
const assetUrls = new Set(assets);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))
  ));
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
