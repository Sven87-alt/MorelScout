import assert from 'node:assert/strict';
import test from 'node:test';
import {findHabitats} from '../habitat.js';
import {searchHabitatCatalog} from '../habitat-catalog.js';

const base = 'https://example.test/MorelScout/';
const square = (x,y,size) => [[x,y],[x+size,y],[x+size,y+size],[x,y+size],[x,y]];

test('catalog loads only intersecting tiles, checks polygon radius and holes, and deduplicates areas', async t => {
  const manifest = {schema:1,version:'example',coverage:[7.5,48.5,8.5,49.5],tiles:['31_195','31_196','32_195','32_196','33_197'],
    sources:{official:{attribution:'Test',license:'Fixture',date:'2026-01-01',url:'https://example.test/source'}}};
  const feature = (id,coordinates) => ({id,source:'official',kind:'floodplain',tags:{landuse:'forest'},
    geometry:{type:'Polygon',coordinates}});
  const hit = feature('crosses-radius',[square(8.005,48.999,0.05)]);
  const miss = feature('in-a-hole',[square(7.95,48.95,.10),square(7.98,48.98,.04)]);
  const calls = [];
  t.mock.method(globalThis,'fetch',async url => {
    calls.push(url);
    return Response.json(url.endsWith('manifest.json') ? manifest : [hit,miss]);
  });
  const url = 'inventory/manifest.json';
  const result = await searchHabitatCatalog(url,[49,8],1,{base});
  assert.deepEqual(result.records.map(candidate => candidate.id),['crosses-radius']);
  assert.deepEqual(calls.map(url => url.split('/').pop()),['manifest.json','31_195.json','31_196.json','32_195.json','32_196.json']);
  assert.equal(await searchHabitatCatalog(url,[49.49,8],5,{base}),null);
  assert.equal(calls.length,5);
});

test('covered radar scans use source polygons without querying Overpass', async t => {
  const manifest = {schema:1,version:'radar',coverage:[7.5,48.5,8.5,49.5],tiles:['32_196'],
    sources:{official:{attribution:'Test',license:'Fixture',date:'2026-01-01',url:'https://example.test/source'}}};
  const area = {id:'catalog/orchard/official/1',kind:'orchard',source:'official',
    tags:{landuse:'orchard',orchard:'meadow_orchard'},geometry:{type:'Polygon',coordinates:[square(8.002,49.002,.001)]}};
  const requests = [];
  t.mock.method(globalThis,'fetch',async url => {
    requests.push(url);
    assert.equal(new URL(url).hostname,'example.test');
    return Response.json(url.endsWith('manifest.json') ? manifest : [area]);
  });
  const result = await findHabitats([49,8],5,{catalogUrl:base+'radar/manifest.json'});
  assert.equal(result.catalogVersion,'radar');
  assert.equal(result.items[0].id,area.id);
  assert.deepEqual(result.items[0].geometry,area.geometry);
  assert.equal(result.items[0].ratings.yellow.index,4);
  assert.equal(requests.length,2);
});

test('coverage holes and an extract boundary prevent a catalog-only scan', async t => {
  const outline = square(7.5,48.5,1);
  const hole = square(7.99,48.99,.02);
  const manifest = {schema:1,version:'footprint',coverage:[7.5,48.5,8.5,49.5],tiles:[],sources:{},
    footprint:{type:'Polygon',coordinates:[outline,hole]}};
  const fetchMock = t.mock.method(globalThis,'fetch',async () => Response.json(manifest));
  const url = 'footprint/manifest.json';
  assert.equal(await searchHabitatCatalog(url,[49,8],1,{base}),null);
  assert.equal(await searchHabitatCatalog(url,[49.015,8],1,{base}),null);
  assert.deepEqual(await searchHabitatCatalog(url,[49.1,8],1,{base}),{records:[],version:'footprint'});
  assert.equal(fetchMock.mock.callCount(),1);
});

test('two installed regional catalogs route searches without changing existing geometry or coverage', async t => {
  const coverage = {karlsruhe:[7.5,48.5,8.5,49.5],brandenburg:[12.5,51.5,13.5,52.5]};
  const urls = Object.keys(coverage).map(region => ({url:region+'/manifest.json',bounds:coverage[region]}));
  const calls = [];
  t.mock.method(globalThis,'fetch',async address => {
    calls.push(address);
    const region = new URL(address).pathname.split('/')[2];
    return Response.json({schema:1,version:region,coverage:coverage[region],tiles:[],sources:{}});
  });
  assert.equal((await searchHabitatCatalog(urls,[49,8],5,{base})).version,'karlsruhe');
  assert.equal((await searchHabitatCatalog(urls,[52,13],5,{base})).version,'brandenburg');
  assert.equal((await searchHabitatCatalog(urls,[49,8],5,{base})).version,'karlsruhe');
  assert.equal(calls.length,2);
});

test('the nationwide fallback does not replace a regional catalog with full coverage', async t => {
  const coverage = [7.5,48.5,8.5,49.5];
  const calls = [];
  t.mock.method(globalThis,'fetch',async address => {
    const version = new URL(address).pathname.split('/')[2];
    calls.push(version);
    return Response.json({schema:1,version,coverage:version === 'regional' ? coverage : [5,47,15,55],
      tiles:[],sources:{}});
  });
  const options = [{url:'regional/manifest.json'},{url:'deutschland/manifest.json'}];
  assert.equal((await searchHabitatCatalog(options,[49,8],5,{base})).version,'regional');
  assert.deepEqual(calls,['regional']);
  assert.equal((await searchHabitatCatalog(options,[52,13],5,{base})).version,'deutschland');
  assert.deepEqual(calls,['regional','deutschland']);
});
