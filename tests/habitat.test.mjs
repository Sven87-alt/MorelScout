import assert from 'node:assert/strict';
import test from 'node:test';
import {evidenceFor, findHabitats, floodplainSeason, floodplainSite, geometryFor, growthIndex, habitatIndex, overpassQuery, processHabitats} from '../habitat.js';

const geo = points => points.map(([lon,lat]) => ({lon,lat}));
const outer = [[8,49],[8.002,49],[8.002,49.002],[8,49.002],[8,49]];
const inner = [[8.0005,49.0005],[8.0015,49.0005],[8.0015,49.0015],[8.0005,49.0015],[8.0005,49.0005]];
const orchard = {id:1,type:'way',geometry:geo(outer),tags:{landuse:'orchard',orchard:'meadow_orchard'}};

test('real-geometry pipeline closes relation segments, retains holes and avoids duplicate ways', () => {
  const relation = {id:2,type:'relation',tags:orchard.tags,members:[
    {ref:1,type:'way',role:'outer',geometry:geo(outer.slice(0,3))},
    {ref:3,type:'way',role:'outer',geometry:geo(outer.slice(2).reverse())},
    {ref:4,type:'way',role:'inner',geometry:geo(inner)},
  ]};
  assert.equal(geometryFor(relation).coordinates.length,2);
  assert.equal(geometryFor({...orchard,geometry:geo(outer.slice(0,3))}),null);
  const {items} = processHabitats([orchard,relation],[49,8]);
  assert.equal(items.length,1);
  assert.equal(items[0].id,'relation/2');
  assert.equal(items[0].ratings.yellow.grade,'good');
  assert.equal(items[0].ratings.black.grade,'unknown');
});

test('habitat ratings use positive, species-specific mapped evidence', () => {
  const clue = evidenceFor({leaf_type:'broadleaved',species:'Populus tremula; Fraxinus excelsior'},'wood',true,false,true);
  assert.equal(habitatIndex(clue.halfFree).grade,'high');
  assert.equal(habitatIndex(clue.yellow).grade,'high');
  assert.deepEqual(habitatIndex(clue.black),{notes:[],index:0,grade:'unknown'});
  assert.equal(habitatIndex(evidenceFor({genus:'Betula'},'wood',false,true,false).black).grade,'high');
});

test('growth remains separate and reports missing values', () => {
  assert.equal(growthIndex(null,'unknown').index,null);
  const time = Array.from({length:14},(_,index) => '2026-04-'+String(index+1).padStart(2,'0'));
  const weather = {daily:{time,precipitation_sum:time.map(()=>1)},hourly:{
    time:['2026-04-08T12:00'],soil_temperature_6cm:[12],soil_moisture_0_to_1cm:[.23],
  }};
  const result = growthIndex(weather,'end');
  assert.equal(result.index,3);
  assert.equal(result.total,4);
  assert.deepEqual(result.checks.at(-1),['season',false]);
});

test('Overpass adapter falls back and caches a successful polygon response', async () => {
  const original = fetch;
  const hosts = [];
  globalThis.fetch = async (url,options) => {
    hosts.push(new URL(url).hostname);
    assert.equal(options.method,'POST');
    assert.match(options.body.get('data'),/around:50000/);
    if (hosts.length === 1) return new Response(null,{status:503});
    return Response.json({elements:[orchard]});
  };
  try {
    assert.match(overpassQuery([49,8],5),/out geom/);
    const result = await findHabitats([49,8],50);
    assert.equal(result.items.length,1);
    assert.equal(await findHabitats([49,8],50),result);
    assert.deepEqual(hosts,['overpass-api.de','overpass.private.coffee']);
  } finally { globalThis.fetch = original; }
});

test('floodplain woodland has a distinct yellow-morel profile with evidence for oak', () => {
  const wood = {...orchard,id:2,tags:{natural:'wood',flood_prone:'yes',genus:'Quercus',leaf_type:'broadleaved'}};
  const {items} = processHabitats([orchard,wood],[49,8]);
  assert.equal(items[0].yellowProfile,'orchard');
  assert.deepEqual(items[0].ratings.yellow.notes,['orchardMeadow']);
  assert.equal(items[1].yellowProfile,'floodplain');
  assert.deepEqual(items[1].ratings.yellow.notes,['broad','oak','flood']);
  assert.equal(evidenceFor({natural:'wood'},'wood',false,false,false).yellowProfile,null);
});

test('floodplain season and site checks are independent and missing observations stay unknown', () => {
  assert.deepEqual(floodplainSite({}),{});
  assert.deepEqual(floodplainSite({closedCanopy:true,moistDrained:false,calcareous:true}),{calcareous:true,moistDrained:false});
  assert.equal(floodplainSeason({calcareous:true}),'seasonUnknown');
  assert.equal(floodplainSeason({closedCanopy:false}),'seasonUnknown');
  assert.equal(floodplainSeason({closedCanopy:true}),'ending');
  assert.equal(floodplainSeason({garlicBloom:true}),'ending');
  assert.equal(floodplainSeason({closedCanopy:false,garlicBloom:false}),'noEndSigns');
});

test('usable Overpass partial data survives an unsuccessful fallback', async () => {
  const original = fetch;
  let attempts = 0;
  globalThis.fetch = async () => ++attempts === 1
    ? Response.json({elements:[orchard],remark:'runtime error: Query timed out'})
    : new Response(null,{status:503});
  try {
    const {items,incomplete} = await findHabitats([49,8],25);
    assert.equal(attempts,2);
    assert.equal(items[0].id,'way/1');
    assert.equal(incomplete,true);
  } finally { globalThis.fetch = original; }
});

test('cancelled Overpass search does not query the fallback', async () => {
  const original = fetch;
  const controller = new AbortController();
  let attempts = 0;
  globalThis.fetch = async (url,{signal}) => {
    attempts++;
    controller.abort();
    assert.equal(signal.aborted,true);
    return new Response(null,{status:503});
  };
  try {
    await assert.rejects(findHabitats([49,8],10,{signal:controller.signal}), {name:'AbortError'});
    assert.equal(attempts,1);
  } finally { globalThis.fetch = original; }
});
