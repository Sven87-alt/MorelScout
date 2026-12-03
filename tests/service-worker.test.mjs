import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root = new URL('../', import.meta.url);

test('the offline shell includes all page and transitive scripts, including versioned imports', async () => {
  const scope = 'https://test.invalid/MorelScout/';
  const handlers = new Map(), cached = new Map();
  runInNewContext(readFileSync(new URL('sw.js', root), 'utf8'), {
    URL, Request, Response, console,
    self: {registration: {scope}, addEventListener: (type, handler) => handlers.set(type, handler), skipWaiting() {}},
    fetch: async () => { throw Error('Offline'); },
    caches: {open: async () => ({
      addAll: async requests => {
        for (const {url} of requests) {
          const path = new URL(url.slice(scope.length) || 'index.html', root);
          assert.ok(existsSync(path), url);
          cached.set(url, new Response(readFileSync(path)));
        }
      },
      match: async request => cached.get(request.url ?? request.href)?.clone(),
    })},
  });

  let installation;
  handlers.get('install')({waitUntil: promise => { installation = promise; }});
  await installation;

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
