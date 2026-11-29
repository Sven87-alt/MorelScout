import {terrainFromSamples} from './observations.js';
import {language} from './i18n.js';
import {services} from './config.js';

export async function request(url, options = {}) {
  const {signal,timeout = 30000,...fetchOptions} = options;
  const controller = new AbortController();
  const cancel = () => controller.abort(signal.reason);
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort',cancel,{once:true});
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out','TimeoutError')),timeout);
  try {
    const response = await fetch(url,{...fetchOptions,signal:controller.signal});
    if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status),{
      status:response.status,retryAfter:response.headers.get('Retry-After'),
    });
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',cancel);
  }
}

let nominatimQueue = Promise.resolve();
let nextNominatimRequest = 0;

function nominatim(path, params, signal) {
  const result = nominatimQueue.then(async () => {
    if (!services.nominatimUrl) throw new Error('Nominatim is disabled');
    const wait = nextNominatimRequest-Date.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve,wait));
    if (signal?.aborted) throw signal.reason;
    const url = new URL(path,services.nominatimUrl);
    url.search = params;
    try {
      return await request(url.href,{signal,timeout:8000});
    } finally {
      nextNominatimRequest = Date.now()+1000;
    }
  });
  nominatimQueue = result.catch(() => {});
  return result;
}

export async function lookupOutline(type,id,signal) {
  const params = new URLSearchParams({
    format:'jsonv2',osm_ids:(type === 'way' ? 'W' : 'R')+id,polygon_geojson:'1',
  });
  const results = await nominatim('lookup',params,signal);
  return results.find(item => item.osm_type === type && Number(item.osm_id) === Number(id))?.geojson;
}

export async function searchPlaces(query) {
  const params = new URLSearchParams({format:'jsonv2', countrycodes:'de', limit:'5', q:query, 'accept-language':language});
  return nominatim('search',params);
}

const weatherCache = new Map();
const weatherLifetime = 15*60*1000;

export function sharedWeatherAt(point) {
  const key = point.join(',');
  const existing = weatherCache.get(key);
  if (existing && existing.expires > Date.now()) return existing.result;
  if (weatherCache.size >= 12) weatherCache.delete(weatherCache.keys().next().value);
  const entry = {expires:Date.now()+weatherLifetime,result:weatherAt(point)};
  weatherCache.set(key,entry);
  entry.result.catch(() => {
    if (weatherCache.get(key) === entry) weatherCache.delete(key);
  });
  return entry.result;
}

export async function weatherAt([lat, lon], options) {
  const params = new URLSearchParams({
    latitude:lat, longitude:lon, timezone:'auto', past_days:'30', forecast_days:'8',
    daily:'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,sunshine_duration,wind_speed_10m_max,wind_direction_10m_dominant,et0_fao_evapotranspiration',
    hourly:'temperature_2m,relative_humidity_2m,soil_temperature_0cm,soil_temperature_6cm,soil_moisture_0_to_1cm',
  });
  return request('https://api.open-meteo.com/v1/forecast?' + params, options);
}

export async function soilAt([lat, lon], options) {
  const params = new URLSearchParams({lat, lon, property:'phh2o', depth:'0-5cm', value:'mean'});
  const data = await request('https://rest.isric.org/soilgrids/v2.0/properties/query?' + params, options);
  const mean = data.properties?.layers?.[0]?.depths?.[0]?.values?.mean;
  return Number.isFinite(mean) && mean > 0 ? mean / 10 : null;
}

export async function terrainAt([lat, lon], options) {
  const spacing = 180;
  const dLat = spacing / 111195;
  const dLon = dLat / Math.cos(lat * Math.PI / 180);
  if (Math.abs(lat) + dLat > 90 || Math.abs(lon) + dLon > 180) return null;
  const params = new URLSearchParams({
    latitude:[lat,lat+dLat,lat-dLat,lat,lat].map(value => value.toFixed(6)).join(','),
    longitude:[lon,lon,lon,lon+dLon,lon-dLon].map(value => value.toFixed(6)).join(','),
  });
  const {elevation} = await request('https://api.open-meteo.com/v1/elevation?' + params, options);
  return terrainFromSamples(elevation,spacing);
}

export async function historicalWeatherAt([lat, lon], year) {
  if (!Number.isInteger(year) || year < 1940 || year >= new Date().getFullYear()) throw new RangeError('Unsupported archive year');
  const params = new URLSearchParams({
    latitude:lat, longitude:lon, start_date:year+'-02-01', end_date:year+'-06-30',
    daily:'temperature_2m_mean,temperature_2m_min,precipitation_sum', timezone:'auto',
  });
  return request('https://archive-api.open-meteo.com/v1/archive?' + params);
}
