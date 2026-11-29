import assert from 'node:assert/strict';
import test from 'node:test';
import {writeHabitatCache} from '../habitat-cache.js';
import {cachedHabitatNavigationWays, findHabitats as scanHabitats, overpassQuery, recentHabitatWeather} from '../habitat.js';

const findHabitats = (point,radius,options) => scanHabitats(point,radius,{...options,catalogUrl:''});

test('durable OSM data avoids repeated calls while fresh and is marked stale on a failed refresh', async t => {
  const originalLocation = globalThis.location;
  const originalCaches = globalThis.caches;
  const entries = new Map();
  globalThis.location = new URL('https://example.test/MorelScout/');
  globalThis.caches = {open:async () => ({
    match:async key => entries.get(key)?.clone(),
    delete:async key => entries.delete(key),
    put:async (key,value) => entries.set(key,value),
    keys:async () => [...entries.keys()],
  })};
  t.after(() => {
    globalThis.location = originalLocation;
    globalThis.caches = originalCaches;
  });

  const point = [49,8];
  const center = {type:'way',id:2,tags:{landuse:'orchard'},center:{lat:49,lon:8}};
  const orchardKey = 'osm:'+overpassQuery(point,5,'orchards');
  await writeHabitatCache(orchardKey,[center]);
  await writeHabitatCache('osm:'+overpassQuery(point,5,'woods'),[]);
  const remote = t.mock.method(globalThis,'fetch',async () => new Response(null,{status:503}));
  const fresh = await findHabitats(point,5);
  assert.equal(fresh.items[0].id,'way/2');
  assert.equal(fresh.incomplete,false);
  assert.equal(remote.mock.callCount(),0);

  const route = {type:'way',tags:{highway:'path',foot:'yes'},geometry:[{lat:49,lon:8},{lat:49,lon:8.001}]};
  await writeHabitatCache('osm:[out:json][timeout:8];way(2)->.site;(way(around.site:80)["highway"~"^(track|path)$"];);out geom 500;',[route]);
  assert.deepEqual(await cachedHabitatNavigationWays(fresh.items[0]),[route]);
  assert.deepEqual(await cachedHabitatNavigationWays({id:'catalog/orchard/geofabrik-osm/way/2'}),[route]);
  assert.deepEqual(await cachedHabitatNavigationWays({id:'catalog/floodplain/official/way/2'}),[]);
  assert.equal(remote.mock.callCount(),0);

  const now = Date.now();
  t.mock.method(Date,'now',() => now+21*60*1000);
  const stale = await findHabitats(point,5);
  assert.equal(stale.items[0].id,'way/2');
  assert.equal(stale.incomplete,true);
  assert.ok(stale.oldestCache <= now);
  assert.equal(remote.mock.callCount(),4);
});

test('seven-day model summary excludes today and forecasts and preserves missing frost readings', () => {
  const time = Array.from({length:14},(_,i) => '2026-04-'+String(i+1).padStart(2,'0'));
  const lastWeek = [-1,0,1,2,3,4,5];
  const daily = {
    time, temperature_2m_min:[...lastWeek,...Array(7).fill(-10)],
    temperature_2m_mean:[...lastWeek,...Array(7).fill(99)],
    precipitation_sum:[...Array(7).fill(1),...Array(7).fill(99)],
  };
  assert.deepEqual(recentHabitatWeather({daily}),{from:'2026-04-01',to:'2026-04-07',rain:7,mean:2,frostDays:1});
  daily.temperature_2m_min[0] = null;
  assert.equal(recentHabitatWeather({daily}).frostDays,null);
});
