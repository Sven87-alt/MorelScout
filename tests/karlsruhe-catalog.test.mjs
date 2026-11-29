import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {findHabitats} from '../habitat.js';
import {services} from '../config.js';

test('the shipped Karlsruhe data covers the expected radii and retains outlines with Overpass unavailable', async t => {
  const base = 'https://local.test/MorelScout/';
  const root = new URL('../',import.meta.url);
  const location = globalThis.location;
  globalThis.location = new URL(base);
  t.after(() => { globalThis.location = location; });
  const localTileReads = new Map();
  const overpass = [];
  t.mock.method(globalThis,'fetch',async url => {
    if (!url.startsWith(base)) {
      assert.match(url,/^https:\/\/overpass[.-]/);
      overpass.push(url);
      throw new Error('Overpass blocked for this test');
    }
    const file = url.slice(base.length);
    if (!localTileReads.has(file)) {
      localTileReads.set(file,await readFile(new URL(file,root),'utf8'));
    }
    return new Response(localTileReads.get(file),{headers:{'Content-Type':'application/json'}});
  });
  const report = JSON.parse(await readFile(new URL('docs/karlsruhe-import/Pruefbericht.json',root)));
  const manifest = JSON.parse(await readFile(new URL(services.habitatCatalogUrl,root)));
  assert.equal(manifest.tiles.length,29);
  assert.deepEqual(manifest.counts,{orchard:2767,floodplain:895,coniferMeadow:53});
  assert.equal(report.validation.packageBytes,8826574);
  const cases = [
    ['Oberderdingen',[49.0626654,8.8021324],[38,198,1515,2865],[5]],
    ['Flehingen',[49.0872196,8.7806978],[107,210,1580,2890],[5]],
    ['Kürnbach',[49.0775127,8.8456259],[38,172,1386,2761],[]],
    ['Bretten',[49.0434861,8.7029697],[33,260,1646,3083],[5,10]],
  ];
  for (const [name,point,counts,fullyCovered] of cases) {
    for (const [index,radius] of [5,10,25,50].entries()) {
      const label = name+' '+radius+' km';
      const start = overpass.length;
      const result = await findHabitats(point,radius);
      const complete = fullyCovered.includes(radius);
      assert.equal(Boolean(result.catalogPartial),!complete,label);
      assert.equal(result.incomplete,!complete,label);
      assert.equal(result.items.length,counts[index],label);
      assert.equal(new Set(result.items.map(item => item.id)).size,result.items.length,label);
      assert.ok(result.items.every(item => item.catalog &&
        ['Polygon','MultiPolygon'].includes(item.geometry.type) && item.geometry.coordinates.length),label);
      assert.equal(overpass.length === start,complete,label);
    }
  }
});
