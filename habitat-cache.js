const cacheName = 'morelscout-osm-v1';
const maxEntries = 100;
const maxBytes = 512 * 1024;
const maxAge = 7 * 24 * 60 * 60 * 1000;

function storageKey(key) {
  const url = new URL('./',location.href);
  url.searchParams.set('osm-cache',key);
  return url.href;
}

export async function readHabitatCache(key) {
  try {
    const storage = await caches.open(cacheName);
    const url = storageKey(key);
    const response = await storage.match(url);
    if (!response) return null;
    const entry = await response.json();
    const age = Date.now()-entry.savedAt;
    if (!Number.isFinite(age) || age < 0 || age >= maxAge) {
      await storage.delete(url);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

export async function writeHabitatCache(key,value,savedAt = Date.now()) {
  try {
    const body = JSON.stringify({savedAt,value});
    if (new Blob([body]).size > maxBytes) return;
    const storage = await caches.open(cacheName);
    const url = storageKey(key);
    // Reinsert updated entries so eviction follows insertion order.
    await storage.delete(url);
    await storage.put(url,new Response(body,{headers:{'Content-Type':'application/json'}}));
    const keys = await storage.keys();
    await Promise.all(keys.slice(0,Math.max(0,keys.length-maxEntries)).map(key => storage.delete(key)));
  } catch {
    // The radar still works in private browsing and when storage quota is exhausted.
  }
}
