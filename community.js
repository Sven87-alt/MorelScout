import {distanceKm} from './observations.js';
import {services} from './config.js';

export const communitySpecies = Object.freeze({
  habitat:{label:'Gemeldetes Habitat',color:'#a879cf',names:['habitat']},
  cup:{label:'public.confirmedCup',color:'#875c38',names:['cup','morchelbecherling','morchelbecherlinge','aderiger morchelbecherling','disciotis venosa','veined cup fungus']},
  yellow:{label:'species.yellowMorel.name', color:'#ef2020', names:['yellow','seisemorchel','speisemorchel','speisemorchel-gruppe','yellow morel','yellow morel group','morchella esculenta agg.']},
  black:{label:'species.blackMorel.name', color:'#245ce5', names:['black','spitzmorchel','spitzmorchel-gruppe','black morel','black morel group','morchella sect. distantes']},
  thimbleCap:{label:'species.thimbleCap.name',color:'#f4b52e',names:['thimblecap','böhmische verpel','böhmische verpel (verpa bohemica)','verpa bohemica','wrinkled thimble-cap']},
  thimbleConica:{label:'species.thimbleConica.name',color:'#e05ac7',names:['thimbleconica','fingerhutverpel','fingerhut-verpel','fingerhut verpel','verpa conica','thimble morel']},
  halfFree:{label:'kind.halfFree', color:'#20c83a', names:['halffree','käppchenmorchel','half-free morel','morchella semilibera']},
});

export function speciesForName(name) {
  const key = name.trim().toLowerCase();
  return Object.keys(communitySpecies).find(code => communitySpecies[code].names.includes(key));
}

export const communityEnabled = Boolean(services.supabaseUrl && services.supabasePublishableKey);

function grid(value, limit) {
  return Math.max(-limit, Math.min(limit - 1, Math.floor(value * 10)));
}

export function communityCell(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new RangeError('Invalid coordinates');
  }
  return {grid_lat:grid(lat,900),grid_lon:grid(lon,1800)};
}

export function cellCenter(lat, lon) {
  return [(lat + .5) / 10,(lon + .5) / 10];
}

export function communityBounds(bounds) {
  const normalizeLon = lon => ((lon + 180) % 360 + 360) % 360 - 180;
  const west = bounds.getWest();
  const east = bounds.getEast();
  return {
    min_lat:grid(bounds.getSouth(),900), max_lat:grid(bounds.getNorth(),900),
    min_lon:east-west >= 360 ? -1800 : grid(normalizeLon(west),1800),
    max_lon:east-west >= 360 ? 1799 : grid(normalizeLon(east),1800),
  };
}

// A stable, purpose-specific UUID for this account's private reference. The
// original journal ID is never sent to the API, including IDs from old backups.
export async function reportReference(entryId, userId) {
  const input = new TextEncoder().encode(JSON.stringify([userId,entryId]));
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', input)).slice(0,16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes,value => value.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export async function api(path, options = {}) {
  const {body,token} = options;
  const url = new URL(path,services.supabaseUrl);
  const headers = {apikey:services.supabasePublishableKey,'Content-Type':'application/json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(url,{
    method:'POST', headers, body:JSON.stringify(body ?? {}), cache:'no-store',
    signal:AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error('Community service: ' + response.status);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function signIn(email, password) {
  const session = await api('/auth/v1/token?grant_type=password',{body:{email,password}});
  if (!session?.access_token || !session.user?.id) throw new Error('Missing authenticated session');
  return {token:session.access_token,userId:session.user.id};
}

export const getReports = token => api('/rest/v1/rpc/my_community_reports',{token});
export const getCommunity = bounds => api('/rest/v1/rpc/community_feed',{body:communityBounds(bounds)});
export function summarizePublicFinds(rows, point, radius) {
  const cellsByYear = new Map(), seen = new Set();
  for (const {cell_lat:lat,cell_lon:lon,species_code:species,region} of rows) {
    if (!Number.isInteger(lat) || lat < -900 || lat >= 900
        || !Number.isInteger(lon) || lon < -1800 || lon >= 1800
        || !['yellow','black','halfFree'].includes(species) || !/^\d{4}$/.test(region)) continue;
    if (distanceKm(point,cellCenter(lat,lon)) > radius) continue;
    const key = [lat,lon,species,region].join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    cellsByYear.set(region,(cellsByYear.get(region) ?? 0)+1);
  }
  return {years:[...cellsByYear].sort(([a],[b]) => b.localeCompare(a)),limited:rows.length >= 200};
}

export async function publicFindAnalysis(point, radius) {
  const [lat,lon] = point;
  const delta = radius / 110;
  const latitudeLimit = Math.abs(lat) + delta;
  const longitudeDelta = latitudeLimit >= 90 ? 180 : Math.min(180,delta / Math.cos(latitudeLimit * Math.PI/180));
  const rows = await getCommunity({
    getSouth:() => lat-delta, getNorth:() => lat+delta,
    getWest:() => lon-longitudeDelta, getEast:() => lon+longitudeDelta,
  });
  return summarizePublicFinds(rows,point,radius);
}

export function publishReport(token, reference, species, lat, lon, date) {
  if (!Object.hasOwn(communitySpecies,species)) throw new TypeError('Unknown community species');
  return api('/rest/v1/rpc/publish_community_report',{token,body:{
    report_ref:reference, species_id:species, find_date:date, ...communityCell(lat,lon),
  }});
}
export const withdrawReport = (token,reference) => api('/rest/v1/rpc/withdraw_community_report',{token,body:{report_ref:reference}});
