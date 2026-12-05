const cacheName = 'morelscout-shell-0.7.0-beta.259-turkish-privacy';
const cacheName = 'morelscout-shell-0.7.0-beta.258-turkish-privacy';
const scope = self.registration.scope;
const shell = ['./assets/file_00000000dd8881f4b4c6d6308274f6b9.png','./achievements.js', './app-dialogs.js', './beta-feedback.js?v=turnstile-2', './region-tools.js?v=20261201-3','./assets/avatar-male.webp','./assets/avatar-female.webp','./assets/avatar-morel.webp', './member-account.js', './morel-pin.js', './map-info.js', './historical-finds.js', './map-clusters.js', './forum-beta.js', './', './index.html', './rechtliches.html', './style.css', './app.js', './map-assets.js', './radar-compass.js', './species.js', './image-catalog.js', './plant-images.js', './fungi-images.js', './editorial-previews.js', './package-images.js', './knowledge.js', './location-state.js', './radar.js', './habitat.js', './habitat-cache.js', './habitat-catalog.js', './observations.js', './environment-view.js', './season-view.js', './seasonal-outlook.js',
  './historical-data/gbif-0027699/forecast.js', './i18n.js', './locales/de.js', './locales/en.js', './locales/fr.js', './locales/nl.js', './locales/pl.js', './locales/cs.js', './locales/da.js', './locales/it.js', './locales/sk.js', './locales/tr.js', './rechtliches-tr.html', './datenschutz.html', './datenschutz-tr.html', './journal.js', './config.js', './community.js', './experiences.js', './manifest.json', './manifest.webmanifest', './morelscout-icon-48.png', './morelscout-icon-192.png', './morelscout-icon-512.png',
  './assets/founder-sven.webp', './assets/founder-sven-panorama.jpg', './morelscout-logo-144.webp', './morelscout-logo-288.webp',
  ...['morels','habitats','terrain','season','field'].map(name => './assets/woodland-'+name+'.webp'),
  ...['leaflet.css','leaflet.js','images/layers.png','images/layers-2x.png','images/marker-icon.png',
    'images/marker-icon-2x.png','images/marker-shadow.png'].map(file => './vendor/leaflet/'+file)];
const originals = [1746,1747,1753,1754,1771,1773,1775,1777,1778,1780,1781,1822,1823,1824,1926,2015,2148,2219,2321,2328,2343]
  .map(id => './photos/' + id + '.jpg');
const mutable = new Set(shell.map(path => new URL(path,scope).href));

self.addEventListener('install', event => {
  const fresh = shell.map(path => new Request(new URL(path,scope),{cache:'reload'}));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== cacheName && (key.startsWith('morelscout-shell-') || key === 'mr04' || key === 'mr03'))
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

// Preserve the original offline photo set after startup, without competing
// with the initial paint or the first map requests.
self.addEventListener('message', event => {
  if (event.data !== 'cache-original-photos') return;
  event.waitUntil(caches.open(cacheName).then(async cache => {
    const matching = await Promise.all(originals.map(path => cache.match(new URL(path,scope))));
    const missing = originals.filter((_,index) => !matching[index]);
    for (const path of missing) {
      try { await cache.add(new URL(path,scope)); }
      catch { /* Retry missing photos on a later online visit. */ }
    }
  }));
});

async function cachedFetch(request, {preview,photo,navigation}) {
  const cache = await caches.open(cacheName);
  if (preview) {
    const hit = await cache.match(request);
    if (hit) return hit;
  }
  try {
    const response = await fetch(request, navigation || mutable.has(request.url) ? {cache:'no-cache'} : undefined);
    if ((preview || photo) && response.ok) {
      try { await cache.put(request,response.clone()); }
      catch (error) { console.warn('Image cache write failed',error); }
    }
    if (response.status < 500) return response;
  } catch {
    // Use the offline copy after a network failure.
  }
  return await cache.match(request) || (navigation && await cache.match(new URL('./',scope))) || Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length);
  const preview = path.startsWith('previews/v1/') || path.startsWith('previews/v2/');
  const photo = path.startsWith('bilder/') || path.startsWith('photos/');
  event.respondWith(cachedFetch(request,{preview,photo,navigation:request.mode === 'navigate'}));
});


