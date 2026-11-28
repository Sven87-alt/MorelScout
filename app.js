import {availableLanguages, language, languages, locale, preference, quantity, savePreference, t, translateDocument} from './i18n.js';
import {services} from './config.js';
import {species, knowledge} from './species.js';
import {request, scanHabitat, searchPlaces, soilAt, weatherAt} from './radar.js';
import {mergeEntries, readEntries, readPhotos, writeEntries} from './journal.js';

const $ = id => document.getElementById(id);
const journal = $('entry-form');
const fields = journal.elements;
const maps = {};
const defaultPoint = [49.12, 8.85];
let point = defaultPoint;
let editing;
let entries = [];
let scanRun = 0;
let weatherRun = 0;
let journalReadable = true;
let journalDirty = false;
const dateDisplay = new Intl.DateTimeFormat(locale, {dateStyle:'medium', timeZone:'UTC'});
function displayDate(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dateDisplay.format(date) : value;
}
const clock = () => new Date().toLocaleDateString('sv-SE');
const format = (value, digits = 1) => Number.isFinite(value)
  ? value.toLocaleString(locale, {maximumFractionDigits:digits, useGrouping:false}) : '–';

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(label, action, className = 'secondary') {
  const element = node('button', label, className);
  element.type = 'button';
  element.onclick = action;
  return element;
}

function card(title, ...content) {
  const element = node('article', '', 'card');
  element.append(node('h2', title), ...content);
  return element;
}

function gallery(photos, title) {
  const element = node('div', '', 'gallery');
  photos.forEach(src => {
    const image = node('img');
    image.src = src;
    image.alt = title;
    image.loading = 'lazy';
    const open = () => {
      const dialog = $('photo-dialog');
      const large = dialog.querySelector('img');
      large.src = image.src;
      large.alt = image.alt;
      dialog.showModal();
    };
    image.tabIndex = 0;
    image.onclick = open;
    image.onkeydown = event => { if (event.key === 'Enter') open(); };
    element.append(image);
  });
  return element;
}

function initMap(key, click) {
  const id = key === 'radar' ? 'map' : 'journal-map';
  if (!window.L) {
    $(id).textContent = t('map.unavailable');
    return;
  }
  const map = L.map(id, {zoomControl:false}).setView(point, 11);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
  map.on('popupopen', ({popup}) => {
    popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t('map.closePopup'));
  });
  L.control.zoom({zoomInTitle:t('map.zoomIn'), zoomOutTitle:t('map.zoomOut')}).addTo(map);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  tiles.on('tileerror', () => {
    map.getContainer().setAttribute('aria-label', t('map.partial'));
  });
  map.on('click', event => click([event.latlng.lat, event.latlng.lng]));
  maps[key] = {map, entries:L.layerGroup().addTo(map), sites:L.layerGroup().addTo(map)};
  if (key === 'radar' && services.supabaseUrl && services.supabasePublishableKey) {
    maps.radar.publicSites = L.layerGroup().addTo(map);
    map.on('moveend', refreshPublicFindings);
    refreshPublicFindings();
  }
}

function mapDot(layer, coords, color, label) {
  const description = node('span', label);
  return L.circleMarker(coords, {radius:8, color, fillOpacity:.82, weight:2}).addTo(layer).bindPopup(description);
}

let publicRun = 0;
async function refreshPublicFindings() {
  const run = ++publicRun;
  const {map, publicSites} = maps.radar;
  const bounds = map.getBounds();
  const status = $('public-status');
  publicSites.clearLayers();
  if (map.getZoom() < 8) {
    status.textContent = t('public.zoom');
    return;
  }
  try {
    const rows = await request(new URL('/rest/v1/rpc/public_findings', services.supabaseUrl), {
      method:'POST',
      headers:{apikey:services.supabasePublishableKey, 'Content-Type':'application/json'},
      body:JSON.stringify({south:bounds.getSouth(), west:bounds.getWest(), north:bounds.getNorth(), east:bounds.getEast()}),
    });
    if (run !== publicRun) return;
    for (const row of rows) {
      const state = {pending:t('public.pending'), confirmed:t('legend.confirmed'), operator_confirmed:t('public.operatorConfirmed')}[row.review_state];
      const age = row.historical ? t('public.historical') : t('public.current');
      mapDot(publicSites, [Number(row.latitude),Number(row.longitude)], row.review_state === 'pending' ? '#d16a1d' : '#388044',
        [row.species, displayDate(row.observed_on), state, age].join(' · '));
    }
    status.textContent = rows.length === 200 ? t('public.limit', {count:format(rows.length, 0)}) : '';
  } catch {
    if (run === publicRun) status.textContent = t('public.unavailable');
  }
}

function setPoint(coords, pan = true) {
  point = coords;
  scanRun++;
  weatherRun++;
  $('coords').textContent = point.map(n => format(n, 5)).join(' / ');
  $('weather-result').replaceChildren();
  clearHabitats();
  const radar = maps.radar;
  if (!radar) return;
  if (!radar.center) {
    radar.center = L.marker(point, {title:t('map.marker'), alt:t('map.marker')}).addTo(radar.map);
    radar.circle = L.circle(point, {color:'#517e52', fillOpacity:.1}).addTo(radar.map);
  }
  radar.center.setLatLng(point);
  radar.circle.setLatLng(point).setRadius(Number($('radius').value) * 1000);
  if (pan) radar.map.setView(point, 11);
}

function clearHabitats() {
  $('habitats').replaceChildren();
  $('habitat-status').textContent = '';
  maps.radar?.sites.clearLayers();
}

function setJournalPoint(coords, pan = false) {
  fields.lat.value = coords[0].toFixed(5);
  fields.lon.value = coords[1].toFixed(5);
  journalDirty = true;
  const target = maps.journal;
  if (!target) return;
  if (!target.center) target.center = L.marker(coords, {title:t('map.findMarker'), alt:t('map.findMarker')}).addTo(target.map);
  target.center.setLatLng(coords);
  if (pan) target.map.setView(coords, 14);
}

function route() {
  const id = location.hash.slice(1);
  const current = ['radar','arten','wissen','fundbuch','profil'].includes(id) ? id : 'radar';
  document.querySelectorAll('main > section').forEach(section => { section.hidden = section.id !== current; });
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (current === 'fundbuch' && !maps.journal) {
    initMap('journal', setJournalPoint);
    renderEntries();
  }
  requestAnimationFrame(() => maps[current === 'fundbuch' ? 'journal' : current]?.map.invalidateSize());
}

document.querySelectorAll('[data-gps]').forEach(control => {
  control.onclick = () => {
    const radar = control.dataset.gps === 'radar';
    const status = $(radar ? 'habitat-status' : 'journal-status');
    if (!navigator.geolocation) {
      status.textContent = t('gps.unavailable');
      return;
    }
    control.disabled = true;
    status.textContent = t('gps.loading');
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const position = [coords.latitude, coords.longitude];
      if (radar) setPoint(position);
      else setJournalPoint(position, true);
      status.textContent = t('gps.success');
      control.disabled = false;
    }, error => {
      status.textContent = error.code === 1 ? t('gps.denied') : t('gps.failed');
      control.disabled = false;
    }, {timeout:12000, maximumAge:30000});
  };
});

$('search').onsubmit = async event => {
  event.preventDefault();
  const output = $('search-results');
  const submit = event.currentTarget.querySelector('button');
  submit.disabled = true;
  output.textContent = t('search.loading');
  try {
    const items = await searchPlaces(new FormData(event.currentTarget).get('place').trim());
    output.replaceChildren(...items.map(item => button(item.display_name, () => {
      setPoint([Number(item.lat), Number(item.lon)]);
      output.replaceChildren(node('p', item.display_name));
    })));
    if (!items.length) output.textContent = t('search.empty');
  } catch {
    output.textContent = t('search.unavailable');
  } finally {
    submit.disabled = false;
  }
};

$('radius').oninput = event => {
  const radius = Number(event.target.value);
  $('radius-value').textContent = t('unit.distance', {value:format(radius, 0)});
  maps.radar?.circle.setRadius(radius * 1000);
  scanRun++;
  clearHabitats();
};

$('scan').onclick = async () => {
  const run = ++scanRun;
  const selected = point;
  const radius = Number($('radius').value);
  const status = $('habitat-status');
  clearHabitats();
  status.textContent = t('habitat.loading');
  $('scan').disabled = true;
  const soil = soilAt(selected).catch(() => null);
  try {
    const {items, truncated} = await scanHabitat(selected, radius);
    if (run !== scanRun) return;
    status.textContent = items.length
      ? quantity(truncated ? 'habitat.resultsLimited' : 'habitat.results', items.length)
      : t('habitat.empty');
    $('habitats').append(...items.map(item => {
      const radar = maps.radar;
      if (radar) mapDot(radar.sites, item.point, '#b28205', item.name);
      return card(item.name,
        node('p', t('habitat.distance', {distance:format(item.km)})),
        node('h3',t('species.yellowMorel.name')), node('p', item.speise.join(' ') || t('habitat.noClues')),
        node('h3',t('species.blackMorel.name')), node('p', item.spitz.join(' ') || t('habitat.noClues')),
        ...(radar ? [button(t('habitat.showMap'), () => radar.map.setView(item.point, 14))] : []));
    }));
    const ph = await soil;
    if (run === scanRun) $('habitats').prepend(card(t('habitat.soil'),
      node('p', ph === null ? t('habitat.phMissing') : t('habitat.ph', {value:format(ph)})),
      node('p', t('habitat.soilNote'))));
  } catch {
    if (run === scanRun) status.textContent = t('habitat.failed');
  } finally {
    $('scan').disabled = false;
  }
};

$('weather').onclick = async () => {
  const run = ++weatherRun;
  const output = $('weather-result');
  const control = $('weather');
  control.disabled = true;
  output.textContent = t('weather.loading');
  try {
    const {daily, hourly, timezone} = await weatherAt(point);
    if (run !== weatherRun) return;
    const table = node('table');
    const dates = daily.time;
    const row = (tag, values) => {
      const element = node('tr');
      element.append(...values.map(value => node(tag, value)));
      return element;
    };
    const body = node('tbody');
    dates.forEach((day, i) => {
      const noon = hourly.time.indexOf(day + 'T12:00');
      body.append(row('td', [displayDate(day), i < 14 ? t('weather.past') : t('weather.forecast'), format(daily.temperature_2m_mean[i]) + ' °C',
        format(daily.precipitation_sum[i]) + ' mm', format(hourly.soil_temperature_0cm[noon]) + ' °C',
        format(hourly.soil_moisture_0_to_1cm[noon], 3) + ' m³/m³']));
    });
    const head = node('thead');
    head.append(row('th',[t('weather.date'),t('weather.period'),t('weather.air'),t('weather.rain'),t('weather.soilTemp'),t('weather.soilMoisture')]));
    table.append(head, body);
    const scroll = node('div', '', 'table-scroll');
    scroll.append(table);
    output.replaceChildren(node('p', t('weather.model', {timezone})), scroll);
  } catch {
    if (run === weatherRun) output.textContent = t('weather.failed');
  } finally {
    control.disabled = false;
  }
};

function renderSpecies(filter = 'all') {
  const filters = ['all', ...new Set(species.map(([category]) => category))];
  $('filters').replaceChildren(...filters.map(category => {
    const control = button(t('filter.' + category), () => renderSpecies(category));
    control.setAttribute('aria-pressed', String(category === filter));
    return control;
  }));
  $('species').replaceChildren(...species.filter(([category]) => filter === 'all' || category === filter)
    .map(([,id,latin,photos]) => {
      const key = 'species.' + id;
      const name = t(key + '.name');
      return card(name, node('em', latin), node('p', t(key + '.description')),
        ...(photos.length ? [gallery(photos.map(photo => 'photos/' + photo + '.jpg'), name)] : []));
    }));
}

function renderEntries() {
  for (const layer of Object.values(maps)) {
    layer.entries.clearLayers();
    entries.forEach(entry => mapDot(layer.entries, [entry.lat, entry.lon], '#2879c7', entry.kind + ' · ' + displayDate(entry.date)));
  }
  $('entries').replaceChildren(...entries.map(entry => {
    const actions = node('div', '', 'actions');
    actions.append(button(t('journal.edit'), () => startEditing(entry)), button(t('journal.delete'), () => {
      if (!confirm(t('journal.confirmDelete'))) return;
      if (commitEntries(entries.filter(item => item.id !== entry.id), t('journal.deleted')) && editing === entry.id) resetForm();
    }));
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const age = entry.date < cutoff.toLocaleDateString('sv-SE') ? t('journal.historical') : t('public.current');
    return card(entry.kind,
      node('p', [displayDate(entry.date), age, quantity('journal.specimens', entry.count), entry.visibility === 'private' ? t('journal.private') : t('journal.localDraft')].join(' · ')),
      node('p', [entry.lat, entry.lon].map(value => format(value, 5)).join(' / ')),
      ...[entry.habitat, entry.plants, entry.notes].filter(Boolean).map(value => node('p', value)),
      ...(entry.photos.length ? [gallery(entry.photos, entry.kind)] : []), actions);
  }));
}

function commitEntries(next, message) {
  try {
    if (!journalReadable) throw new Error('Journal storage is unreadable');
    writeEntries(next);
    entries = next;
    renderEntries();
    $('journal-status').textContent = message;
    return true;
  } catch {
    $('journal-status').textContent = t('journal.saveFailed');
    return false;
  }
}

function startEditing(entry) {
  editing = entry.id;
  journalDirty = false;
  journal.reset();
  for (const key of ['date','kind','count','habitat','plants','notes','visibility']) fields[key].value = entry[key];
  setJournalPoint([entry.lat,entry.lon], true);
  fields.lat.value = entry.lat;
  fields.lon.value = entry.lon;
  journalDirty = false;
  $('entry-title').textContent = t('journal.editTitle');
  $('cancel-edit').hidden = false;
  journal.scrollIntoView({block:'nearest'});
}

function resetForm() {
  editing = undefined;
  journalDirty = false;
  journal.reset();
  fields.date.value = clock();
  $('entry-title').textContent = t('journal.new');
  $('cancel-edit').hidden = true;
}

journal.addEventListener('input', () => { journalDirty = true; });
$('cancel-edit').onclick = resetForm;
journal.onsubmit = async event => {
  event.preventDefault();
  const data = new FormData(journal);
  const entryId = editing;
  const previous = entries.find(entry => entry.id === entryId);
  const save = journal.querySelector('button:not([type])');
  save.disabled = true;
  try {
    const photos = await readPhotos(fields.photos.files);
    if (entryId !== editing || (entryId && !entries.some(entry => entry.id === entryId))) return;
    const entry = {
      id:entryId || crypto.randomUUID(),
      date:data.get('date'), kind:data.get('kind').trim(),
      count:Number(data.get('count')), lat:Number(data.get('lat')), lon:Number(data.get('lon')),
      habitat:data.get('habitat'), plants:data.get('plants'), notes:data.get('notes'),
      visibility:data.get('visibility'),
      photos:photos.length || data.has('removePhotos') ? photos : previous?.photos || [],
    };
    if (!entry.kind) throw new Error(t('journal.needKind'));
    const next = previous ? entries.map(item => item.id === entry.id ? entry : item) : [entry, ...entries];
    if (commitEntries(next, t('journal.saved'))) resetForm();
  } catch (error) {
    $('journal-status').textContent = error.message;
  } finally {
    save.disabled = false;
  }
};

$('backup').onclick = () => {
  if (!journalReadable) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1,entries}, null, 2)], {type:'application/json'}));
  const link = node('a');
  link.href = url;
  link.download = t('journal.backupFilename', {date:clock()});
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$('restore').onchange = async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 8_000_000) throw new Error('Backup exceeds the size limit');
    const backup = JSON.parse(await file.text());
    commitEntries(mergeEntries(entries, backup), t('journal.imported'));
  } catch {
    $('journal-status').textContent = t('journal.importFailed');
  } finally {
    input.value = '';
  }
};

translateDocument(document);
$('radius-value').textContent = t('unit.distance', {value:format(Number($('radius').value), 0)});

const languagePicker = $('language');
const automatic = new Option(t('profile.deviceLanguage'), 'auto');
const options = availableLanguages.map(code => {
  const option = new Option(languages[code].name, code);
  option.lang = code;
  return option;
});
languagePicker.append(automatic, ...options);
let selectedPreference = availableLanguages.includes(preference) ? preference : 'auto';
languagePicker.value = selectedPreference;
languagePicker.onchange = () => {
  const code = languagePicker.value;
  if (journalDirty && !confirm(t('profile.unsaved'))) {
    languagePicker.value = selectedPreference;
    return;
  }
  try {
    savePreference(code);
    selectedPreference = code;
    location.reload();
  } catch {
    languagePicker.value = selectedPreference;
    $('language-status').textContent = t('profile.languageError');
    $('language-status').hidden = false;
  }
};

try { entries = readEntries(); }
catch {
  journalReadable = false;
  $('journal-status').textContent = t('journal.readFailed');
}
resetForm();
initMap('radar', setPoint);
setPoint(defaultPoint);
renderEntries();
renderSpecies();
$('knowledge').append(...knowledge.map(([id, count]) => {
  const key = 'knowledge.' + id;
  const paragraphs = Array.from({length:count}, (_, index) => node('p', t(key + '.p' + (index + 1))));
  return card(t(key + '.title'), ...paragraphs);
}));
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline mode unavailable', error));
