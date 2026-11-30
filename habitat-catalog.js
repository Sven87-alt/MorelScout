import {distanceKm} from './observations.js';

const cellSize = .25;
const kinds = new Set(['orchard','otherOrchard','floodplain','potentialFloodplain','coniferMeadow','birchWoodland']);
const manifests = new Map();

function validBounds(bounds) {
  return Array.isArray(bounds) && bounds.length === 4 && bounds.every(Number.isFinite)
    && bounds[0] >= -180 && bounds[2] <= 180 && bounds[1] >= -90 && bounds[3] <= 90
    && bounds[0] < bounds[2] && bounds[1] < bounds[3];
}

function getBounds([lat,lon],radius) {
  const angular = radius/6371;
  const latDelta = angular*180/Math.PI;
  const longitudeRatio = Math.sin(angular)/Math.cos(lat*Math.PI/180);
  const lonDelta = Math.asin(Math.min(1,longitudeRatio))*180/Math.PI;
  return [lon-lonDelta,lat-latDelta,lon+lonDelta,lat+latDelta];
}

function containsBounds(outer,inner) {
  return outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
}

function polygons(geometry) {
  if (geometry?.type === 'Polygon') return [geometry.coordinates];
  return geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
}

function contains(point,ring) {
  const [x,y] = point;
  let inside = false;
  for (let i = 0, j = ring.length-1; i < ring.length; j = i++) {
    const [a,b] = ring[i];
    const [c,d] = ring[j];
    if ((b > y) !== (d > y) && x < (c-a)*(y-b)/(d-b)+a) inside = !inside;
  }
  return inside;
}

function withinRadius(geometry,[lat,lon],radius, boundaryOnly = false) {
  const scale = Math.cos(lat*Math.PI/180);
  for (const [outer,...holes] of polygons(geometry)) {
    if (!boundaryOnly && contains([lon,lat],outer) && !holes.some(ring => contains([lon,lat],ring))) return true;
    for (const ring of [outer,...holes]) {
      for (let i = 1; i < ring.length; i++) {
        const [x,y] = ring[i-1];
        const [x2,y2] = ring[i];
        const dx = (x2-x)*scale;
        const dy = y2-y;
        const length = dx*dx+dy*dy;
        const t = length ? Math.max(0,Math.min(1,((lon-x)*scale*dx+(lat-y)*dy)/length)) : 0;
        if (distanceKm([lat,lon],[y+(y2-y)*t,x+(x2-x)*t]) <= radius) return true;
      }
    }
  }
  return false;
}

export function nearHabitatBoundary(geometry, point, radius) {
  return withinRadius(geometry,point,radius,true);
}

async function readJson(url,signal,cache = 'no-cache') {
  const response = await fetch(url,{signal,cache});
  if (!response.ok) throw new Error('Habitat catalog HTTP '+response.status);
  return response.json();
}

export async function searchHabitatCatalog(url,point,radius,{signal,allowPartial = false,base = globalThis.location?.href} = {}) {
  if (!url) return null;
  if (Array.isArray(url)) {
    const bounds = getBounds(point,radius);
    const regions = url.filter(region => region.url && (!region.bounds || (bounds[0] <= region.bounds[2]
      && bounds[1] <= region.bounds[3] && bounds[2] >= region.bounds[0] && bounds[3] >= region.bounds[1])));
    const results = [];
    for (const region of regions) {
      try {
        const result = await searchHabitatCatalog(region.url,point,radius,{signal,allowPartial,base});
        if (result) {
          results.push(result);
          if (!result.partial) break;
        }
      } catch (error) {
        if (signal?.aborted) throw signal.reason;
        console.warn('Regional habitat catalog unavailable',error.message);
      }
    }
    if (!results.length) return null;
    const records = new Map();
    for (const result of results) {
      for (const record of result.records) {
        if (!records.has(record.id)) records.set(record.id,record);
      }
    }
    return {records:[...records.values()],version:results.map(result => result.version).join(' · '),
      ...(results.every(result => result.partial) ? {partial:true} : {})};
  }
  const manifestUrl = new URL(url,base);
  if (base && manifestUrl.origin !== new URL(base).origin) throw new Error('Habitat catalog must share the app origin');
  const metadata = manifests.get(manifestUrl.href) || await readJson(manifestUrl.href,signal);
  if (metadata.schema !== 1 || !validBounds(metadata.coverage) || !Array.isArray(metadata.tiles)
      || typeof metadata.version !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(metadata.version)
      || !metadata.sources || !Object.values(metadata.sources).every(source =>
        typeof source.attribution === 'string' && typeof source.license === 'string'
        && typeof source.date === 'string' && /^https:\/\//.test(source.url))) throw new Error('Invalid habitat catalog manifest');
  manifests.set(manifestUrl.href,metadata);
  const bounds = getBounds(point,radius);
  const coverage = metadata.coverage;
  let complete = containsBounds(coverage,bounds);
  if (!complete && (!allowPartial || bounds[0] > coverage[2] || bounds[1] > coverage[3]
      || bounds[2] < coverage[0] || bounds[3] < coverage[1])) return null;
  if (metadata.footprint) {
    const [lat,lon] = point;
    const inside = polygons(metadata.footprint).some(([outer,...holes]) =>
      contains([lon,lat],outer) && !holes.some(ring => contains([lon,lat],ring)));
    const touchesBoundary = withinRadius(metadata.footprint,point,radius,true);
    if (!inside && !touchesBoundary) return null;
    complete &&= inside && !touchesBoundary;
    if (!complete && !allowPartial) return null;
  }
  const tiles = new Set(metadata.tiles);
  const records = new Map();
  for (let x = Math.floor(bounds[0]/cellSize); x <= Math.floor(bounds[2]/cellSize); x++) {
    for (let y = Math.floor(bounds[1]/cellSize); y <= Math.floor(bounds[3]/cellSize); y++) {
      const key = x+'_'+y;
      if (!tiles.has(key)) continue;
      const tile = await readJson(new URL(metadata.version+'/'+key+'.json',manifestUrl).href,signal,'force-cache');
      if (!Array.isArray(tile)) throw new Error('Invalid habitat catalog tile');
      for (const record of tile) {
        if (records.has(record.id)) continue;
        if (!kinds.has(record.kind) || typeof record.id !== 'string' || !record.tags
            || !Object.hasOwn(metadata.sources,record.source) || !polygons(record.geometry).length) {
          throw new Error('Invalid habitat catalog record');
        }
        if (withinRadius(record.geometry,point,radius)) {
          records.set(record.id,{...record,source:metadata.sources[record.source]});
        }
      }
    }
  }
  return {records:[...records.values()],version:metadata.version,...(!complete ? {partial:true} : {})};
}
