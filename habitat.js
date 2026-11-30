import {nearHabitatBoundary, searchHabitatCatalog} from './habitat-catalog.js';
import {services} from './config.js';
import {readHabitatCache, writeHabitatCache} from './habitat-cache.js';
import {distanceKm, rainHistory} from './observations.js';
import {validCoordinates} from './location-state.js';
import {lookupOutline, request} from './radar.js';

export const habitatSpecies = ['yellow','black','halfFree'];
export const habitatColors = {orchard:'#9b4c22',floodplain:'#186b63',transition:'#60438c',birch:'#b9e65b',other:'#727b82'};

export function habitatCategory(item) {
  if (item.catalogKind === 'birchWoodland') return 'birch';
  const tags = item.tags || {};
  if (item.kind === 'wood' && tags.leaf_type !== 'needleleaved' && [tags.genus,tags.species,tags['species:de'],tags.trees].some(value => /\b(?:betula|birke|birken|birch)\b/i.test(value || ''))) return 'birch';
  if (item.kind === 'orchard') return 'orchard';
  if (item.catalogKind === 'floodplain' || item.catalogKind === 'potentialFloodplain'
      || (item.kind === 'wood' && item.tags.flood_prone === 'yes')) return 'floodplain';
  return item.catalogKind === 'coniferMeadow' ? 'transition' : 'other';
}
const endpoints = ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
const scanLimit = 650;
const contextLimit = 500;
const areaLimit = scanLimit / 2;
const osmLifetime = 20*60*1000;
const cache = new Map();
const cooldowns = new Map();
let overpassQueue = Promise.resolve();

function checkAbort(signal) {
  if (signal?.aborted) throw signal.reason;
}

function cached(key, lifetime, load, signal, keep = () => true) {
  const hit = cache.get(key);
  if (hit && hit.expiry > Date.now() && (hit.complete || hit.signal === signal)) return hit.result;
  if (cache.size >= 80) cache.delete(cache.keys().next().value);
  const entry = {expiry:Infinity,signal,complete:false};
  entry.result = load().then(value => {
    if (keep(value)) {
      entry.expiry = Date.now()+lifetime;
      entry.complete = true;
      entry.signal = undefined;
    } else if (cache.get(key) === entry) cache.delete(key);
    return value;
  }, error => {
    if (cache.get(key) === entry) cache.delete(key);
    throw error;
  });
  cache.set(key,entry);
  return entry.result;
}

function areaTags(tags = {}) {
  return tags.landuse === 'orchard' ? 'orchard'
    : tags.landuse === 'forest' || tags.natural === 'wood' ? 'wood'
    : tags.natural === 'wetland' && tags.wetland === 'swamp' ? 'swamp'
    : tags.landuse === 'clearcut' || tags.man_made === 'clearcut' ? 'disturbed' : null;
}

const areaFilters = {
  orchards:['["landuse"="orchard"]'],
  woods:['["landuse"="forest"]','["natural"="wood"]','["natural"="wetland"]["wetland"="swamp"]',
    '["landuse"="clearcut"]','["man_made"="clearcut"]'],
};
const contextFilters = {
  waters:['["natural"="water"]','["waterway"~"^(river|stream|ditch|drain)$"]'],
  tracks:['["highway"~"^(track|path)$"]'],
};

export function overpassQuery(point, radius, category) {
  const around = `(around:${radius*1000},${point[0].toFixed(5)},${point[1].toFixed(5)})`;
  const area = areaFilters[category].map(filter =>
    `way${filter}["area"!="no"]${around}(if:is_closed());relation["type"="multipolygon"]${filter}["area"!="no"]${around};`).join('');
  return `[out:json][timeout:12];(${area});out tags center ${areaLimit};`;
}

function contextQuery(type, id, category) {
  const distance = category === 'waters' ? 250 : 80;
  const selectors = contextFilters[category].map(filter => `way(around.site:${distance})${filter};`).join('');
  return `[out:json][timeout:8];${type}(${id})->.site;(${selectors});out geom ${contextLimit};`;
}

function overpassRequest(url, query, signal, timeout) {
  // A single request at a time, including when a detail is opened during a scan.
  const result = overpassQueue.then(() => {
    checkAbort(signal);
    return request(url,{
      method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams({data:query}),
      signal,timeout,
    });
  });
  overpassQueue = result.catch(() => {});
  return result;
}

async function loadOverpass(query, {signal,hosts,progress,timeout = 12000}, usable) {
  checkAbort(signal);
  const key = 'osm:'+query;
  const result = await cached(key,osmLifetime,async () => {
    const saved = await readHabitatCache(key);
    checkAbort(signal);
    const validSaved = Array.isArray(saved?.value) && saved.value.every(usable);
    if (validSaved && Date.now()-saved.savedAt < osmLifetime) {
      return {elements:saved.value,incomplete:false,savedAt:saved.savedAt};
    }
    let partial;
    const failures = [];
    for (const [index,url] of [...hosts].entries()) {
      checkAbort(signal);
      if ((cooldowns.get(url) ?? 0) > Date.now()) continue;
      if (index) progress('retry');
      try {
        const data = await overpassRequest(url,query,signal,timeout);
        checkAbort(signal);
        if (!Array.isArray(data?.elements)) throw new Error('Invalid Overpass response');
        const elements = data.elements.filter(usable);
        if (!data.remark && elements.length === data.elements.length && (elements.length || !partial)) {
          if (index) hosts.splice(0,hosts.length,url,...hosts.filter(host => host !== url));
          const savedAt = Date.now();
          await writeHabitatCache(key,elements,savedAt);
          return {elements,incomplete:false,savedAt};
        }
        if (elements.length > (partial?.elements.length ?? 0)) partial = {elements,incomplete:true};
        throw new Error('Incomplete Overpass response');
      } catch (error) {
        checkAbort(signal);
        failures.push(new URL(url).hostname+': '+error.message);
        if ([403,406,429].includes(error.status) || (error.status === 503 && error.retryAfter)) {
          const delay = error.retryAfter?.trim();
          const retryAt = delay && Number.isFinite(Number(delay)) ? Date.now()+Number(delay)*1000 : Date.parse(delay);
          cooldowns.set(url,Math.max(Date.now()+60000,retryAt || 0));
        }
      }
    }
    if (validSaved && (!partial || saved.value.length > partial.elements.length)) {
      progress('cached');
      return {elements:saved.value,incomplete:true,savedAt:saved.savedAt,stale:true};
    }
    if (partial) return partial;
    throw new Error(failures.join(' / ') || 'Overpass servers are temporarily unavailable');
  },signal,value => !value.incomplete);
  checkAbort(signal);
  return result;
}

const same = (a,b) => a[0] === b[0] && a[1] === b[1];
const coordinates = geometry => Array.isArray(geometry)
  && geometry.every(point => Number.isFinite(point?.lon) && Number.isFinite(point?.lat))
  ? geometry.map(point => [point.lon,point.lat]) : [];
const closed = line => line.length >= 4 && same(line[0],line.at(-1));

function rings(segments) {
  const pending = segments.filter(line => line.length >= 2).map(line => [...line]);
  const result = [];
  while (pending.length) {
    let ring = pending.pop();
    while (!closed(ring)) {
      const end = ring.at(-1);
      const index = pending.findIndex(line => same(end,line[0]) || same(end,line.at(-1)));
      if (index === -1) break;
      const [next] = pending.splice(index,1);
      if (!same(end,next[0])) next.reverse();
      ring = ring.concat(next.slice(1));
    }
    if (closed(ring)) result.push(ring);
  }
  return result;
}

function contains(ring,[x,y]) {
  let inside = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b] = ring[i];
    const [c,d] = ring[j];
    if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) inside = !inside;
  }
  return inside;
}

export function geometryFor(element) {
  if (element.type === 'way') {
    const line = coordinates(element.geometry);
    return closed(line) ? {type:'Polygon',coordinates:[line]} : null;
  }
  const members = (element.members ?? []).filter(member => member.type === 'way');
  const outer = rings(members.filter(member => !member.role || member.role === 'outer').map(member => coordinates(member.geometry)));
  const inner = rings(members.filter(member => member.role === 'inner').map(member => coordinates(member.geometry)));
  if (!outer.length) return null;
  const polygons = outer.map(ring => [ring]);
  for (const hole of inner) polygons.find(([shell]) => contains(shell,hole[0]))?.push(hole);
  return polygons.length === 1 ? {type:'Polygon',coordinates:polygons[0]} : {type:'MultiPolygon',coordinates:polygons};
}

function boundsOf(points) {
  const bounds = [Infinity,Infinity,-Infinity,-Infinity];
  for (const [x,y] of points) {
    bounds[0] = Math.min(bounds[0],x); bounds[1] = Math.min(bounds[1],y);
    bounds[2] = Math.max(bounds[2],x); bounds[3] = Math.max(bounds[3],y);
  }
  return bounds;
}

function samplePoint(polygons,bounds) {
  const middle = [(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];
  if (polygons.some(([outer,...holes]) => contains(outer,middle) && !holes.some(hole => contains(hole,middle)))) {
    return [middle[1],middle[0]];
  }
  const [lon,lat] = polygons[0][0][0];
  return [lat,lon];
}

function nearBoundary(bounds,polygonPoints,contexts,threshold) {
  // A local metric projection for screen-scale proximity, not an inference
  // about hydrology, canopy cover or the surface material of a path.
  const scaleX = Math.cos((bounds[1]+bounds[3])/2*Math.PI/180)*111.195;
  const scaleY = 111.195;
  const dx = threshold/Math.max(scaleX,.1);
  const dy = threshold/scaleY;
  for (const {line,box} of contexts) {
    if (box[0]>bounds[2]+dx || box[2]<bounds[0]-dx || box[1]>bounds[3]+dy || box[3]<bounds[1]-dy) continue;
    for (let i=1;i<line.length;i++) {
      const [x,y] = line[i-1];
      const sx = (line[i][0]-x)*scaleX;
      const sy = (line[i][1]-y)*scaleY;
      const length = sx*sx+sy*sy || 1;
      for (const [px,py] of polygonPoints) {
        const ax=(px-x)*scaleX, ay=(py-y)*scaleY;
        const t=Math.max(0,Math.min(1,(ax*sx+ay*sy)/length));
        if (Math.hypot(ax-t*sx,ay-t*sy) <= threshold) return true;
      }
    }
  }
  return false;
}

const match = (text,pattern) => pattern.test(text);

export function evidenceFor(tags, kind, nearWater, nearTrack, nearDitch, {catalogFloodplain = false, nameHints = []} = {}) {
  const trees = [tags.species,tags.genus,tags.trees,tags['species:de']].filter(Boolean).join(' ');
  const broad = ['broadleaved','mixed'].includes(tags.leaf_type) || nameHints.includes('broad');
  const orchard = kind === 'orchard';
  const ash = match(trees,/fraxinus|esche|\bash\b/i) || nameHints.includes('ash');
  const oak = match(trees,/quercus|eiche|\boak\b/i) || nameHints.includes('oak');
  const birch = match(trees,/betula|birke|birch/i) || nameHints.includes('birch');
  const poplar = match(trees,/populus|pappel|poplar/i) || nameHints.includes('poplar');
  const cherry = match(trees,/prunus avium|kirsch|cherry/i) || nameHints.includes('cherry');
  const flood = kind === 'swamp' || tags.flood_prone === 'yes';
  const floodplain = catalogFloodplain || (kind === 'wood' && (nearWater || flood)) || kind === 'swamp';
  const existingEvidence = [orchard && (tags.orchard === 'meadow_orchard' ? ['orchardMeadow',4] : ['orchard',3]),
    broad && ['broad',2], ash && ['ash',3], nearWater && ['water',1], flood && ['flood',1]];
  const floodplainEvidence = floodplain ? [
    broad && ['broad',2], ash && ['ash',3], oak && ['oak',3], nearWater && ['water',1],
    catalogFloodplain ? ['floodplainMapped',1] : flood && ['flood',1],
  ] : null;
  return {
    yellow:floodplainEvidence ?? existingEvidence,
    yellowProfile:floodplain ? 'floodplain' : orchard ? 'orchard' : null,
    black:[birch && ['birch',4],nearTrack && ['track',2],kind === 'disturbed' && ['disturbed',3],
      tags.leaf_type === 'mixed' && ['mixed',1]],
    halfFree:[poplar && ['poplar',4],cherry && ['cherry',3],broad && ['broad',2],
      nearDitch && ['ditch',2],nearWater && ['water',1]],
  };
}

export function habitatIndex(evidence) {
  const notes = evidence.filter(Boolean);
  const index = notes.reduce((sum,[,points]) => sum+points,0);
  return {notes:notes.map(([reason]) => reason), index, grade:index>=6?'high':index>=3?'good':index?'conditional':'unknown'};
}

function habitatContext(elements) {
  const context = elements.filter(item => item.type === 'way' &&
    (item.tags?.waterway || item.tags?.natural === 'water' || item.tags?.highway))
    .map(({tags,geometry}) => {
      const line = coordinates(geometry);
      return {tags,line,box:boundsOf(line)};
    }).filter(item => item.line.length >= 2);
  const waters = context.filter(item => item.tags.waterway || item.tags.natural === 'water');
  const tracks = context.filter(item => ['track','path'].includes(item.tags.highway));
  const ditches = waters.filter(item => ['ditch','drain'].includes(item.tags.waterway));
  return {waters,tracks,ditches,count:context.length};
}

function rateArea(id,tags,geometry,point,{waters,tracks,ditches},catalogEvidence) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const points = polygons.flatMap(([outer]) => outer);
  const bounds = boundsOf(points);
  const sample = samplePoint(polygons,bounds);
  const kind = areaTags(tags);
  const evidence = evidenceFor(tags,kind,catalogEvidence?.nearWater || nearBoundary(bounds,points,waters,.25),
    nearBoundary(bounds,points,tracks,.08),catalogEvidence?.nearDitch || nearBoundary(bounds,points,ditches,.12),catalogEvidence);
  return {id,kind,yellowProfile:evidence.yellowProfile,tags,geometry,point:sample,
    km:distanceKm(point,sample), ratings:Object.fromEntries(habitatSpecies.map(species => [species,habitatIndex(evidence[species])]))};
}

export function processHabitats(elements, point) {
  const areas = elements.filter(item => areaTags(item.tags) && item.tags?.area !== 'no');
  const relations = areas.filter(item => item.type === 'relation').map(item => [item,geometryFor(item)]).filter(([,geo]) => geo);
  const represented = new Set(relations.flatMap(([item]) => (item.members ?? [])
    .filter(member => member.type === 'way' && member.role !== 'inner').map(member => areaTags(item.tags)+'/'+member.ref)));
  const evidenceContext = habitatContext(elements);
  const possible = [...relations,...areas.filter(item => item.type === 'way' && !represented.has(areaTags(item.tags)+'/'+item.id))
    .map(item => [item,geometryFor(item)]).filter(([,geo]) => geo)];
  return {
    items:possible.map(([item,geometry]) => rateArea(item.type+'/'+item.id,item.tags,geometry,point,evidenceContext))
      .sort((a,b) => a.km-b.km),
    incomplete:areas.length >= scanLimit || evidenceContext.count >= contextLimit || possible.length < areas.length-represented.size,
  };
}

function validCenter(item) {
  const {lat,lon} = item?.center ?? {};
  return ['way','relation'].includes(item?.type) && Number.isSafeInteger(item.id) && item.id > 0
    && areaTags(item.tags) && item.tags.area !== 'no'
    && Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;
}

// Only explicit stand names count as hints. A locality name or a name of a
// protected area elsewhere in the designation does not establish tree species.
const namedStand = /(?:^|[\s-])(erlen|eschen|eichen|birken|pappel|kirschen|buchen|laub)(?:wald|forst|bestand|hain)\b/gu;
const namedTree = {eschen:'ash',eichen:'oak',birken:'birch',pappel:'poplar',kirschen:'cherry'};

function catalogNameHints(tags) {
  const name = (tags['name:de'] ?? tags.name ?? '').toLowerCase().split(/\s+(?:im|am|an|bei|in|unter|oberhalb)\s+/)[0];
  const stands = [...name.matchAll(namedStand)];
  if (!stands.length || tags.leaf_type === 'needleleaved') return [];
  const hints = ['broadleaved','mixed'].includes(tags.leaf_type) ? [] : ['broad'];
  if (![tags.species,tags.genus,tags.trees,tags['species:de']].some(Boolean)) {
    hints.push(...new Set(stands.map(([,tree]) => namedTree[tree]).filter(Boolean)));
  }
  return hints;
}

export function rateCatalogArea(record,point,context = habitatContext([])) {
  const tags = {...record.tags};
  if (record.kind === 'orchard') {
    tags.landuse = 'orchard';
    tags.orchard = 'meadow_orchard';
  }
  if (record.kind === 'coniferMeadow' && !tags.leaf_type) tags.leaf_type = 'needleleaved';
  const nameHints = ['floodplain','potentialFloodplain'].includes(record.kind) ? catalogNameHints(tags) : [];
  const catalogFloodplain = record.kind === 'floodplain';
  const area = rateArea(record.id,tags,record.geometry,point,context,{
    catalogFloodplain,nameHints,
    nearWater:tags.water_nearby === 'yes',nearDitch:tags.ditch_nearby === 'yes',
  });
  const yellowProfile = record.kind === 'potentialFloodplain' ? 'floodplain' : area.yellowProfile;
  const catalogCode = catalogFloodplain ? record.tags.habitat_code ?? /-(91E0|91F0)$/.exec(record.id)?.[1] : undefined;
  return {...area,yellowProfile,catalogKind:record.kind,catalogSource:record.source,catalogCode,nameHints,
    catalog:true,memberIds:[]};
}

export async function findHabitats(point,radius,{signal,progress=()=>{},onResults=()=>{},catalogOnly=false,catalogUrl=[{url:services.habitatCatalogGermanyUrl},{url:services.habitatCatalogUrl},...services.habitatCatalogRegions]}={}) {
  checkAbort(signal);
  const items = new Map();
  const catalogOsmIds = new Set();
  let catalogVersion;
  if (catalogUrl) {
    try {
      progress('catalog');
      let result = await searchHabitatCatalog(catalogUrl,point,radius,{signal,allowPartial:true});
      if (result && services.habitatCatalogBirchUrl && Array.isArray(catalogUrl)) {
        try {
          const birch = await searchHabitatCatalog(services.habitatCatalogBirchUrl,point,radius,{signal,allowPartial:true});
          if (birch) {
            const merged = new Map(result.records.map(record => [record.id,record]));
            for (const record of birch.records) merged.set(record.id,record);
            result = {...result,records:[...merged.values()],version:result.version+' · '+birch.version};
          }
        } catch (error) {
          checkAbort(signal);
          console.warn('Birch catalog unavailable',error.message);
          result = {...result,partial:true};
        }
      }
      if (result) {
        const context = habitatContext([]);
        const catalogItems = result.records.map(record => rateCatalogArea(record,point,context));
        if (catalogOnly || !result.partial) return {items:catalogItems,incomplete:Boolean(result.partial),catalogVersion:result.version};
        catalogVersion = result.version;
        for (const item of catalogItems) {
          items.set(item.id,item);
          const match = /^catalog\/(?:orchard|otherOrchard)\/geofabrik-osm\/((?:way|relation)\/\d+)$/.exec(item.id);
          if (match) catalogOsmIds.add(match[1]);
        }
        onResults({items:catalogItems,incomplete:true,catalogVersion,catalogPartial:true});
      }
    } catch (error) {
      checkAbort(signal);
      console.warn('Habitat catalog unavailable',error.message);
    }
  }
  if (catalogOnly) return {items:[],incomplete:true,catalogUnavailable:true};
  const options = {signal,progress,hosts:[...endpoints],timeout:16000};
  let incomplete = Boolean(catalogVersion);
  let success = false;
  let oldestCache;
  const failures = [];
  const snapshot = () => ({items:[...items.values()],incomplete,...(oldestCache ? {oldestCache} : {}),
    ...(catalogVersion ? {catalogVersion,catalogPartial:true} : {})});
  for (const category of Object.keys(areaFilters)) {
    progress(category);
    try {
      const result = await loadOverpass(overpassQuery(point,radius,category),options,validCenter);
      success = true;
      if (result.stale) oldestCache = Math.min(oldestCache ?? Infinity,result.savedAt);
      incomplete ||= result.incomplete || result.elements.length >= areaLimit;
      for (const {type,id,tags,center} of result.elements) {
        const kind = areaTags(tags);
        const sample = [center.lat,center.lon];
        const evidence = evidenceFor(tags,kind,false,false,false);
        const ratings = Object.fromEntries(habitatSpecies.map(species => [species,habitatIndex(evidence[species])]));
        const key = type+'/'+id;
        if (catalogOsmIds.has(key)) continue;
        items.set(key,{id:key,kind,tags,point:sample,km:distanceKm(point,sample),
          yellowProfile:evidence.yellowProfile,ratings});
      }
    } catch (error) {
      checkAbort(signal);
      incomplete = true;
      failures.push(category+': '+error.message);
    }
    if (success) onResults(snapshot());
  }
  if (!success && !catalogVersion) throw new Error(failures.join(' / '));
  return snapshot();
}

function validOutline(geometry) {
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  return Array.isArray(polygons) && polygons.length > 0 && polygons.every(polygon =>
    Array.isArray(polygon) && polygon.length && polygon.every(ring =>
      Array.isArray(ring) && ring.every(position => Array.isArray(position) && position.length === 2
        && Number.isFinite(position[0]) && Math.abs(position[0]) <= 180
        && Number.isFinite(position[1]) && Math.abs(position[1]) <= 90) && closed(ring)));
}

const publicFootAccess = new Set(['yes','designated']);
const pedestrianWays = new Set(['footway','path','track','pedestrian']);

export function habitatNavigationTarget(item, ways = []) {
  const fallback = {point:item.point, publicWay:false};
  if (!item.geometry) return fallback;
  const candidates = [];
  for (const way of ways) {
    const tags = way?.tags;
    if (way?.type !== 'way' || !pedestrianWays.has(tags?.highway)
        || !publicFootAccess.has(tags.foot ?? tags.access)
        || (tags.access && !publicFootAccess.has(tags.access))
        || tags['access:conditional'] || tags['foot:conditional'] || tags.barrier) continue;
    for (const [lon,lat] of coordinates(way.geometry)) {
      const position = [lat,lon];
      if (!validCoordinates(position)) continue;
      const distance = distanceKm(position,item.point);
      candidates.push({position,distance});
    }
  }
  candidates.sort((a,b) => a.distance-b.distance);
  const candidate = candidates.find(({position}) => nearHabitatBoundary(item.geometry,position,.08));
  return candidate ? {point:candidate.position, publicWay:true} : fallback;
}

export async function cachedHabitatNavigationWays(item) {
  const match = /^(?:catalog\/[^/]+\/geofabrik-osm\/)?(way|relation)\/([1-9]\d*)$/.exec(item.id);
  if (!match) return [];
  const saved = await readHabitatCache('osm:'+contextQuery(match[1],match[2],'tracks'));
  return Array.isArray(saved?.value) ? saved.value : [];
}

export async function loadHabitatDetails(item, point, {signal,progress=()=>{},onOutline=()=>{},outlineOnly=false}={}) {
  const match = /^(way|relation)\/([1-9]\d*)$/.exec(item.id);
  if (!match) throw new Error('Invalid OSM area identifier');
  const [,type,id] = match;
  const options = {signal,progress,hosts:[...endpoints]};
  progress('outline');
  let geometry;
  let tags = item.tags;
  let memberIds = [];
  let incomplete = false;
  let oldestCache;
  try {
    const {elements:[area],incomplete:partialOutline,stale,savedAt} = await loadOverpass(
      `[out:json][timeout:8];${type}(${id});out geom;`, options,
      element => element?.type === type && element.id === Number(id) && areaTags(element.tags)
        && element.tags.area !== 'no' && geometryFor(element));
    if (!area) throw new Error('OSM area has no usable outline');
    geometry = geometryFor(area);
    tags = area.tags;
    memberIds = (area.members ?? []).filter(member => member.type === 'way' && member.role !== 'inner')
      .map(member => 'way/'+member.ref);
    incomplete = partialOutline;
    if (stale) oldestCache = savedAt;
  } catch {
    checkAbort(signal);
    progress('outlineFallback');
    const key = 'nominatim:'+item.id;
    const outline = await cached(key,24*60*60*1000,async () => {
      const saved = await readHabitatCache(key);
      if (validOutline(saved?.value) && Date.now()-saved.savedAt < 24*60*60*1000) return {geometry:saved.value};
      checkAbort(signal);
      try {
        const geometry = await lookupOutline(type,id,signal);
        if (!validOutline(geometry)) throw new Error('Nominatim returned no usable polygon for this OSM object');
        await writeHabitatCache(key,geometry);
        return {geometry};
      } catch (error) {
        checkAbort(signal);
        if (validOutline(saved?.value)) return {geometry:saved.value,staleAt:saved.savedAt};
        throw error;
      }
    },signal,value => !value.staleAt);
    geometry = outline.geometry;
    if (outline.staleAt) {
      oldestCache = outline.staleAt;
      incomplete = true;
    }
    checkAbort(signal);
  }
  const getArea = context => rateArea(item.id,tags,geometry,point,habitatContext(context));
  const outline = {...getArea([]),memberIds,oldestCache};
  if (outlineOnly) return outline;
  onOutline(outline);

  const context = new Map();
  for (const category of Object.keys(contextFilters)) {
    progress(category);
    try {
      const result = await loadOverpass(contextQuery(type,id,category),options,
        element => element?.type === 'way' && coordinates(element.geometry).length >= 2);
      incomplete ||= result.incomplete || result.elements.length >= contextLimit;
      if (result.stale) oldestCache = Math.min(oldestCache ?? Infinity,result.savedAt);
      for (const element of result.elements) context.set(element.id,element);
    } catch {
      checkAbort(signal);
      incomplete = true;
    }
  }
  return {...getArea([...context.values()]),memberIds,contextComplete:!incomplete,oldestCache};
}

export const floodplainSiteFields = ['ashOak','calcareous','moistDrained','openGround','denseGround'];
export const floodplainSeasonFields = ['closedCanopy','garlicBloom'];

export function floodplainSite(observations) {
  return Object.fromEntries(floodplainSiteFields
    .filter(key => typeof observations[key] === 'boolean').map(key => [key,observations[key]]));
}

export function floodplainSeason(observations) {
  if (floodplainSeasonFields.some(key => observations[key] === true)) return 'ending';
  if (floodplainSeasonFields.every(key => observations[key] === false)) return 'noEndSigns';
  return 'seasonUnknown';
}

export function recentHabitatWeather(weather) {
  const {daily} = weather ?? {};
  const days = daily?.time?.slice(-14,-7) ?? [];
  if (days.length !== 7) return null;
  const recent = key => daily[key]?.slice(-14,-7) ?? [];
  const complete = values => values.length === 7 && values.every(Number.isFinite);
  const mean = recent('temperature_2m_mean');
  const min = recent('temperature_2m_min');
  const [rain] = rainHistory(recent('precipitation_sum'),[7]);
  return {
    from:days[0], to:days.at(-1), rain:rain.total,
    mean:complete(mean) ? mean.reduce((sum,value) => sum+value,0)/7 : null,
    frostDays:complete(min) ? min.filter(value => value < 0).length : null,
  };
}

export function growthIndex(weather, phenology) {
  const {daily,hourly} = weather ?? {};
  const today = daily?.time?.at(-7);
  const noon = hourly?.time?.indexOf(today+'T12:00') ?? -1;
  const temp = hourly?.soil_temperature_6cm?.[noon];
  const moisture = hourly?.soil_moisture_0_to_1cm?.[noon];
  const rain = daily?.precipitation_sum?.slice(-14,-7) ?? [];
  const checks = [
    Number.isFinite(temp) ? ['warm',temp >= 6 && temp <= 18] : null,
    Number.isFinite(moisture) ? ['moist',moisture >= .15 && moisture <= .4] : null,
    rain.length === 7 && rain.every(Number.isFinite) ? ['rain',rain.reduce((a,b) => a+b,0)>=5] : null,
    ['pre','early','rising','main','late','end'].includes(phenology) ? ['season',['early','rising','main','late'].includes(phenology)] : null,
  ].filter(Boolean);
  return {index:checks.length >= 2 ? checks.filter(([,yes]) => yes).length : null, total:checks.length, checks,temp,moisture};
}
