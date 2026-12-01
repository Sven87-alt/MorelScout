export const outcomes = ['found','none','partial','uncertain','unvisited'];
export const phases = {
  cupFungi:'pre', sloeBloom:'early', stoneBloom:'rising', pearBloom:'late',
  appleStart:'main', appleFull:'late', garlicBloom:'late', dandelionFade:'late',
  appleEnd:'end', ashLeaves:'end',
};
export const regions = ['kraichgau','other'];

export const observationFields = {
  soilType:'text',
  aspect:['N','NE','E','SE','S','SW','W','NW','flat'],
  trees:'text',
  time:'time',
  region:regions,
  event:Object.keys(phases),
  confidence:['low','medium','high'],
  color:['gray','brown','yellow','other'],
  development:['young','mature','old'],
  condition:'text',
  sizeCm:'number',
  weightG:'number',
  weightType:['estimated','measured'],
  moisture:['dry','moist','wet'],
  vegetation:'text',
  boar:['none','fresh','old','mixed'],
  disturbedPercent:'number',
  arum:['yes','no'],
  grazing:'text',
  mowing:'text',
  soilDisturbance:'text',
  searchMinutes:'number',
  areaM2:'number',
  disposition:['left','collected','mixed'],
  gpsAccuracy:'number',
  elevation:'elevation',
};

function dateValue(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? +date : NaN;
}

export function observationData(input) {
  return Object.fromEntries(Object.entries(observationFields).flatMap(([key,type]) => {
    const value = input?.[key];
    if (value == null || value === '') return [];
    if(key==='event'){const values=(Array.isArray(value)?value:String(value).split(';')).filter(v=>Object.hasOwn(phases,v));return values.length?[[key,[...new Set(values)].join(';')]]:[];}
    if (Array.isArray(type)) return type.includes(value) ? [[key,value]] : [];
    if (type === 'number' || type === 'elevation') {
      const number = typeof value === 'string' && value.trim() ? Number(value) : value;
      const max = key === 'disturbedPercent' ? 100 : Infinity;
      const min = type === 'elevation' ? -Infinity : 0;
      return Number.isFinite(number) && number >= min && number <= max ? [[key,number]] : [];
    }
    if (type === 'time') return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? [[key,value]] : [];
    return typeof value === 'string' ? [[key,value.trim()]] : [];
  }));
}

export function visitOutcome(entry) {
  if (outcomes.includes(entry.outcome)) return entry.outcome;
  if (entry.count === 0 && ['Kein Fund','No find'].includes(entry.kind)) return 'none';
  return entry.count > 0 ? 'found' : 'uncertain';
}

export function distanceKm([lat, lon], [otherLat, otherLon]) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat - otherLat) * rad / 2) ** 2
    + Math.cos(lat * rad) * Math.cos(otherLat * rad) * Math.sin((lon - otherLon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function summarizeVisits(entries, point, radius) {
  const counts = Object.fromEntries(outcomes.map(outcome => [outcome,0]));
  const years = {};
  for (const entry of entries) {
    if (distanceKm(point, [entry.lat,entry.lon]) > radius) continue;
    const outcome = visitOutcome(entry);
    counts[outcome]++;
    if (Number.isFinite(dateValue(entry.date))) {
      const year = entry.date.slice(0,4);
      years[year] ??= Object.fromEntries(outcomes.map(state => [state,0]));
      years[year][outcome]++;
    }
  }
  return {counts, years};
}

export const phenologyMaxAge = 21;

export function seasonPhase(entries, region, today, point, radius) {
  if (region !== 'kraichgau') return {phase:'unknown', reason:'region'};
  const latest = entries.filter(entry => {
    const data = entry.observation;
    const age = dateValue(today) - dateValue(entry.date);
    return data?.region === region && String(data.event??'').split(';').some(v=>Object.hasOwn(phases,v)) && age >= 0
      && distanceKm(point, [entry.lat,entry.lon]) <= radius;
  }).sort((a,b) => b.date.localeCompare(a.date));
  if (!latest.length) return {phase:'unknown', reason:'missing'};
  const [sample] = latest;
  const age = (dateValue(today) - dateValue(sample.date)) / 86400000;
  if (age > phenologyMaxAge) return {phase:'unknown', reason:'stale', sample};
  const sameDay = latest.filter(entry => entry.date === sample.date);
  const candidates=new Set(sameDay.flatMap(entry=>String(entry.observation.event).split(';').map(v=>phases[v]).filter(Boolean)));
  const candidate=[...candidates][0];
  if (candidates.size!==1) {
    return {phase:'unknown', reason:'conflict', sample};
  }
  return {phase:candidate, reason:'personal', sample};
}

// Centre, north, south, east and west, equally spaced in metres.
export function terrainFromSamples(values, spacing) {
  if (!Array.isArray(values) || values.length !== 5 || !values.every(Number.isFinite)
      || !Number.isFinite(spacing) || spacing <= 0) return null;
  const [elevation,north,south,east,west] = values;
  const northRise = (north - south) / (2 * spacing);
  const eastRise = (east - west) / (2 * spacing);
  const slope = Math.atan(Math.hypot(northRise,eastRise)) * 180 / Math.PI;
  const aspect = slope < 1 ? null : (Math.atan2(-eastRise,-northRise) * 180 / Math.PI + 360) % 360;
  return {elevation,slope,aspect};
}

export function rainHistory(daily, days = [1,3,7,14,30]) {
  return days.map(count => {
    const values = daily.slice(-count);
    const total = values.length === count && values.every(value => Number.isFinite(value) && value >= 0)
      ? values.reduce((sum,value) => sum + value,0) : null;
    return {days:count,total};
  });
}
