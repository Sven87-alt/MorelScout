const cacheName = 'morelscout-shell-051-v9';
const shell = ['./', './index.html', './style.css', './app.js', './species.js', './image-catalog.js', './package-images.js', './knowledge.js', './location-state.js', './radar.js', './habitat.js', './observations.js', './environment-view.js',
  './i18n.js', './locales/de.js', './locales/en.js', './journal.js', './config.js', './community.js', './experiences.js', './manifest.json', './icon.svg', './icon.png', './icon512.png',
  ...[1746,1747,1753,1754,1771,1773,1775,1777,1778,1780,1781,1822,1823,1824,1926,2015,2148,2219,2321,2328,2343]
    .map(id => './photos/' + id + '.jpg')];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== cacheName && (key.startsWith('morelscout-shell-') || key === 'mr04' || key === 'mr03'))
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const importedImage = request.destination === 'image'
    && new URL(request.url).pathname.startsWith(new URL('./bilder/',self.registration.scope).pathname);
  event.respondWith(fetch(request).then(async response => {
    if (importedImage && response.ok) {
      const cache = await caches.open(cacheName);
      try { await cache.put(request,response.clone()); }
      catch (error) { console.warn('Image cache write failed',error); }
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(request) || (request.mode === 'navigate' && await cache.match('./')) || Response.error();
  }));
});
