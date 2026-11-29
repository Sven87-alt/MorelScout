import assert from 'node:assert/strict';
import test from 'node:test';
import {evidenceFor, findHabitats as scanHabitats, floodplainSeason, floodplainSite, geometryFor, growthIndex, habitatIndex, habitatNavigationTarget, loadHabitatDetails, overpassQuery, processHabitats} from '../habitat.js';

const findHabitats = (point,radius,options) => scanHabitats(point,radius,{...options,catalogUrl:''});

const geo = points => points.map(([lon,lat]) => ({lon,lat}));
const outer = [[8,49],[8.002,49],[8.002,49.002],[8,49.002],[8,49]];
const inner = [[8.0005,49.0005],[8.0015,49.0005],[8.0015,49.0015],[8.0005,49.0015],[8.0005,49.0005]];
const orchard = {id:1,type:'way',geometry:geo(outer),tags:{landuse:'orchard',orchard:'meadow_orchard'}};

const orchardCenter = {id:orchard.id,type:orchard.type,tags:orchard.tags,center:{lat:49.001,lon:8.001}};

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

test('scan requests two lightweight categories, reuses a working host and caches complete batches', async t => {
  const calls = [];
  t.mock.method(globalThis,'fetch',async (url,options) => {
    const query = options.body.get('data');
    calls.push([new URL(url).hostname,query]);
    assert.equal(options.method,'POST');
    assert.equal(options.headers.Accept,'application/json');
    assert.match(query,/around:50000/);
    assert.match(query,/out tags center 325/);
    assert.doesNotMatch(query,/out geom|highway|waterway/);
    if (calls.length === 1) return new Response(null,{status:503});
    return Response.json({elements:query.includes('"orchard"') ? [orchardCenter] : []});
  });
  assert.match(overpassQuery([49,8],5,'orchards'),/is_closed\(\)/);
  const result = await findHabitats([49,8],50);
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].geometry,undefined);
  assert.deepEqual(result.items[0].point,[49.001,8.001]);
  assert.deepEqual(await findHabitats([49,8],50),result);
  assert.deepEqual(calls.map(([host]) => host),['overpass-api.de','overpass.private.coffee','overpass.private.coffee']);
});

test('orchard results arrive before the woodland response and survive its failure', async t => {
  let woodlandAttempts = 0;
  let resolveWoodland;
  t.mock.method(globalThis,'fetch',async (_url,{body}) => {
    if (body.get('data').includes('"orchard"')) return Response.json({elements:[orchardCenter]});
    if (++woodlandAttempts > 1) return new Response(null,{status:503});
    return new Promise(resolve => { resolveWoodland = resolve; });
  });
  const updates = [];
  const scan = findHabitats([49,8],5,{onResults:result => updates.push(result)});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(updates.length,1);
  assert.equal(updates[0].items[0].id,'way/1');
  resolveWoodland(new Response(null,{status:503}));
  assert.deepEqual(await scan,{items:updates[0].items,incomplete:true});
  assert.equal(woodlandAttempts,2);
});

test('selecting an area loads its outline before nearby evidence, and failed water leaves track evidence intact', async t => {
  const track = {type:'way',id:100,tags:{highway:'track'},geometry:geo([[7.9999,49],[8.0021,49]])};
  const calls = [];
  t.mock.method(globalThis,'fetch',async (_url,{body}) => {
    const query = body.get('data');
    calls.push(query);
    if (query.includes('waterway')) return new Response(null,{status:503});
    return Response.json({elements:[query.includes('highway') ? track : orchard]});
  });
  const stages = [];
  const result = await loadHabitatDetails({id:'way/1'},[49,8],{
    progress:stage => stages.push(stage),
    onOutline: area => {
      assert.equal(calls.length,1);
      assert.equal(area.geometry.type,'Polygon');
      assert.deepEqual(area.ratings.black.notes,[]);
    },
  });
  assert.match(calls[0],/way\(1\);out geom/);
  assert.match(calls[1],/way\(1\)->\.site;.*around\.site:250/);
  assert.match(calls.at(-1),/around\.site:80/);
  assert.deepEqual(stages,['outline','waters','retry','tracks']);
  assert.equal(result.contextComplete,false);
  assert.deepEqual(result.ratings.black.notes,['track']);
  assert.deepEqual(result.ratings.yellow.notes,['orchardMeadow']);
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

test('usable Overpass partial data survives the fallback and is retried on the next scan', async t => {
  let orchardAttempts = 0;
  t.mock.method(globalThis,'fetch',async (_url,{body}) => {
    if (!body.get('data').includes('"orchard"')) return Response.json({elements:[]});
    if (++orchardAttempts === 1) {
      return Response.json({elements:[orchardCenter],remark:'runtime error: Query timed out'});
    }
    if (orchardAttempts === 2) return new Response(null,{status:503});
    return Response.json({elements:[orchardCenter]});
  });
  const {items,incomplete} = await findHabitats([49,8],25);
  assert.equal(items[0].id,'way/1');
  assert.equal(incomplete,true);
  assert.equal((await findHabitats([49,8],25)).incomplete,false);
  assert.equal(orchardAttempts,3);
});

test('cancelling one scan does not cancel a queued scan or invalidate its completed cache', async t => {
  const first = new AbortController();
  const second = new AbortController();
  let requests = 0;
  let queued;
  t.mock.method(globalThis,'fetch',async (_url,{body,signal}) => {
    requests++;
    if (requests === 1) {
      queued = findHabitats([49.002,8],10,{signal:second.signal});
      first.abort();
      throw signal.reason;
    }
    return Response.json({elements:body.get('data').includes('"orchard"') ? [orchardCenter] : []});
  });
  const cancelled = findHabitats([49.002,8],10,{signal:first.signal});
  await assert.rejects(cancelled,{name:'AbortError'});
  const result = await queued;
  second.abort();
  assert.deepEqual(await findHabitats([49.002,8],10),result);
  await assert.rejects(findHabitats([49.002,8],10,{signal:second.signal}),{name:'AbortError'});
  assert.equal(requests,3);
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

test('a rate-limited host is skipped on later batches while the backup is available', async t => {
  const hosts = [];
  t.mock.method(globalThis,'fetch',async url => {
    hosts.push(new URL(url).hostname);
    return hosts.length === 1 ? new Response(null,{status:429,headers:{'Retry-After':'120'}})
      : Response.json({elements:[]});
  });
  await findHabitats([49.01,8],5);
  await findHabitats([49.01,8],10);
  assert.deepEqual(hosts,['overpass-api.de',...Array(4).fill('overpass.private.coffee')]);
});

test('a failed Overpass outline can be recovered by exact OSM ID with its interior ring', async t => {
  let lookupCount = 0;
  const actualId = 48252415;
  const outline = {type:'Polygon',coordinates:[outer,inner]};
  t.mock.method(globalThis,'fetch',async (url,{body} = {}) => {
    const parsed = new URL(url);
    if (parsed.hostname === 'nominatim.openstreetmap.org') {
      lookupCount++;
      assert.equal(parsed.pathname,'/lookup');
      assert.equal(parsed.searchParams.get('osm_ids'),'W'+actualId);
      assert.equal(parsed.searchParams.get('polygon_geojson'),'1');
      return Response.json([
        {osm_type:'way',osm_id:6,geojson:{type:'Point',coordinates:[8,49]}},
        {osm_type:'way',osm_id:actualId,geojson:outline},
      ]);
    }
    if (body.get('data').includes('->.site')) return Response.json({elements:[]});
    return new Response(null,{status:503});
  });
  const item = {id:'way/'+actualId,tags:{landuse:'forest',leaf_type:'mixed'}};
  const stages = [];
  const result = await loadHabitatDetails(item,[49,8],{progress:stage => stages.push(stage)});
  assert.deepEqual(result.geometry,outline);
  assert.deepEqual(result.ratings.yellow.notes,['broad']);
  assert.ok(stages.includes('outlineFallback'));
  await loadHabitatDetails(item,[49,8]);
  assert.equal(lookupCount,1);
});

test('habitat navigation prioritizes nearby mapped public ways and rejects uncertain access', () => {
  const item = {point:[49.001,8.001],geometry:geometryFor(orchard)};
  const path = (tags,points) => ({type:'way',tags:{highway:'path',...tags},geometry:geo(points)});
  const edge = [[8,49.001],[7.999,49.001]];
  const restricted = [
    path({},edge),
    path({access:'private',foot:'yes'},edge),
    path({access:'yes',foot:'no'},edge),
    path({foot:'yes','foot:conditional':'no @ (Dec-Feb)'},edge),
    path({foot:'yes',barrier:'gate'},edge),
    path({foot:'yes'},[[8.05,49],[8.06,49]]),
  ];
  assert.deepEqual(habitatNavigationTarget(item,restricted),{point:item.point,publicWay:false});
  assert.deepEqual(habitatNavigationTarget(item,[...restricted,path({foot:'designated'},edge)]),
    {point:[49.001,8],publicWay:true});
  assert.deepEqual(habitatNavigationTarget({...item,geometry:null},[path({access:'yes'},edge)]),
    {point:item.point,publicWay:false});
});
