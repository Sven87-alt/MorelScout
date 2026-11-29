import {observationData, visitOutcome} from './observations.js';
import {t} from './i18n.js';

const key = 'morelscout.journal.v1';
const allowedPhoto = /^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i;

function normalize(entry) {
  if (!entry || !Number.isFinite(entry.lat) || !Number.isFinite(entry.lon)
    || Math.abs(entry.lat) > 90 || Math.abs(entry.lon) > 180 || typeof entry.kind !== 'string') {
    throw new Error('Invalid find data');
  }
  return {
    id: typeof entry.id === 'string' && entry.id ? entry.id : crypto.randomUUID(),
    lat:entry.lat, lon:entry.lon, kind:entry.kind,
    outcome:visitOutcome(entry), observation:observationData(entry.observation),
    date:typeof entry.date === 'string' ? entry.date : '',
    count:Number.isFinite(entry.count) ? Math.max(0, Math.floor(entry.count)) : 0,
    habitat:String(entry.habitat ?? ''), plants:String(entry.plants ?? ''), notes:String(entry.notes ?? ''),
    ...(typeof entry.communityOwner === 'string' ? {communityOwner:entry.communityOwner} : {}),
    visibility:['exact','approximate'].includes(entry.visibility) ? entry.visibility : 'private',
    photos:Array.isArray(entry.photos) ? entry.photos.filter(photo => typeof photo === 'string' && allowedPhoto.test(photo)) : [],
  };
}

export function readEntries() {
  const current = localStorage.getItem(key);
  if (current !== null) return JSON.parse(current).map(normalize);
  const legacy = ['mr03', 'morchelradar-findings-v1'].flatMap(name => {
    try {
      const records = JSON.parse(localStorage.getItem(name) || '[]');
      return Array.isArray(records) ? records.flatMap(record => {
        try { return [normalize(record)]; } catch { return []; }
      }) : [];
    } catch { return []; }
  });
  if (legacy.length) {
    try { writeEntries(legacy); } catch { /* Existing records remain available under the legacy key. */ }
  }
  return legacy;
}

export function writeEntries(entries) {
  localStorage.setItem(key, JSON.stringify(entries));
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
