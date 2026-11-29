import {speciesForName} from './community.js';
import {distanceKm, visitOutcome} from './observations.js';

export const seasonMonths = [2,3,4,5];
export const seasonSpecies = ['black','yellow'];
const baseline = {2:1,3:2,4:3,5:2};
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
const regionalReports = [
  {point:[53.89,11.46],key:'wismar',species:'yellow',month:3,
    url:'https://www.steinpilz-wismar.de/cms/?cat=123'},
  {point:[48.63,12.50],key:'isar',species:'black',month:5,
    url:'https://dingolfing-landau.bund-naturschutz.de/pilze-in-unserem-landkreis/pilz-presseartikel/spitzmorchel'},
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

export function seasonWeatherRelevant(date) {
  return dateRange(date,0,8).some(day => Boolean(baseline[dayIndex(day)]));
}

function regionalContext(point,finds,elevation,date,radius) {
  const [reference, distance] = nearest(climateReferences,point,row => row[1]);
  const climate = distance <= 40 ? {
    name:reference[0],march:reference[2],april:reference[3],
    url:'https://wetteratlas.de/stationen/'+reference[4],
  } : null;
  const reports = regionalReports.filter(report => distanceKm(point,report.point) <= 40);
  const years = new Map();
  for (const entry of finds) {
    if (visitOutcome(entry) !== 'found' || !validDay(entry.date) || entry.date.slice(0,4) >= date.slice(0,4)
        || distanceKm(point,[entry.lat,entry.lon]) > radius) continue;
    const species = speciesForName(entry.kind);
    if (!seasonSpecies.includes(species)) continue;
    const key = species+':'+dayIndex(entry.date);
    if (!years.has(key)) years.set(key,new Set());
    years.get(key).add(entry.date.slice(0,4));
  }
  return {climate,reports,years,elevation:Number.isFinite(elevation) ? elevation : null};
}

function regionalGrade(month,species,region) {
  let value = baseline[month];
  if (!value) return 'outside';
  if (species === 'black' && month === 3) value++;
  if ((species === 'black' && month === 5) || (species === 'yellow' && month === 3)) value--;
  if (month === 3 && region.climate) {
    const earlySpring = (region.climate.march+region.climate.april)/2;
    value += earlySpring >= 9 ? 1 : earlySpring < 7.5 ? -1 : 0;
  }
  if (region.elevation !== null && region.elevation >= 650 && [3,4].includes(month)) value--;
  if (region.reports.some(report => report.species === species && report.month === month)) value = Math.max(2,value);
  if ((region.years.get(species+':'+month)?.size ?? 0) >= 3) value = clamp(value)+1;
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
  return {soil,trend,air,rain,frost,dry,forecastRain:weather.rain.get(day) ?? null};
}

function weatherGrade(base,kind,metrics,forecast) {
  if (base === 'outside') return {grade:base,reasons:['exceptions'],partial:false};
  const {soil,trend,air,rain,frost,dry,forecastRain} = metrics;
  const [week,fortnight,month] = rain;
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
      kind,weatherGrade(regionalGrade(dayIndex(date),kind,region),kind,metrics,i>0),
    ]))};
  });
  return {
    region,
    months:seasonMonths.map(month => ({month,baseline:gradeNames[baseline[month]],
      grades:Object.fromEntries(seasonSpecies.map(kind => [kind,regionalGrade(month,kind,region)]))})),
    today:daily[0], forecast:daily.slice(1),
  };
}
