import {language, t} from './i18n.js';

export async function request(url, options = {}) {
  const response = await fetch(url, {signal: AbortSignal.timeout(30000), ...options});
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

export async function searchPlaces(query) {
  const params = new URLSearchParams({format:'jsonv2', countrycodes:'de', limit:'5', q:query, 'accept-language':language});
  return request('https://nominatim.openstreetmap.org/search?' + params);
}

function distance([lat, lon], [otherLat, otherLon]) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat - otherLat) * rad / 2) ** 2
    + Math.cos(lat * rad) * Math.cos(otherLat * rad) * Math.sin((lon - otherLon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export async function scanHabitat(point, radius) {
  const area = `(around:${radius * 1000},${point[0]},${point[1]})`;
  const query = `[out:json][timeout:20];(
    nwr["landuse"="orchard"]${area};
    nwr["landuse"="forest"]${area};
    nwr["natural"="wood"]${area};
    nwr["natural"="wetland"]${area};
    nwr["natural"="water"]${area};
    nwr["waterway"~"^(river|stream)$"]${area};
  );out center 400;`;
  const {elements} = await request('https://overpass-api.de/api/interpreter?' + new URLSearchParams({data:query}));
  const locations = elements.map(element => ({...element, point:[element.lat ?? element.center?.lat, element.lon ?? element.center?.lon]}))
    .filter(item => item.point.every(Number.isFinite));
  const waters = locations.filter(({tags}) => tags.waterway || ['water','wetland'].includes(tags.natural));
  const candidates = locations.filter(({tags, point: coords}) =>
    (tags.landuse === 'orchard' || tags.landuse === 'forest' || tags.natural === 'wood') && distance(point, coords) <= radius)
    .map(item => {
      const {tags, point: coords} = item;
      const orchard = tags.landuse === 'orchard';
      const broad = tags.leaf_type === 'broadleaved' || tags.leaf_type === 'mixed';
      const conifer = tags.leaf_type === 'needleleaved' || tags.leaf_type === 'mixed';
      const nearWater = waters.some(water => distance(coords, water.point) <= .5);
      const speise = [];
      const spitz = [];
      if (orchard) speise.push(t('habitat.orchardClue'));
      if (broad) speise.push(t('habitat.broadClue'));
      if (conifer) spitz.push(t('habitat.coniferClue'));
      if (nearWater) speise.push(t('habitat.waterClue'));
      const trees = tags.species || tags.genus || tags.trees;
      if (trees) {
        if (/fraxinus|populus|prunus|ash|poplar|cherry/i.test(trees)) speise.push(t('habitat.treeClue', {trees}));
        if (/betula|abies|birch|fir/i.test(trees)) spitz.push(t('habitat.treeClue', {trees}));
      }
      return {...item, speise, spitz, name:tags['name:' + language] || tags.name || (orchard ? t('habitat.orchard') : t('habitat.woodland')), km:distance(point,coords)};
    })
    .filter(item => item.speise.length || item.spitz.length)
    .sort((a,b) => a.km - b.km);
  return {items:candidates.slice(0,24), truncated:elements.length >= 400 || candidates.length > 24};
}

export async function weatherAt([lat, lon]) {
  const params = new URLSearchParams({
    latitude:lat, longitude:lon, timezone:'auto', past_days:'14', forecast_days:'7',
    daily:'temperature_2m_mean,precipitation_sum',
    hourly:'soil_temperature_0cm,soil_moisture_0_to_1cm',
  });
  return request('https://api.open-meteo.com/v1/forecast?' + params);
}

export async function soilAt([lat, lon]) {
  const params = new URLSearchParams({lat, lon, property:'phh2o', depth:'0-5cm', value:'mean'});
  const data = await request('https://rest.isric.org/soilgrids/v2.0/properties/query?' + params);
  const mean = data.properties?.layers?.[0]?.depths?.[0]?.values?.mean;
  return Number.isFinite(mean) && mean > 0 ? mean / 10 : null;
}
