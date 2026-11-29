import {distanceKm} from './observations.js';
import {request, soilAt, terrainAt, weatherAt} from './radar.js';

export const habitatSpecies = ['yellow','black','halfFree'];
export const habitatColors = {high:'#145333', good:'#73aa47', conditional:'#d3a021', unknown:'#727b82'};
const endpoints = ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'];
const scanLimit = 650;
const contextLimit = 500;
const cache = new Map();

function cached(key, lifetime, load, signal) {
  const hit = cache.get(key);
  if (hit && !hit.signal?.aborted && hit.expiry > Date.now()) return hit.result;
  if (cache.size >= 80) cache.delete(cache.keys().next().value);
  const result = load().catch(error => {
    if (cache.get(key)?.result === result) cache.delete(key);
    throw error;
  });
  cache.set(key,{expiry:Date.now()+lifetime,result,signal});
  return result;
}

function areaTags(tags = {}) {
  return tags.landuse === 'orchard' ? 'orchard'
    : tags.landuse === 'forest' || tags.natural === 'wood' ? 'wood'
    : tags.natural === 'wetland' && tags.wetland === 'swamp' ? 'swamp'
    : tags.landuse === 'clearcut' || tags.man_made === 'clearcut' ? 'disturbed' : null;
}

export function overpassQuery(point, radius) {
  const around = `(around:${radius*1000},${point[0].toFixed(5)},${point[1].toFixed(5)})`;
  const filters = [
    '["landuse"="orchard"]','["landuse"="forest"]','["natural"="wood"]',
    '["natural"="wetland"]["wetland"="swamp"]','["landuse"="clearcut"]','["man_made"="clearcut"]',
  ];
  const area = filters.map(filter => `way${filter}${around};relation["type"="multipolygon"]${filter}${around};`).join('');
  const context = ['["natural"="water"]','["waterway"~"^(river|stream|ditch|drain)$"]',
    '["highway"~"^(track|path)$"]'].map(filter => `way${filter}${around};`).join('');
  return `[out:json][timeout:25];(${area});out geom ${scanLimit};(${context});out geom ${contextLimit};`;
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

export function evidenceFor(tags, kind, nearWater, nearTrack, nearDitch) {
  const trees = [tags.species,tags.genus,tags.trees,tags['species:de']].filter(Boolean).join(' ');
  const broad = ['broadleaved','mixed'].includes(tags.leaf_type);
  const orchard = kind === 'orchard';
  const ash = match(trees,/fraxinus|esche|\bash\b/i);
  const oak = match(trees,/quercus|eiche|\boak\b/i);
  const birch = match(trees,/betula|birke|birch/i);
  const poplar = match(trees,/populus|pappel|poplar/i);
  const cherry = match(trees,/prunus avium|kirsch|cherry/i);
  const flood = kind === 'swamp' || tags.flood_prone === 'yes';
  const floodplain = (kind === 'wood' && (nearWater || flood)) || kind === 'swamp';
  const existingEvidence = [orchard && (tags.orchard === 'meadow_orchard' ? ['orchardMeadow',4] : ['orchard',3]),
    broad && ['broad',2], ash && ['ash',3], nearWater && ['water',1], flood && ['flood',1]];
  const floodplainEvidence = floodplain ? [
    broad && ['broad',2], ash && ['ash',3], oak && ['oak',3], nearWater && ['water',1], flood && ['flood',1],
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

export function processHabitats(elements, point) {
  const areas = elements.filter(item => areaTags(item.tags) && item.tags?.area !== 'no');
  const relations = areas.filter(item => item.type === 'relation').map(item => [item,geometryFor(item)]).filter(([,geo]) => geo);
  const represented = new Set(relations.flatMap(([item]) => (item.members ?? [])
    .filter(member => member.type === 'way' && member.role !== 'inner').map(member => areaTags(item.tags)+'/'+member.ref)));
  const context = elements.filter(item => item.type === 'way' &&
    (item.tags?.waterway || item.tags?.natural === 'water' || item.tags?.highway))
    .map(({tags,geometry}) => {
      const line = coordinates(geometry);
      return {tags,line,box:boundsOf(line)};
    }).filter(item => item.line.length >= 2);
  const waters = context.filter(item => item.tags.waterway || item.tags.natural === 'water');
  const tracks = context.filter(item => ['track','path'].includes(item.tags.highway));
  const ditches = waters.filter(item => ['ditch','drain'].includes(item.tags.waterway));
  const possible = [...relations,...areas.filter(item => item.type === 'way' && !represented.has(areaTags(item.tags)+'/'+item.id))
    .map(item => [item,geometryFor(item)]).filter(([,geo]) => geo)];
  return {
    items:possible.map(([item,geometry]) => {
      const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
      const points = polygons.flatMap(([outer]) => outer);
      const bounds = boundsOf(points);
      const sample = samplePoint(polygons,bounds);
      const kind = areaTags(item.tags);
      const evidence = evidenceFor(item.tags,kind,nearBoundary(bounds,points,waters,.25),
        nearBoundary(bounds,points,tracks,.08),nearBoundary(bounds,points,ditches,.12));
      return {id:item.type+'/'+item.id,kind,yellowProfile:evidence.yellowProfile,tags:item.tags,geometry,point:sample,
        km:distanceKm(point,sample), ratings:Object.fromEntries(habitatSpecies.map(species => [species,habitatIndex(evidence[species])]))};
    }).sort((a,b) => a.km-b.km),
    incomplete:areas.length >= scanLimit || context.length >= contextLimit || possible.length < areas.length-represented.size,
  };
}

export async function findHabitats(point,radius,{signal,progress=()=>{}}={}) {
  const query = overpassQuery(point,radius);
  const key = 'osm:'+query;
  return cached(key,20*60*1000,async () => {
    let partial;
    let failure;
    for (const [index,url] of endpoints.entries()) {
      if (signal?.aborted) throw new DOMException('Search cancelled','AbortError');
      progress(index);
      try {
        const data = await request(url,{
          method:'POST',body:new URLSearchParams({data:query}),signal,timeout:28000,
        });
        if (signal?.aborted) throw new DOMException('Search cancelled','AbortError');
        if (!Array.isArray(data.elements)) throw new Error('Invalid Overpass response');
        const result = processHabitats(data.elements,point);
        if (!data.remark) {
          if (result.items.length || !partial) return result;
          continue;
        }
        if (result.items.length && (!partial || result.items.length > partial.items.length)) {
          partial = {...result,incomplete:true};
        }
        failure = new Error('Incomplete Overpass response');
      } catch (error) {
        if (signal?.aborted) throw new DOMException('Search cancelled','AbortError');
        failure = error;
      }
    }
    if (partial) return partial;
    throw failure;
  },signal);
}

export async function areaEnvironment(point) {
  const key = point.map(value => value.toFixed(3)).join(',');
  const providers = [
    cached('weather:'+key,30*60*1000,() => weatherAt(point)),
    cached('terrain:'+key,24*60*60*1000,() => terrainAt(point)),
    cached('soil:'+key,24*60*60*1000,() => soilAt(point)),
  ];
  const results = await Promise.allSettled(providers);
  return results.map(result => result.status === 'fulfilled' ? result.value : null);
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
