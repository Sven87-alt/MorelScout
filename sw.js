const cacheName = 'morelscout-shell-0.8.3-beta.42';
const scope = self.registration.scope;
const shell = ['./assets/file_00000000dd8881f4b4c6d6308274f6b9.png','./achievements.js', './app-dialogs.js', './beta-feedback.js?v=turnstile-2', './region-tools.js?v=20261201-3','./assets/avatar-male.webp','./assets/avatar-female.webp','./assets/avatar-morel.webp', './member-account.js', './morel-pin.js', './map-info.js', './historical-finds.js', './map-clusters.js', './forum-beta.js', './view-history.js', './', './index.html', './rechtliches.html', './style.css', './app.js', './pwa-bootstrap.js', './map-assets.js', './radar-compass.js', './species.js', './image-catalog.js', './plant-images.js', './fungi-images.js', './editorial-previews.js', './package-images.js', './knowledge.js', './location-state.js', './radar.js', './habitat.js', './habitat-cache.js', './habitat-catalog.js', './observations.js', './environment-view.js', './season-view.js', './seasonal-outlook.js',
  './historical-data/gbif-0027699/forecast.js', './i18n.js', './locales/de.js', './locales/en.js', './locales/fr.js', './locales/nl.js', './locales/pl.js', './locales/cs.js', './locales/da.js', './locales/it.js', './locales/sk.js', './locales/tr.js', './rechtliches-tr.html', './datenschutz.html', './datenschutz-tr.html', './journal.js', './config.js', './community.js', './experiences.js', './manifest.json', './manifest.webmanifest', './morelscout-icon-48.png', './morelscout-icon-192.png', './morelscout-icon-512.png',
  './assets/founder-sven.webp', './assets/founder-sven-panorama.jpg', './morelscout-logo-144.webp', './morelscout-logo-288.webp',
  ...['morels','habitats','terrain','season','field'].map(name => './assets/woodland-'+name+'.webp'),
  ...['leaflet.css','leaflet.js','images/layers.png','images/layers-2x.png','images/marker-icon.png',
    'images/marker-icon-2x.png','images/marker-shadow.png'].map(file => './vendor/leaflet/'+file)];
const originals = [1746,1747,1753,1754,1771,1773,1775,1777,1778,1780,1781,1822,1823,1824,1926,2015,2148,2219,2321,2328,2343]
  .map(id => './photos/' + id + '.jpg');
const shellUrls = new Set(shell.map(path => new URL(path,scope).href));
const appURL = new URL('./index.html',scope);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const fresh = async url => {
      const versioned = new URL(url);
      versioned.searchParams.set('__morelscout_shell',cacheName);
      const response = await fetch(versioned,{cache:'reload'});
      if (!response.ok) throw Error('MorelScout shell request failed: '+url.pathname);
      return response;
    };
    try {
      const document = await fresh(appURL);
      const html = await document.clone().text();
      if (!html.includes('<meta name="morelscout-shell" content="'+cacheName+'">')) {
        throw Error('MorelScout shell does not match the service worker');
      }
      await cache.put(appURL,document.clone());
      await cache.put(new URL('./',scope),document);
      await Promise.all([...shellUrls].filter(url=>url!==appURL.href && url!==scope).map(async url=>{
        const canonical = new URL(url);
        await cache.put(canonical,await fresh(canonical));
      }));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key !== cacheName && (key.startsWith('morelscout-shell-') || key === 'mr04' || key === 'mr03'))
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

// Preserve the original offline photo set after startup, without competing
// with the initial paint or the first map requests.
self.addEventListener('message', event => {
  if (event.data?.type === 'morelscout-shell-version') {
    event.source?.postMessage({type:'morelscout-shell-version',version:cacheName});
    return;
  }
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

function isAppDocument(url) {
  const path = new URL(url).pathname;
  return path === new URL(scope).pathname || path === appURL.pathname;
}

async function cachedFetch(request, {preview,photo,navigation}) {
  const cache = await caches.open(cacheName);
  if (shellUrls.has(request.url) || navigation && isAppDocument(request.url)) {
    const installed = await cache.match(navigation && isAppDocument(request.url) ? appURL : request);
    if (installed) return installed;
  }
  if (preview) {
    const hit = await cache.match(request);
    if (hit) return hit;
  }
  try {
    const response = await fetch(request, navigation || shellUrls.has(request.url) ? {cache:'no-cache'} : undefined);
    if ((preview || photo) && response.ok) {
      try { await cache.put(request,response.clone()); }
      catch (error) { console.warn('Image cache write failed',error); }
    }
    if (response.status < 500) return response;
  } catch {
    // Use the offline copy after a network failure.
  }
  return await cache.match(request) || (navigation && isAppDocument(request.url) && await cache.match(appURL)) || Response.error();
}


// Keep public, bundled map datasets separate from the application shell.
// Only cache requested files; never bulk-download external map tiles.
const mapDataCache = 'morelscout-map-data-v1';
const mapDataLimit = 128;
function isBundledMapData(path) {
  return /^(?:historical-data|morel-occurrences-deutschland|habitat-data(?:-[a-z-]+)?)\//.test(path)
    && /\.(?:json|geojson)$/.test(path.split('?')[0]);
}
async function refreshMapData(request, cache) {
  const response = await fetch(request);
  if (response.ok && response.type !== 'opaque') {
    try {
      await cache.put(request,response.clone());
      const keys = await cache.keys();
      for (const key of keys.slice(0,Math.max(0,keys.length-mapDataLimit))) await cache.delete(key);
    } catch { /* Storage quota must not prevent online use. */ }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length);
  if (isBundledMapData(path)) {
    const cachePromise = caches.open(mapDataCache).catch(()=>null);
    const hitPromise = cachePromise.then(cache=>cache ? cache.match(request).catch(()=>null) : null);
    const network = cachePromise.then(cache=>cache ? refreshMapData(request,cache) : fetch(request));
    event.waitUntil(network.then(()=>{},()=>{}));
    event.respondWith(hitPromise.then(hit=>hit || network));
    return;
  }
  const preview = path.startsWith('previews/v1/') || path.startsWith('previews/v2/');
  const photo = path.startsWith('bilder/') || path.startsWith('photos/') || path.startsWith('assets/mycology/');
  event.respondWith(cachedFetch(request,{preview,photo,navigation:request.mode === 'navigate'}));
});
