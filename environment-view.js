import {historicalWeatherAt, terrainAt, sharedWeatherAt} from './radar.js';
import {rainHistory} from './observations.js';
import {locale, t, language} from './i18n.js';

const $ = id => document.getElementById(id);
const numeric = (value, digits = 1) => Number.isFinite(value) ? value.toLocaleString(locale, {maximumFractionDigits:digits}) : '–';
function textElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

const metricGlyphs={air:'<path d="M10 14V5a2 2 0 0 1 4 0v9a5 5 0 1 1-4 0Z"/><path d="M12 9v9"/>',soil6:'<path d="M3 16h18M3 20h18M12 14V5m-5 5 5 4 5-4"/>',rain:'<path d="M5 13a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6ZM8 16l-2 4m7-4-2 4m7-4-2 4"/>',soilMoisture:'<path d="M12 3C9 8 5 12 5 16a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/>'};
function metric(label,value,symbol) {
  const tile=document.createElement('div');tile.className='environment-metric';
  const heading=textElement('span',metricGlyphs[symbol]?label:symbol+'  '+label);heading.className='metric-label';if(metricGlyphs[symbol]){const icon=document.createElement('span');icon.className='radar-metric-icon';icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+metricGlyphs[symbol]+'</svg>';heading.prepend(icon);}
  tile.append(heading,textElement('strong',value));return tile;
}
function table(headers, rows) {
  const element = document.createElement('table');
  const header = element.createTHead().insertRow();
  headers.forEach(value => header.append(textElement('th', value)));
  const body = element.createTBody();
  rows.forEach(values => {
    const row = body.insertRow();
    values.forEach(value => row.append(textElement('td', value)));
  });
  const container = document.createElement('div');
  container.className = 'table-scroll';
  container.append(element);
  return container;
}

function weatherView(output, {daily, hourly, timezone}, displayDate) {
  if (!Array.isArray(daily?.time) || !daily.time.length || !Array.isArray(hourly?.time)) throw new Error('Missing weather series');
  const completedCount = daily.time.length - 8;
  if (completedCount < 0) throw new Error('Missing forecast days');
  const hourlyIndices = new Map(hourly.time.map((time,index) => [time,index]));
  const rows = daily.time.map((day,i) => {
    const noon = hourlyIndices.get(day + 'T12:00');
    const night = hourlyIndices.get(day + 'T03:00');
    return [displayDate(day), t(i < completedCount ? 'weather.past' : 'weather.forecast'),
      numeric(daily.temperature_2m_mean?.[i]), [daily.temperature_2m_min?.[i],daily.temperature_2m_max?.[i]].map(value => numeric(value)).join(' / '),
      numeric(hourly.temperature_2m?.[night]), numeric(daily.precipitation_sum?.[i]),
      numeric(hourly.soil_temperature_0cm?.[noon]), numeric(hourly.soil_temperature_6cm?.[noon]),
      numeric(hourly.soil_moisture_0_to_1cm?.[noon],3),
      numeric(hourly.relative_humidity_2m?.[noon],0), numeric(daily.sunshine_duration?.[i] / 3600),
      [daily.wind_speed_10m_max?.[i],daily.wind_direction_10m_dominant?.[i]].map(value => numeric(value,0)).join(' / '),
      numeric(daily.et0_fao_evapotranspiration?.[i])];
  });
  const rain = daily.precipitation_sum?.slice(0,completedCount) ?? [];
  const windows = rainHistory(rain).map(({days,total}) => t('weather.rainWindow',{days:numeric(days,0),rain:numeric(total)}));
  let dry = 0;
  for (let i=rain.length-1; i>=0 && Number.isFinite(rain[i]) && rain[i] < 1; i--) dry++;
  const dryCount = rain.length === 0 || !Number.isFinite(rain[rain.length-dry-1])
    ? (dry ? '≥ ' + numeric(dry,0) : '–') : numeric(dry,0);
  const keys = ['date','period','air','minMax','night','rain','soilTemp','soil6','soilMoisture','humidity','sun','wind','et'];
  const units = ['','','°C','°C','°C','mm','°C','°C','m³/m³','%','','km/h · °',''];
  const headers = keys.map((key,i) => t('weather.'+key) + (units[i] ? ' · ' + units[i] : ''));
  output.replaceChildren(textElement('p',t('weather.model',{timezone})),
    textElement('strong',t('weather.rainHistory')),textElement('p',windows.join(' · ')),
    textElement('p',t('weather.dryRun',{count:dryCount})),
    textElement('p',t('weather.analysisNote')),table(headers,rows));
}

function archiveView(output, {daily}) {
  if (!Array.isArray(daily?.time) || !daily.time.length) throw new Error('Missing archive data');
  const monthFormat = new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const months = new Map();
  for (const [i,date] of daily.time.entries()) {
    const month = date.slice(0,7);
    if (!months.has(month)) months.set(month,{rain:[],min:[],air:[]});
    const sample = months.get(month);
    sample.rain.push(daily.precipitation_sum?.[i]);
    sample.min.push(daily.temperature_2m_min?.[i]);
    sample.air.push(daily.temperature_2m_mean?.[i]);
  }
  const rows = [...months].map(([month,{rain,min,air}]) => {
    const [year,number] = month.split('-').map(Number);
    const days = new Date(Date.UTC(year,number,0)).getUTCDate();
    const complete = values => values.length === days && values.every(Number.isFinite);
    return [monthFormat.format(new Date(month+'-01')),
      numeric(complete(rain) ? rain.reduce((a,b) => a+b,0) : null),
      numeric(complete(air) ? air.reduce((a,b) => a+b,0) / days : null),
      numeric(complete(min) ? min.filter(value => value < 0).length : null,0)];
  });
  output.replaceChildren(table([t('weather.date'),t('weather.rain')+' · mm',t('weather.air')+' · °C',t('weather.frostDays')],rows));
}

export function initializeEnvironmentView(getPoint, displayDate) {
  function bind(control, event, result, loading, failure, load, render) {
    control.addEventListener(event, async input => {
      input.preventDefault();
      const target = control.tagName === 'FORM' ? control.querySelector('button') : control;
      const output = $(result);
      const point = getPoint();
      output.textContent = t(loading);
      target.disabled = true;
      try {
        const data = await load(point);
        if (getPoint() === point) render(output,data,displayDate);
      } catch {
        if (getPoint() === point) output.textContent = t(failure);
      } finally {
        target.disabled = false;
      }
    });
  }
  const weatherButton = $('weather');
  let weatherKey, weatherRequest = 0, weatherTimer;
  function updateWeather(force = false) {
    const point = getPoint(), key = JSON.stringify(point);
    if (!force && weatherKey === key) return;
    weatherKey = key;
    const request = ++weatherRequest;
    clearTimeout(weatherTimer);

    $('radar-quick-metrics').textContent=t('weather.loading');
    $('home-weather').textContent = t('weather.loading');
    $('weather-history').replaceChildren();
    weatherButton.hidden = true;
    weatherTimer = setTimeout(async () => {
      try {
        const data = await sharedWeatherAt(point);
        if (request !== weatherRequest || JSON.stringify(getPoint()) !== key) return;
        const parts = new Intl.DateTimeFormat('sv-SE',{timeZone:data.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
        const part = type => parts.find(p=>p.type===type)?.value;
        const date = part('year')+'-'+part('month')+'-'+part('day');
        const i = data.hourly.time.indexOf(date+'T'+part('hour')+':00');
        const d = data.daily.time.indexOf(date);
        const h = key => data.hourly[key]?.[i];
        const rows = [['air',h('temperature_2m'),'°C'],['soilTemp',h('soil_temperature_0cm'),'°C'],['soil6',h('soil_temperature_6cm'),'°C'],['soilMoisture',h('soil_moisture_0_to_1cm'),'m³/m³'],['rain',data.daily.precipitation_sum?.[d],'mm']];
        const details = document.createElement('details');
        details.append(textElement('summary',t('weather.details')));
        const history = document.createElement('div');
        details.append(history);
        details.addEventListener('toggle',()=>{if(details.open && !history.childElementCount) weatherView(history,data,displayDate);});
        $('radar-quick-metrics').replaceChildren(...[rows[0],rows[2],rows[4],rows[3]].map(([name,value,unit],index)=>(()=>{const labels={air:['Luft','Air','2 m'],soil6:['Boden','Soil','6 cm'],rain:['Regen','Rain',language==='tr'?t('tr.weather.today'):language==='de'?'Heute':'Today'],soilMoisture:['Feuchte','Moisture','0–1 cm']};const [de,en,sub]=labels[name];const tile=metric(language==='tr'?t('tr.weather.'+name):language==='de'?de:en,name==='soilMoisture'?numeric(Number.isFinite(value)?value*100:null)+' %':numeric(value)+(unit==='°C'?'°':' '+unit),name);tile.title=t('environment.'+name)+(name==='soilMoisture'?' · % Vol.':'');const icon=tile.querySelector('.radar-metric-icon');tile.prepend(icon);tile.append(textElement('small',sub));return tile;})()));
        $('home-weather').replaceChildren(...[rows[0],rows[2],rows[4],rows[3]].map(([name,value,unit])=>metric(t('home.metric.'+name),name==='soilMoisture' ? numeric(Number.isFinite(value)?value*100:null)+' %' : numeric(value)+' '+unit,'')));
        $('weather-history').replaceChildren(textElement('p',t('weather.currentModel')),details);
      } catch {
        if(request===weatherRequest && JSON.stringify(getPoint())===key) {$('radar-quick-metrics').textContent=t('weather.failed');$('home-weather').textContent=t('weather.failed');weatherButton.hidden=false;}
      }
    },300);
  }
  weatherButton.addEventListener('click',()=>updateWeather(true));
  const terrainButton = $('terrain');
  const renderTerrain = (output,terrain) => {
    if (!terrain) throw new Error('Missing terrain data');
    const directions = ['n','ne','e','se','s','sw','w','nw'];
    const {elevation,slope,aspect} = terrain;
    const direction = aspect === null ? t('terrain.flat') : t('terrain.direction',{
      direction:t('terrain.'+directions[Math.round(aspect / 45) % 8]), angle:numeric(Math.round(aspect) % 360,0),
    });
    output.replaceChildren(metric(t('environment.elevation'),numeric(elevation,0)+' m','▲'),metric(t('environment.slope'),numeric(slope)+'°','△'),metric(t('environment.aspect'),direction,'◈'));
  };
  let terrainRequest = 0;
  let lastPoint;
  let timer;
  function updateTerrain(force = false) {
    const point = getPoint();
    const key = JSON.stringify(point);
    if (!force && key === lastPoint) return;
    lastPoint = key;
    const request = ++terrainRequest;
    clearTimeout(timer);
    const output = $('terrain-result');
    terrainButton.hidden = true;
    output.textContent = t('terrain.loading');
    timer = setTimeout(async () => {
      try {
        const data = await terrainAt(point);
        if (request === terrainRequest && JSON.stringify(getPoint()) === key) renderTerrain(output,data);
      } catch {
        if (request === terrainRequest && JSON.stringify(getPoint()) === key) {
          output.textContent = t('terrain.failed');
          terrainButton.hidden = false;
        }
      }
    },300);
  }
  terrainButton.addEventListener('click', () => updateTerrain(true));
  const archive = $('archive-form');
  const year = archive.elements.year;
  year.max = year.value = new Date().getFullYear() - 1;
  bind(archive,'submit','archive-result','weather.loading','weather.failed',point => historicalWeatherAt(point,Number(year.value)),archiveView);
  return force => { updateTerrain(force); updateWeather(force); };
}
