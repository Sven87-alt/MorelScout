import {speciesForName} from './community.js';
import {distanceKm, visitOutcome} from './observations.js';
import {gbifForecastCounts} from './historical-data/gbif-0027699/forecast.js';

const seasonMonths = Array.from({length:12},(_,i) => i+1);
export const seasonSpecies = ['black','yellow'];
const baseline = {2:1,3:2,4:3,5:2};
// GBIF occurrence download 2026-11-29, https://doi.org/10.15468/dl.qhjd53; CC0/CC BY records only, aggregated, no find coordinates. 572 classified records, Feb–7 Jun. Broad coordinate bins, heuristic not probability.
const historicalCounts = {"central-east":{"black":[0,1,0,0,0,0,1,1,0,1,1,3,0,3,1,0,0],"yellow":[0,1,0,0,0,0,0,1,7,3,6,14,6,11,3,0,1]},"central-west":{"black":[0,0,0,0,0,0,0,0,1,2,0,3,0,1,0,0,1],"yellow":[0,0,0,0,0,0,0,2,5,8,19,25,24,12,4,2,0]},"north-east":{"black":[0,0,0,0,0,0,0,0,1,1,2,2,2,0,0,0,0],"yellow":[0,0,0,0,0,0,0,2,3,2,12,27,11,6,2,2,0]},"north-west":{"black":[0,0,0,0,0,0,0,0,0,2,1,1,0,0,1,0,0],"yellow":[0,0,0,0,0,0,0,0,1,4,11,15,4,2,0,0,0]},"south-east":{"black":[0,0,0,0,0,0,0,0,0,2,0,1,0,0,0,0,0],"yellow":[0,0,0,0,0,0,0,1,3,2,9,6,4,3,1,0,0]},"south-west":{"black":[1,0,0,0,0,1,0,4,8,5,4,6,2,1,0,1,0],"yellow":[0,0,0,0,0,0,1,5,26,27,33,50,28,36,6,3,1]}};
const gradeNames = ['outside','low','moderate','good'];
const clamp = value => Math.max(1,Math.min(3,value));

// March and April means (°C), 1991–2020. Coordinates are area anchors.
const climateReferences = [
  ['Rheinstetten',[48.97,8.30],6.9,11.4,'rheinstetten'],
  ['Freiburg',[48.00,7.85],7.7,11.2,'freiburg'],
  ['Schwerin',[53.63,11.41],4.4,8.9,'schwerin'],
  ['Straubing',[48.88,12.57],4.6,9.8,'straubing'],
  ['Cottbus',[51.76,14.33],4.8,10.0,'cottbus'],
  ['Potsdam',[52.40,13.06],4.7,9.9,'potsdam'],
];
// Qualitative summaries of public reports. Anchors identify broad areas, not find sites.
const regionalProfiles = [
  {point:[53.89,11.46],radius:95,windows:[
    {species:'yellow',start:'04-01',end:'04-14',delta:-1},
    {species:'yellow',start:'05-01',end:'05-14',delta:1},
  ]},
  {point:[48.65,12.65],radius:105,windows:[
    {species:'black',start:'03-22',end:'03-31',delta:1},
    {species:'black',start:'05-22',end:'05-31',delta:-1},
  ]},
];
const calendar = new Intl.DateTimeFormat('en-CA',{
  timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',
});
const dayIndex = date => Number(date.slice(5,7));
const fromDay = date => new Date(date+'T00:00:00Z');
const shift = (date,days) => new Date(fromDay(date).getTime()+days*86400000).toISOString().slice(0,10);
const dateRange = (date,offset,length) => Array.from({length},(_,i) => shift(date,offset+i));
const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(fromDay(day).getTime())
  && fromDay(day).toISOString().slice(0,10) === day;
const nearest = (rows,point,coordinate) => rows
  .map(row => [row,distanceKm(point,coordinate(row))])
  .sort((a,b) => a[1]-b[1])[0];

export function seasonClock(now = new Date()) {
  const {year,month,day,hour} = Object.fromEntries(calendar.formatToParts(now).map(part => [part.type,part.value]));
  return {date:year+'-'+month+'-'+day,hour};
}

const inEarlyTail = date => date.slice(5,8) === '02-' && Number(date.slice(8)) >= 15 && Number(date.slice(8)) <= 21;
const inLateTail = date => date.slice(5,8) === '06-' && Number(date.slice(8)) <= 7;

export function seasonWeatherRelevant(date) {
  return dateRange(date,0,8).some(day => (dayIndex(day) === 2 ? Number(day.slice(8)) >= 15 : Boolean(baseline[dayIndex(day)])) || inLateTail(day));
}

function regionalContext(point,finds,elevation,date,radius) {
  const [reference, distance] = nearest(climateReferences,point,row => row[1]);
  const climate = distance <= 40 ? {
    name:reference[0],march:reference[2],april:reference[3],
    url:'https://wetteratlas.de/stationen/'+reference[4],
  } : null;
  const [profile,profileDistance] = nearest(regionalProfiles,point,row => row.point);
  const regional = profileDistance <= profile.radius ? profile : null;
  const years = new Map();
  for (const entry of finds) {
    if (visitOutcome(entry) !== 'found' || !validDay(entry.date) || entry.date.slice(0,4) >= date.slice(0,4)
        || distanceKm(point,[entry.lat,entry.lon]) > radius) continue;
    const species = speciesForName(entry.kind);
    if (!seasonSpecies.includes(species)) continue;
    const key = species+':'+dayIndex(entry.date)+':'+Math.min(3,Math.floor((Number(entry.date.slice(8))-1)/7));
    if (!years.has(key)) years.set(key,new Set());
    years.get(key).add(entry.date.slice(0,4));
  }
  const band = point[0] >= 52 ? 'north' : point[0] >= 50 ? 'central' : 'south';
  const regionKey = band+'-'+(point[1] >= 11 ? 'east' : 'west');
  const history = Object.fromEntries(seasonSpecies.map(species => [species,
    historicalCounts[regionKey][species].map((count,index) => count + gbifForecastCounts[regionKey][species][index])
  ]));
  return {climate,regional,history,years,elevation:Number.isFinite(elevation) ? elevation : null};
}

function regionalGrade(date,species,region) {
  const month = dayIndex(date);
  if (month === 2 && Number(date.slice(8)) < 15) return 'outside';
  if (inEarlyTail(date)) return 'veryLow';
  if (month === 5 && Number(date.slice(8)) >= 22) return 'veryLow';
  if (month === 5 && Number(date.slice(8)) >= 15) return 'low';
  let value = baseline[month];
  if (!value) return inLateTail(date) ? 'veryLow' : 'outside';
  const monthDay = date.slice(5);
  const window = region.regional?.windows.find(rule =>
    species === rule.species && rule.start <= monthDay && monthDay <= rule.end);
  let adjustment = window?.delta ?? 0;
  if (!window && region.regional && region.climate && monthDay >= '03-15' && monthDay <= '04-07') {
    const earlySpring = (region.climate.march+region.climate.april)/2;
    if (earlySpring < 7.5) adjustment = -1;
  }
  if (region.regional && region.elevation >= 650 && monthDay >= '03-15' && monthDay <= '04-14') {
    adjustment = Math.min(adjustment,-1);
  }
  const counts = region.history?.[species];
  if (counts && counts.reduce((a,b)=>a+b,0) >= 20 && month >= 3 && month <= 5) {
    const index = (month-2)*4+Math.min(3,Math.floor((Number(date.slice(8))-1)/7));
    const peak = Math.max(...counts.slice(4,14));
    const smoothed = (counts[index]+(counts[index-1]??0)*0.5+(counts[index+1]??0)*0.5)/2;
    if (peak > 0) { const relative = smoothed/peak; adjustment = relative >= 0.55 ? 3-value : relative >= 0.2 ? 2-value : 1-value; }
  }
  value += adjustment;
  const slot = Math.min(3,Math.floor((Number(date.slice(8))-1)/7));
  if ((region.years.get(species+':'+month+':'+slot)?.size ?? 0) >= 3) value = clamp(value)+1;
  return gradeNames[clamp(value)];
}

function series(section,field,valid = Number.isFinite) {
  return new Map((Array.isArray(section?.time) ? section.time : []).map((date,i) => {
    const value = section[field]?.[i];
    return [date,valid(value) ? value : null];
  }));
}

const total = values => values.every(Number.isFinite) ? values.reduce((a,b) => a+b,0) : null;
const average = values => {
  const sum = total(values);
  return sum === null ? null : sum/values.length;
};
const sample = (series,days) => days.map(day => series.get(day) ?? null);

function weatherFor(day,current,weather) {
  const past = (offset,length) => dateRange(day,offset,length);
  const rain = [7,14,30].map(days => total(sample(weather.rain,past(-days,days))));
  const frostValues = sample(weather.min,past(day === current.date ? -3 : -2,3));
  const frost = frostValues.every(Number.isFinite) ? frostValues.filter(value => value < 0).length : null;
  const air = average(sample(weather.air,past(-3,3)));
  const soil = weather.soil.get(day+'T'+(day === current.date ? current.hour : '12')+':00') ?? null;
  const soilMean = offset => average(sample(weather.soil,past(offset,3).map(date => date+'T12:00')));
  const newer = soilMean(-3);
  const older = soilMean(-6);
  const trend = newer === null || older === null ? null : newer-older;
  let dry = 0;
  for (const date of past(-30,30).reverse()) {
    const value = weather.rain.get(date);
    if (!Number.isFinite(value)) { dry = null; break; }
    if (value >= 1) break;
    dry++;
  }
  return {date:day,soil,trend,air,rain,frost,dry,forecastRain:weather.rain.get(day) ?? null};
}

function weatherGrade(base,kind,metrics,forecast,region) {
  if (base === 'outside') return {grade:base,reasons:['outside'],partial:false};
  const {soil,trend,air,rain,frost,dry,forecastRain} = metrics;
  const [week,fortnight,month] = rain;
  if (base === 'veryLow' && (inEarlyTail(metrics.date ?? '') || (metrics.date ?? '').slice(5,8) === '05-')) return {grade:base,reasons:['baseline'],partial:false};
  if (base === 'veryLow') {
    const complete = [soil,trend,air,week,frost,dry].every(Number.isFinite);
    const coolLocation = region.elevation >= 650
      || (region.climate && (region.climate.march+region.climate.april)/2 < 7.5);
    const possible = complete && coolLocation && soil >= (kind === 'black' ? 6 : 8)
      && air >= 7 && air <= 16 && week >= 7 && frost === 0 && dry < 7 && trend >= -1.5;
    return {grade:base,reasons:[possible ? 'latePossible' : 'lateRare'],partial:!complete};
  }
  const partial = [soil,trend,air,week,fortnight,month,frost,dry,...(forecast ? [forecastRain] : [])].some(x => x === null);
  if ([soil,trend,air,week,fortnight,month,frost,dry].every(x => x === null)) {
    return {grade:'missing',reasons:['missing'],partial:true};
  }
  const floor = kind === 'black' ? 6 : 8;
  const cold = (soil !== null && soil < floor) || (air !== null && air < 5);
  const drySignal = (week !== null && week < 4) && ((dry !== null && dry >= 7)
    || (fortnight !== null && fortnight < 9) || (month !== null && month < 18));
  const reasons = [];
  if (cold) reasons.push('cold');
  if (frost > 0) reasons.push('frost');
  if (drySignal) reasons.push('dry');
  if (trend < -1.5) reasons.push('cooling');
  if (forecast && forecastRain !== null && forecastRain >= 3) reasons.push('rainAhead');
  const unfavorable = reasons.some(reason => reason !== 'rainAhead');
  const favorable = !partial && !unfavorable && soil >= floor && trend >= -.5 && air >= 7
    && week >= 7 && fortnight >= 12 && month >= 20;
  if (favorable) reasons.push('favorable');
  if (!reasons.length) reasons.push('baseline');
  return {grade:gradeNames[clamp(gradeNames.indexOf(base)+(unfavorable ? -1 : favorable ? 1 : 0))],reasons,partial};
}

export function buildSeasonOutlook({point,finds = [],radius = 25,weather,now = new Date()}) {
  const current = seasonClock(now);
  const region = regionalContext(point,finds,weather?.elevation,current.date,radius);
  const data = {
    rain:series(weather?.daily,'precipitation_sum',value => Number.isFinite(value) && value >= 0),
    min:series(weather?.daily,'temperature_2m_min'),
    air:series(weather?.daily,'temperature_2m_mean'),
    soil:series(weather?.hourly,'soil_temperature_6cm'),
  };
  const daily = dateRange(current.date,0,8).map((date,i) => {
    const metrics = weatherFor(date,current,data);
    return {date,metrics,grades:Object.fromEntries(seasonSpecies.map(kind => [
      kind,weatherGrade(regionalGrade(date,kind,region),kind,metrics,i>0,region),
    ]))};
  });
  const year = Number(current.date.slice(0,4));
  const months = seasonMonths.map(month => ({
    month,
    baseline:month === 6 ? 'veryLow' : gradeNames[baseline[month] ?? 0],
    weeks:[1,8,15,22].map((day,index) => {
      const start = new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);
      const end = new Date(Date.UTC(year,index === 3 ? month : month-1,index === 3 ? 0 : day+6)).toISOString().slice(0,10);
      const contains = date => date >= start && date <= end;
      const upcoming = daily.find(item => contains(item.date));
      return {start,end,current:contains(current.date),weatherDate:upcoming?.date,
        grades:Object.fromEntries(seasonSpecies.map(kind => [kind,{
          history:regionalGrade(start,kind,region),
          weather:upcoming?.grades[kind].grade,
        }]))};
    }),
  }));
  return {region,months,today:daily[0],forecast:daily.slice(1)};
}
