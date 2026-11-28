import {initializeEnvironmentView} from './environment-view.js';
import {observationData, observationFields, outcomes, phenologyMaxAge, regions, seasonPhase, summarizeVisits, visitOutcome} from './observations.js';
import {availableLanguages, language, languages, locale, preference, quantity, savePreference, t, translateDocument} from './i18n.js';
import {services} from './config.js';
import {archivePhotos, publishedKnowledge, publishedSpecies} from './publication.js';
import {request, scanHabitat, searchPlaces, soilAt} from './radar.js';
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
  photos.forEach((src, index) => {
    const image = node('img');
    image.src = src;
    image.alt = title || t('beta.photo', {number:index + 1});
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
  });
  if (key === 'radar') tiles.addTo(map);
  else {
    $('journal-tiles').onclick = () => {
      if (map.hasLayer(tiles)) {
        map.removeLayer(tiles);
        $('journal-tiles').textContent = t('journal.loadTiles');
      } else if (confirm(t('journal.tilesNotice'))) {
        tiles.addTo(map);
        $('journal-tiles').textContent = t('journal.hideTiles');
      }
    };
  }
  tiles.on('tileerror', () => {
    map.getContainer().setAttribute('aria-label', t('map.partial'));
  });
  map.on('click', event => click([event.latlng.lat, event.latlng.lng]));
  maps[key] = {map, entries:L.layerGroup().addTo(map), sites:L.layerGroup().addTo(map)};
  if (key === 'journal') {
    maps.journal.zero = L.layerGroup().addTo(map);
    L.control.layers({}, {
      [t('journal.resultsLayer')]:maps.journal.entries, [t('journal.zeroLayer')]:maps.journal.zero,
    }).addTo(map);
  }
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
  $('coords').textContent = point.map(n => format(n, 5)).join(' / ');
  for (const id of ['weather-result','terrain-result','archive-result']) $(id).replaceChildren();
  renderLocalRadar();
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
  clearGpsMetadata();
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
      else {
        setJournalPoint(position, true);
        const captures = {gpsAccuracy:coords.accuracy,elevation:coords.altitude};
        for (const [key,value] of Object.entries(captures)) {
          if (Number.isFinite(value)) fields[key].value = value;
        }
      }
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
  renderLocalRadar();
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
        node('p', t('evidence.mapped')+' · '+t('habitat.distance', {distance:format(item.km)})),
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

function renderSpecies(filter = 'all') {
  const filters = ['all', ...new Set(publishedSpecies.map(([category]) => category))];
  $('filters').replaceChildren(...filters.map(category => {
    const control = button(t('filter.' + category), () => renderSpecies(category));
    control.setAttribute('aria-pressed', String(category === filter));
    return control;
  }));
  $('species').replaceChildren(...publishedSpecies.filter(([category]) => filter === 'all' || category === filter)
    .map(([category,id,latin,photos]) => {
      const key = 'species.' + id;
      const name = t(key + '.name');
      const plant = category === 'plants' || category === 'trees' || (category === 'habitat' && id !== 'cupFungi');
      const source = node('a', t(plant ? 'species.plantReference' : 'species.reference'));
      const query = encodeURIComponent(latin.split(' ').slice(0,2).join(' '));
      source.href = 'https://www.gbif.org/species/search?q=' + query;
      return card(name, node('em', latin), node('p', t(key + '.description')),
        ...(latin ? [source] : []),
        ...(photos.length ? [node('p',t('species.tentative')), gallery(photos.map(photo => 'photos/' + photo + '.jpg'), name)] : []));
    }));
}

function renderEntries() {
  for (const layer of Object.values(maps)) {
    layer.entries.clearLayers();
    layer.zero?.clearLayers();
    entries.forEach(entry => {
      const outcome = visitOutcome(entry);
      if (outcome === 'none' && !layer.zero) return;
      const color = outcome === 'none' ? '#626779' : '#2879c7';
      mapDot(outcome === 'none' ? layer.zero : layer.entries, [entry.lat, entry.lon], color,
        [entry.kind, t('outcome.'+outcome), displayDate(entry.date)].filter(Boolean).join(' · '));
    });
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
    const outcome = t('outcome.'+visitOutcome(entry));
    const details = Object.entries(entry.observation ?? {}).map(([key,value]) => {
      const type = observationFields[key];
      const rendered = Array.isArray(type) ? t((key === 'event' ? 'event.' : 'value.')+value)
        : typeof value === 'number' ? format(value,2) : value;
      return node('li',t('obs.'+key)+' · '+rendered);
    });
    const observationList = node('ul');
    observationList.append(...details);
    return card(entry.kind || outcome,
      node('p',outcome),
      node('p', [displayDate(entry.date), age, quantity('journal.specimens', entry.count), entry.visibility === 'private' ? t('journal.private') : t('journal.localDraft')].join(' · ')),
      node('p', [entry.lat, entry.lon].map(value => format(value, 5)).join(' / ')),
      ...[entry.habitat, entry.plants, entry.notes].filter(Boolean).map(value => node('p', value)),
      ...(details.length ? [observationList] : []),
      ...(entry.photos.length ? [gallery(entry.photos, entry.kind || outcome)] : []), actions);
  }));
  renderLocalRadar();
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
  fields.outcome.value = visitOutcome(entry);
  for (const [key,value] of Object.entries(entry.observation ?? {})) fields[key].value = value;
  $('observation-details').open = Object.keys(entry.observation ?? {}).length > 0;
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
  const now = new Date();
  fields.time.value = [now.getHours(),now.getMinutes()].map(value => String(value).padStart(2,'0')).join(':');
  $('observation-details').open = false;
  if (maps.journal?.center) {
    maps.journal.center.remove();
    maps.journal.center = null;
  }
  $('entry-title').textContent = t('journal.new');
  $('cancel-edit').hidden = true;
}

function clearGpsMetadata() {
  fields.gpsAccuracy.value = '';
  fields.elevation.value = '';
}
journal.addEventListener('input', event => {
  journalDirty = true;
  if (['lat','lon'].includes(event.target.name)) clearGpsMetadata();
});
fields.outcome.addEventListener('change', () => {
  if (['none','unvisited'].includes(fields.outcome.value)) fields.count.value = 0;
  else if (fields.outcome.value === 'found' && Number(fields.count.value) < 1) fields.count.value = 1;
});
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
      outcome:data.get('outcome'), observation:observationData(Object.fromEntries(data)),
      count:['none','unvisited'].includes(data.get('outcome')) ? 0 : Number(data.get('count')), lat:Number(data.get('lat')), lon:Number(data.get('lon')),
      habitat:data.get('habitat'), plants:data.get('plants'), notes:data.get('notes'),
      visibility:data.get('visibility'),
      photos:photos.length || data.has('removePhotos') ? photos : previous?.photos || [],
    };
    if (entry.outcome === 'found') {
      if (!entry.kind) throw new Error(t('journal.needKind'));
      if (entry.count < 1) throw new Error(t('outcome.needCount'));
    }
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

function addOptions(select, variants, prefix, empty = false) {
  if (empty) select.add(new Option('—', ''));
  variants.forEach(value => select.add(new Option(t(prefix+value), value)));
}

function initObservationForm() {
  addOptions(fields.outcome,outcomes,'outcome.');
  addOptions($('season-region'),['other','kraichgau'],'value.');
  $('season-region').addEventListener('change', renderLocalRadar);
  for (const [name,type] of Object.entries(observationFields)) {
    const label = node('label',t('obs.'+name));
    const input = node(Array.isArray(type) ? 'select' : 'input');
    input.name = name;
    if (Array.isArray(type)) addOptions(input,type,name === 'event' ? 'event.' : 'value.',true);
    else {
      input.type = type === 'elevation' ? 'number' : type;
      if (input.type === 'number') input.step = 'any';
      if (type === 'number') input.min = '0';
      if (name === 'disturbedPercent') input.max = '100';
    }
    label.append(input);
    $('observation-fields').append(label);
  }
}

function renderLocalRadar() {
  const radius = Number($('radius').value);
  const {phase,reason,sample} = seasonPhase(entries,$('season-region').value,clock(),point,radius);
  $('season-result').replaceChildren(node('strong',t('season.'+phase)),
    node('p',t('season.'+reason,{days:format(phenologyMaxAge,0)})),
    ...(sample ? [node('p',t('season.sample',{
      event:t('event.'+sample.observation.event),date:displayDate(sample.date),
    }))] : []));
  const {counts,years} = summarizeVisits(entries,point,radius);
  const line = values => outcomes.filter(key => values[key]).map(key => t('outcome.'+key)+': '+format(values[key],0)).join(' · ');
  const text = line(counts);
  $('visit-summary').replaceChildren(node('p',text || t('status.historyEmpty')),
    ...Object.keys(years).sort().reverse().map(year => node('p',year+' · '+line(years[year]))));
}

translateDocument(document);
initObservationForm();
initializeEnvironmentView(() => point,displayDate);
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
$('photo-archive').append(card(t('beta.archive'), node('p', t('beta.archiveNote')),
  gallery(archivePhotos.map(id => 'photos/' + id + '.jpg'))));
$('knowledge').append(...publishedKnowledge.map(([id, count, evidence]) => {
  const key = 'knowledge.' + id;
  const paragraphs = Array.from({length:count}, (_, index) => node('p', t(key + '.p' + (index + 1))));
  return card(t(key + '.title'), ...(evidence ? [node('strong',t('evidence.'+evidence))] : []), ...paragraphs);
}));
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline mode unavailable', error));
