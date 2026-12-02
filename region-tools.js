import {bfnLandscapesApproved} from './release-rights.js';
const base = new URL('./', import.meta.url);
let indexPromise, geoPromise;
async function loadRegionList(file) {
  const response = await fetch(new URL(file+'?v=20261201-2',base),{cache:'no-cache'});
  if (!response.ok) throw Error('Regionsliste nicht verfügbar: '+file);
  return response.json();
}

export const loadRegions = () => indexPromise ??= Promise.all([
  bfnLandscapesApproved ? loadRegionList('regions.json') : [],
  loadRegionList('gn250-regionen.json'),
]).then(([bfn,gn]) => {
  const seen = new Set(bfn.map(row => normalize(row.name)));
  return [...bfn,...gn.filter(row => !seen.has(normalize(row.name))).map(row => ({...row,group:row.category}))]
    .sort((a,b) => a.name.localeCompare(b.name,'de'));
}).catch(error => { indexPromise = undefined; throw error; });

export const loadBoundaries = () => !bfnLandscapesApproved ? Promise.resolve({features:[]}) :
  (geoPromise ??= fetch(new URL('landschaften.geojson',base)).then(response => {
    if (!response.ok) throw Error('Regionsgrenzen nicht verfügbar');
    return response.json();
  }).then(data => {
    if (!Array.isArray(data.features) || !data.features.length) throw Error('Ungültige Regionsgrenzen');
    return data;
  }).catch(error => { geoPromise = undefined; throw error; }));
const normalize = s => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ß/g,'ss');
export async function searchRegions(q){const s=normalize(q.trim());return (await loadRegions()).filter(r=>normalize(r.name).includes(s)||normalize(r.group).includes(s)).sort((a,b)=>a.name.localeCompare(b.name,'de'));}
function inRing(x,y,r){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[c,d]=r[j];if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside;}
export async function regionsAt(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon))throw Error('Ungültige Koordinaten');return (await loadBoundaries()).features.filter(f=>{if(!f.geometry||!['Polygon','MultiPolygon'].includes(f.geometry.type))return false;const [w,s,e,n]=f.bbox||[-180,-90,180,90];return lon>=w&&lon<=e&&lat>=s&&lat<=n&&(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).some(p=>inRing(lon,lat,p[0])&&!p.slice(1).some(r=>inRing(lon,lat,r)));}).map(f=>f.properties);}

let placesPromise;
export function loadPlaces(){return placesPromise ??= fetch(new URL('gn250-orte.json',base)).then(r=>{if(!r.ok)throw Error('Ortsdaten nicht verfügbar');return r.json();}).catch(e=>{placesPromise=undefined;throw e;});}
function distanceKm(lat,lon,y,x){const rad=Math.PI/180;const a=Math.sin((y-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((x-lon)*rad/2)**2;return 6371*2*Math.asin(Math.sqrt(Math.min(1,a)));}
export async function nearestPlace(lat,lon){const rows=await loadPlaces();let best=null,d=Infinity;for(const row of rows){if(!Array.isArray(row)||!Number.isFinite(row[4])||!Number.isFinite(row[5]))continue;const km=distanceKm(lat,lon,row[4],row[5]);if(km<d){best=row;d=km;}}return best?{name:best[0],municipality:best[1],district:best[2],state:best[3],lat:best[4],lon:best[5],distance:d}:null;}
export async function resolveRegion(lat,lon){const direct=await regionsAt(lat,lon).catch(()=>[]);if(direct.length)return {...direct[0],method:'boundary'};const place=await nearestPlace(lat,lon).catch(()=>null);if(!place||place.distance>5)return null;const nearby=await regionsAt(place.lat,place.lon).catch(()=>[]);return nearby.length?{...nearby[0],method:'place',place:place.name}:null;}
