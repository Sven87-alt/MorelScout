import {distanceKm} from './observations.js';
import {habitatCategory} from './habitat.js';

export const europeGroups = ['yellow','black','half','verpa'];

let dataset;
export function loadEuropeanForecast() {
  return dataset ??= fetch('./historical-data/europe-forecast.json').then(response => {
    if (!response.ok) throw Error('European evidence unavailable');
    return response.json();
  }).catch(error => {
    dataset = undefined;
    throw error;
  });
}

function insideRing(lat,lon,ring) {
  let inside = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [x,y] = ring[i], [previousX,previousY] = ring[j];
    if ((y>lat)!==(previousY>lat) && lon<(previousX-x)*(lat-y)/(previousY-y)+x) inside = !inside;
  }
  return inside;
}

export function countryAt([lat,lon],countries) {
  if (lat<34 || lat>83 || lon< -32 || lon>60) return null;
  for (const [code,[west,south,east,north],[outer,...holes]] of countries) {
    if (lon>=west && lon<=east && lat>=south && lat<=north
        && insideRing(lat,lon,outer) && !holes.some(ring=>insideRing(lat,lon,ring))) return code;
  }
  return null;
}

function weekOf(date) {
  const [,month,day] = date.split('-').map(Number);
  return Math.floor((Date.UTC(2000,month-1,day)-Date.UTC(2000,0,1))/604800000);
}

function localDay(now,timezone) {
  try {
    const parts = new Intl.DateTimeFormat('en',{timeZone:timezone || 'UTC',year:'numeric',month:'2-digit',day:'2-digit'})
      .formatToParts(now);
    const get = type => parts.find(part=>part.type===type).value;
    return [get('year'),get('month'),get('day')].join('-');
  } catch {
    return now.toISOString().slice(0,10);
  }
}

function conditions(weather) {
  const daily = weather?.daily, hourly = weather?.hourly;
  const noon = new Map((hourly?.time ?? []).map((value,index) => [value,index]));
  const moistureAt = date => hourly?.soil_moisture_0_to_1cm?.[noon.get(date+'T12:00')];
  return (daily?.time ?? []).map((date,index) => {
    const hour = noon.get(date+'T12:00');
    const air = daily.temperature_2m_mean?.[index];
    const soil = hourly?.soil_temperature_6cm?.[hour];
    const moisture = moistureAt(date);
    const priorMoisture = moistureAt(daily.time[index-7]);
    const rainValues = index >= 7 ? daily.precipitation_sum?.slice(index-7,index) : [];
    const rain = rainValues?.length === 7 && rainValues.every(v=>Number.isFinite(v)&&v>=0)
      ? rainValues.reduce((total,value)=>total+value,0) : null;
    const complete = [soil,air,moisture,rain].every(Number.isFinite) && moisture>=0 && moisture<=1;
    return {date,air,soil,moisture,rain,state:!complete ? 'missing' : soil<=0 ? 'frozen' : air<=0 ? 'coldAir'
      : rain===0 && Number.isFinite(priorMoisture) && moisture<priorMoisture ? 'drying' : 'observed'};
  });
}

export function buildEuropeanForecast({point,dataset,weather,finds=[],habitats=[],radius=25,now=new Date()}) {
  const country = countryAt(point,dataset.countries);
  if (!country) return {country,groups:[],days:[]};
  const today = localDay(now,weather?.timezone);
  const dates = Array.from({length:8},(_,offset) => {
    const day = new Date(today+'T12:00Z');
    day.setUTCDate(day.getUTCDate()+offset);
    return day.toISOString().slice(0,10);
  });
  const byDate = new Map(conditions(weather).map(day=>[day.date,day]));
  const days = dates.map(date=>byDate.get(date) ?? {date,state:'missing'});
  const regional = dataset.windows[point.map(value=>Math.floor(value/2)).join(',')] ?? {};
  const groups = europeGroups.map(group=>{
    const support = regional[group];
    if (!support) return {group,state:'unavailable'};
    const [start,length,siteYears,years] = support;
    return {group,state:'limited',siteYears,years,dates:dates.map(date=>(weekOf(date)-start+53)%53<length)};
  });
  const vegetation = finds.filter(entry=>entry.observation?.event && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      && entry.date<=today && entry.date.slice(0,4)===today.slice(0,4)
      && Number.isFinite(entry.lat) && Number.isFinite(entry.lon)
      && distanceKm(point,[entry.lat,entry.lon])<=radius)
    .sort((a,b)=>b.date.localeCompare(a.date))[0];
  const landCover = [...new Set(habitats.filter(item=>item.point && distanceKm(point,item.point)<=radius).map(habitatCategory))];
  return {country,groups,days,landCover,elevation:Number.isFinite(weather?.elevation) ? weather.elevation : null,
    vegetation:vegetation && {event:vegetation.observation.event,date:vegetation.date}};
}
