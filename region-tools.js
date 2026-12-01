const base = new URL('./', import.meta.url);
let indexPromise, geoPromise;
export const loadRegions = () => indexPromise ??= fetch(new URL('regions.json',base)).then(r=>{if(!r.ok)throw Error('Regionsliste nicht verfügbar');return r.json()});
export const loadBoundaries = () => geoPromise ??= fetch(new URL('landschaften.geojson',base)).then(r=>{if(!r.ok)throw Error('Regionsgrenzen nicht verfügbar');return r.json()});
const normalize = s => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ß/g,'ss');
export async function searchRegions(q){const s=normalize(q.trim());return (await loadRegions()).filter(r=>normalize(r.name).includes(s)||normalize(r.group).includes(s)).sort((a,b)=>a.name.localeCompare(b.name,'de'));}
function inRing(x,y,r){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[c,d]=r[j];if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside;}
export async function regionsAt(lat,lon){if(!Number.isFinite(lat)||!Number.isFinite(lon))throw Error('Ungültige Koordinaten');return (await loadBoundaries()).features.filter(f=>{const [w,s,e,n]=f.bbox;return lon>=w&&lon<=e&&lat>=s&&lat<=n&&f.geometry.coordinates.some(p=>inRing(lon,lat,p[0])&&!p.slice(1).some(r=>inRing(lon,lat,r)));}).map(f=>f.properties);}
