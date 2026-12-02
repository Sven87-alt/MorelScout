import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import test from 'node:test';
import {findHabitats} from '../habitat.js';
import {services} from '../config.js';

test('both shipped regional catalogs return stored habitat outlines when Overpass is blocked', async t => {
  const base = 'https://local.test/MorelScout/';
  const root = new URL('../',import.meta.url);
  const location = globalThis.location;
  globalThis.location = new URL(base);
  t.after(() => { globalThis.location = location; });

  const cached = new Map();
  let overpass = 0;
  const fetchSource = t.mock.method(globalThis,'fetch',async url => {
    if (!url.startsWith(base)) {
      assert.match(url,/^https:\/\/overpass[.-]/);
      overpass++;
      throw new Error('Overpass blocked for this test');
    }
    const relative = url.slice(base.length);
    if (!cached.has(relative)) cached.set(relative,await readFile(new URL(relative,root),'utf8'));
    return new Response(cached.get(relative),{headers:{'Content-Type':'application/json'}});
  });

  const cases = [
    ['Lübbenau',[51.86,13.96],[160,407,1028],[]],
    ['Burg im Spreewald',[51.834,14.148],[63,300,825],[]],
    ['Letschin',[52.645,14.36],[3,72,388],[10,25]],
    ['Werder (Havel)',[52.38,12.94],[46,206,721],[25]],
  ];
  for (const [name,point,counts,partialRadii] of cases) {
    for (const [index,radius] of [5,10,25].entries()) {
      const label = name+' '+radius+' km';
      const before = overpass;
      const result = await findHabitats(point,radius,{catalogUrl:services.habitatCatalogRegions[0].url});
      const partial = partialRadii.includes(radius);
      assert.match(result.catalogVersion,/^brandenburg-/);
      assert.equal(Boolean(result.catalogPartial),partial,label);
      assert.equal(Boolean(result.incomplete),partial,label);
      assert.equal(result.items.length,counts[index],label);
      assert.ok(result.items.every(item => item.catalog && ['Polygon','MultiPolygon'].includes(item.geometry.type)),label);
      assert.equal(overpass > before,partial,label);
    }
  }

  const manifestPath = services.habitatCatalogRegions[0].url;
  const manifest = JSON.parse(await readFile(new URL(manifestPath,root),'utf8'));
  const bytes = (await stat(new URL(manifestPath,root))).size;
  const sizes = await Promise.all(manifest.tiles.map(tile =>
    stat(new URL(manifest.version+'/'+tile+'.json',new URL(manifestPath,root)))));
  assert.equal(bytes+sizes.reduce((sum,file) => sum+file.size,0),27304824);
  assert.equal(manifest.tiles.length,90);
  assert.deepEqual(manifest.counts,{orchard:90,otherOrchard:558,floodplain:7817,coniferMeadow:630});
  assert.equal(manifest.boundarySource.license,'DL-DE-BY 2.0');
  assert.equal(manifest.sources['geofabrik-osm'].license,'ODbL 1.0');
  assert.equal(manifest.sources['lfu-bb'].license,'DL-DE-BY 2.0');

  const before = fetchSource.mock.callCount();
  const karlsruhe = await findHabitats([49.0434861,8.7029697],10,{catalogUrl:services.habitatCatalogUrl});
  assert.match(karlsruhe.catalogVersion,/^karlsruhe-/);
  assert.equal(karlsruhe.items.length,260);
  assert.equal(karlsruhe.incomplete,false);
  assert.ok(karlsruhe.items.every(item => item.geometry && item.catalog));
  assert.ok(fetchSource.mock.calls.slice(before).every(call => call.arguments[0].startsWith(base+'habitat-data/')));
});

test('stored water proximity feeds existing species evidence without treating water as habitat', async () => {
  const {rateCatalogArea} = await import('../habitat.js');
  const root = new URL('../habitat-data-brandenburg/',import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json',root)));
  const tile = JSON.parse(await readFile(new URL(manifest.version+'/'+manifest.tiles[0]+'.json',root)));
  const biotope = tile.find(record => record.kind === 'floodplain');
  const point = [52,13];
  const baseline = rateCatalogArea(biotope,point);
  assert.deepEqual(baseline.ratings.yellow.notes,['floodplainMapped']);
  assert.equal(baseline.ratings.yellow.index,1);
  assert.equal(baseline.ratings.halfFree.index,0);
  const enriched = rateCatalogArea({...biotope,tags:{...biotope.tags,water_nearby:'yes',ditch_nearby:'yes'}},point);
  assert.equal(enriched.catalogKind,'floodplain');
  assert.deepEqual(enriched.ratings.yellow.notes,['water','floodplainMapped']);
  assert.deepEqual(enriched.ratings.halfFree.notes,['ditch','water']);
  assert.equal(enriched.ratings.black.index,0);
});
