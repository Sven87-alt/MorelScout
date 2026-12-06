import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root = new URL('../', import.meta.url);

test('the offline shell includes all page and transitive scripts, including versioned imports', async () => {
  const scope = 'https://test.invalid/MorelScout/';
  const handlers = new Map(), cached = new Map();
  const previousShell = 'morelscout-shell-0.8.2-beta.16';
  const deleted = [];
  let newShell, claimed = false;
  runInNewContext(readFileSync(new URL('sw.js', root), 'utf8'), {
    URL, Request, Response, console,
    self: {registration: {scope}, addEventListener: (type, handler) => handlers.set(type, handler), skipWaiting() {},
      clients: {claim: async () => { claimed = true; }}},
    fetch: async url => {
      assert.ok(url.searchParams.get('__morelscout_shell'),url.href);
      const path = new URL(url.pathname.slice(new URL(scope).pathname.length) || 'index.html', root);
      assert.ok(existsSync(path), url.href);
      return new Response(readFileSync(path));
    },
    caches: {
      keys: async () => [previousShell,newShell,'independent-user-cache'],
      delete: async key => deleted.push(key),
      open: async key => {
        newShell = key;
        return {
          put: async (url,response) => cached.set(url.href,response.clone()),
          match: async request => cached.get(request.url ?? request.href)?.clone(),
        };
      },
    },
  });

  let installation;
  handlers.get('install')({waitUntil: promise => { installation = promise; }});
  await installation;
  assert.notEqual(newShell,previousShell);
  assert.ok(cached.has(new URL('plant-images.js',scope).href));
  assert.ok(![...cached.keys()].some(url=>url.includes('/bilder/commons-zeigerpflanzen/')));
  let activation;
  handlers.get('activate')({waitUntil:promise=>{activation=promise;}});
  await activation;
  assert.deepEqual(deleted,[previousShell]);
  assert.equal(claimed,true);

  const entries = Array.from(readFileSync(new URL('index.html', root), 'utf8')
    .matchAll(/<script[^>]+src="([^"]+)"/g), match => new URL(match[1], scope));
  entries.push(new URL('vendor/leaflet/leaflet.js', scope));
  const checked = new Set();
  for (const url of entries) {
    if (checked.has(url.href)) continue;
    checked.add(url.href);
    let response;
    handlers.get('fetch')({request: new Request(url), respondWith: promise => { response = promise; }});
    const result = await response;
    assert.ok(result.ok, url.href);
    const code = await result.text();
    for (const match of code.matchAll(/(?:^import .*?from |\bimport\()['"]([^'"]+)['"]/gm)) {
      entries.push(new URL(match[1], url));
    }
  }
});

test('a mismatched deployment leaves the incumbent cache and user storage alone', async () => {
  const handlers = new Map(), deleted = [];
  let activated = false;
  runInNewContext(readFileSync(new URL('sw.js', root), 'utf8'), {
    URL, Request, Response, console,
    self: {
      registration:{scope:'https://test.invalid/MorelScout/'},
      addEventListener:(type,handler)=>handlers.set(type,handler),
      skipWaiting(){activated=true;},
    },
    fetch:async()=>new Response('<meta name="morelscout-shell" content="morelscout-shell-0.8.1-beta.2">'),
    caches:{
      open:async()=>({put:async()=>assert.fail('stale application document was cached')}),
      delete:async key=>deleted.push(key),
    },
  });
  let installation;
  handlers.get('install')({waitUntil:promise=>{installation=promise;}});
  await assert.rejects(installation,/does not match/);
  assert.equal(activated,false);
  const shellVersion = readFileSync(new URL('index.html', root), 'utf8')
    .match(/<meta name="morelscout-shell" content="([^"]+)">/)[1];
  assert.notEqual(shellVersion,'morelscout-shell-0.8.1-beta.2');
  assert.deepEqual(deleted,[shellVersion]);
});
