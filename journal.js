import {observationData, visitOutcome} from './observations.js';
import {t} from './i18n.js';

const key = 'morelscout.journal.v1';
const allowedPhoto = /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i;

function normalizeEnvironment(value){
 if(!value||value.source!=='open-meteo')return null;
 const result={source:'open-meteo',date:String(value.date||''),modelled:true};
 for(const k of ['air','soil','moisture','rain7','rain14','rain30','elevation'])if(Number.isFinite(value[k]))result[k]=value[k];
 return result;
}
export async function fetchFindEnvironment(entry){
 const date=entry.date, today=new Date().toISOString().slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today)return null;
 const start=new Date(date+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-29);
 const recent=(Date.parse(today)-Date.parse(date))/86400000<6;
 const url=new URL(recent?'https://api.open-meteo.com/v1/forecast':'https://archive-api.open-meteo.com/v1/archive');
 url.search=new URLSearchParams({latitude:entry.lat.toFixed(2),longitude:entry.lon.toFixed(2),start_date:start.toISOString().slice(0,10),end_date:date,timezone:'auto',daily:'temperature_2m_mean,precipitation_sum',hourly:recent?'soil_temperature_0cm,soil_moisture_0_to_1cm':'soil_temperature_0_to_7cm,soil_moisture_0_to_7cm'});
 const response=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('Weather HTTP '+response.status);
 const data=await response.json(),d=data.daily,h=data.hourly;
 const avg=values=>values.length&&values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0)/values.length:null;
 const hours=(h?.time||[]).map((v,i)=>v.startsWith(date+'T')?i:-1).filter(i=>i>=0);
 const rain=n=>{const values=d?.precipitation_sum?.slice(-n)||[];return values.length===n&&values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null;};
 return normalizeEnvironment({source:'open-meteo',date,air:d?.temperature_2m_mean?.at(-1),soil:avg(hours.map(i=>(h.soil_temperature_0cm||h.soil_temperature_0_to_7cm||[])[i])),moisture:avg(hours.map(i=>(h.soil_moisture_0_to_1cm||h.soil_moisture_0_to_7cm||[])[i])),rain7:rain(7),rain14:rain(14),rain30:rain(30),elevation:data.elevation});
}
export function normalizeLocationEvidence(value){
 const source=['gps','map','manual'].includes(value?.source)?value.source:'unknown';
 return {source,accuracy:source==='gps'&&Number.isFinite(value?.accuracy)&&value.accuracy>=0?value.accuracy:null,capturedAt:typeof value?.capturedAt==='string'?value.capturedAt:null,changed:Boolean(value?.changed)};
}
export function findLocationQuality(entry,entries=[]){
 const e=normalizeLocationEvidence(entry.locationEvidence),flags=[];
 const duplicate=entries.some(x=>x.id!==entry.id&&x.date===entry.date&&x.kind===entry.kind&&Math.hypot((x.lat-entry.lat)*111000,(x.lon-entry.lon)*111000*Math.cos(entry.lat*Math.PI/180))<30);
 if(duplicate)flags.push('possibleDuplicate');
 if(e.changed)flags.push('locationChanged');
 if(e.source==='gps'&&(!e.capturedAt||e.capturedAt.slice(0,10)!==entry.date))flags.push('historicalGps');
 if(e.source==='gps'&&(e.accuracy===null||e.accuracy>100))flags.push('lowAccuracy');
 let weight=e.source==='gps'&&e.accuracy!==null&&e.accuracy<=50&&!flags.includes('historicalGps')?(entry.photos?.length?0.8:0.6):e.source==='map'?(entry.photos?.length?0.5:0.3):0.2;
 if(flags.length)weight=Math.min(weight,0.2);
 return {weight,flags};
}
function normalize(entry) {
  if (!entry || !Number.isFinite(entry.lat) || !Number.isFinite(entry.lon)
    || Math.abs(entry.lat) > 90 || Math.abs(entry.lon) > 180 || typeof entry.kind !== 'string') {
    throw new Error('Invalid find data');
  }
  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : crypto.randomUUID(),
    lat:entry.lat, lon:entry.lon, kind:entry.kind,
    outcome:visitOutcome(entry), observation:observationData(entry.observation),
    environment:normalizeEnvironment(entry.environment),
    locationEvidence:normalizeLocationEvidence(entry.locationEvidence),
    date:typeof entry.date === 'string' ? entry.date : '',
    count:Number.isFinite(entry.count) ? Math.max(0, Math.floor(entry.count)) : 0,
    habitat:String(entry.habitat ?? ''), plants:String(entry.plants ?? ''), notes:String(entry.notes ?? ''),
    ...(typeof entry.communityOwner === 'string' ? {communityOwner:entry.communityOwner} : {}),
    visibility:['exact','approximate'].includes(entry.visibility) ? entry.visibility : 'private',
    photos:Array.isArray(entry.photos) ? entry.photos.filter(photo => typeof photo === 'string' && allowedPhoto.test(photo)) : [],
  };
}

function accountJournalKey(userId) {
  if (!userId) throw new Error('Journal requires an account');
  return key + '.account.' + encodeURIComponent(userId);
}

function deletionKey(userId) {
  return accountJournalKey(userId)+'.deleted';
}

export function journalDeletions(userId) {
  return new Set(JSON.parse(localStorage.getItem(deletionKey(userId)) || '[]'));
}

export function rememberJournalDeletions(userId, ids) {
  const deleted = journalDeletions(userId);
  const before = deleted.size;
  for (const id of ids) deleted.add(id);
  if (deleted.size !== before) localStorage.setItem(deletionKey(userId), JSON.stringify([...deleted]));
  return deleted;
}

export function mergeJournalSync(remote, pending, deleted) {
  const merged = new Map(remote.filter(row=>!row.deleted && !deleted.has(row.entry_id)).map(row=>[row.entry_id,row.payload]));
  for (const row of Object.values(pending)) {
    if (row.deleted || deleted.has(row.entry_id)) merged.delete(row.entry_id);
    else merged.set(row.entry_id,row.payload);
  }
  return [...merged.values()];
}

export function readEntries(userId) {
  const current = localStorage.getItem(accountJournalKey(userId));
  const deleted = journalDeletions(userId);
  if (current !== null) return JSON.parse(current).filter(entry=>!deleted.has(entry.id)).map(normalize);

  // Only previously linked records provide evidence of account ownership.
  const legacyKeys = localStorage.getItem(key) === null ? ['mr03', 'morchelradar-findings-v1'] : [key];
  return legacyKeys.flatMap(name => {
    try {
      const records = JSON.parse(localStorage.getItem(name) || '[]');
      return Array.isArray(records) ? records.flatMap(record => {
        if (record?.communityOwner !== userId || deleted.has(record.id)) return [];
        try { return [normalize(record)]; } catch { return []; }
      }) : [];
    } catch { return []; }
  });
}

export function writeEntries(userId, entries) {
  localStorage.setItem(accountJournalKey(userId), JSON.stringify(entries));
}

export function filterJournalVisits(entries, {kind, year, month} = {}) {
  const finds = [];
  const unsuccessful = [];
  const matching = entries.filter(entry =>
    (!kind || entry.kind === kind) &&
    (!year || entry.date.slice(0, 4) === year) &&
    (!month || entry.date.slice(5, 7) === month)
  ).sort((a, b) => b.date.localeCompare(a.date));
  for (const entry of matching) {
    const outcome = visitOutcome(entry);
    if (outcome === 'found') finds.push(entry);
    if (outcome === 'none') unsuccessful.push(entry);
  }
  return {finds, unsuccessful};
}

export function mergeEntries(current, backup) {
  const raw = Array.isArray(backup) ? backup : backup?.version === 1 && backup.entries;
  if (!Array.isArray(raw)) throw new Error('Unknown backup format');
  const merged = new Map(current.map(entry => [entry.id, entry]));
  raw.map(normalize).forEach(entry => merged.set(entry.id, entry));
  return [...merged.values()];
}

export async function readPhotos(files) {
  const list = Array.from(files);
  if (list.length > 4 || list.some(file => !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 750000)) {
    throw new Error(t('journal.photoLimits'));
  }
  return Promise.all(list.map(file => new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => allowedPhoto.test(reader.result) ? resolve(reader.result) : reject(new Error(t('journal.photoInvalid')));
    reader.onerror = () => reject(new Error(t('journal.photoReadFailed')));
    reader.readAsDataURL(file);
  })));
}
