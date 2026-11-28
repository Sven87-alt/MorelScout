import {services} from './config.js';
import {species, indicatorPlants, knowledge} from './species.js';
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
const clock = () => new Date().toLocaleDateString('sv-SE');
const format = (value, digits = 1) => Number.isFinite(value)
  ? value.toLocaleString('de-DE', {maximumFractionDigits:digits}) : '–';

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
    $(id).textContent = 'Karte derzeit nicht erreichbar. GPS und Koordinateneingabe sind weiterhin verfügbar.';
    return;
  }
  const map = L.map(id).setView(point, 11);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  tiles.on('tileerror', () => {
    map.getContainer().setAttribute('aria-label', 'Karte: Kartenkacheln teilweise nicht verfügbar');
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
    status.textContent = 'Zoome weiter hinein, um öffentliche Funde anzuzeigen.';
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
      const state = {pending:'Öffentlich · ungeprüft', confirmed:'Bestätigt', operator_confirmed:'Betreiberbestätigt'}[row.review_state];
      const age = row.historical ? 'Historisch' : 'Aktuell';
      mapDot(publicSites, [Number(row.latitude),Number(row.longitude)], row.review_state === 'pending' ? '#d16a1d' : '#388044',
        [row.species, row.observed_on, state, age].join(' · '));
    }
    status.textContent = rows.length === 200 ? '200 öffentliche Funde angezeigt. Zoome für eine kleinere Auswahl hinein.' : '';
  } catch {
    if (run === publicRun) status.textContent = 'Öffentliche Fundmeldungen derzeit nicht erreichbar.';
  }
}

function setPoint(coords, pan = true) {
  point = coords;
  scanRun++;
  weatherRun++;
  $('coords').textContent = point.map(n => n.toFixed(5)).join(', ');
  $('weather-result').replaceChildren();
  clearHabitats();
  const radar = maps.radar;
  if (!radar) return;
  if (!radar.center) {
    radar.center = L.marker(point).addTo(radar.map);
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
  const target = maps.journal;
  if (!target) return;
  if (!target.center) target.center = L.marker(coords).addTo(target.map);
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
      status.textContent = 'GPS ist in diesem Browser nicht verfügbar.';
      return;
    }
    control.disabled = true;
    status.textContent = 'Standort wird ermittelt …';
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const position = [coords.latitude, coords.longitude];
      if (radar) setPoint(position);
      else setJournalPoint(position, true);
      status.textContent = 'GPS-Standort übernommen.';
      control.disabled = false;
    }, error => {
      status.textContent = error.code === 1 ? 'Standortfreigabe wurde verweigert.' : 'GPS-Standort konnte nicht ermittelt werden.';
      control.disabled = false;
    }, {timeout:12000, maximumAge:30000});
  };
});

$('search').onsubmit = async event => {
  event.preventDefault();
  const output = $('search-results');
  const submit = event.currentTarget.querySelector('button');
  submit.disabled = true;
  output.textContent = 'Suche läuft …';
  try {
    const items = await searchPlaces(new FormData(event.currentTarget).get('place').trim());
    output.replaceChildren(...items.map(item => button(item.display_name, () => {
      setPoint([Number(item.lat), Number(item.lon)]);
      output.replaceChildren(node('p', item.display_name));
    })));
    if (!items.length) output.textContent = 'Kein passender Ort gefunden.';
  } catch {
    output.textContent = 'Ortssuche derzeit nicht erreichbar.';
  } finally {
    submit.disabled = false;
  }
};

$('radius').oninput = event => {
  const radius = Number(event.target.value);
  $('radius-value').textContent = radius + ' km';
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
  status.textContent = 'Landschaftsdaten werden abgefragt …';
  $('scan').disabled = true;
  const soil = soilAt(selected).catch(() => null);
  try {
    const {items, truncated} = await scanHabitat(selected, radius);
    if (run !== scanRun) return;
    status.textContent = items.length
      ? items.length + ' kartierte Suchhinweise' + (truncated ? ' (Auswahl, unvollständig).' : '.')
      : 'Keine passenden Landschaftsmerkmale in den gelieferten Daten.';
    $('habitats').append(...items.map(item => {
      const radar = maps.radar;
      if (radar) mapDot(radar.sites, item.point, '#b28205', item.name);
      return card(item.name,
        node('p', format(item.km) + ' km vom Suchpunkt · OpenStreetMap / Overpass'),
        node('h3','Speisemorchel-Gruppe'), node('p', item.speise.join(' ') || 'Keine passenden Merkmale kartiert.'),
        node('h3','Spitzmorchel-Gruppe'), node('p', item.spitz.join(' ') || 'Keine passenden Merkmale kartiert.'),
        ...(radar ? [button('Auf der Karte', () => radar.map.setView(item.point, 14))] : []));
    }));
    const ph = await soil;
    if (run === scanRun) $('habitats').prepend(card('Boden am Suchpunkt',
      node('p', ph === null ? 'SoilGrids-pH derzeit nicht verfügbar.' : 'SoilGrids, pH in Wasser, 0–5 cm: ' + format(ph)),
      node('p', 'Rastermodell (ca. 250 m). Kalkgehalt und pH der einzelnen Flächen bleiben offen. Waldkante, Bodenfeuchte und aktuelle Witterung vor Ort prüfen.')));
  } catch {
    if (run === scanRun) status.textContent = 'Habitatdaten derzeit nicht erreichbar. Versuche es später oder mit einem kleineren Umkreis.';
  } finally {
    $('scan').disabled = false;
  }
};

$('weather').onclick = async () => {
  const run = ++weatherRun;
  const output = $('weather-result');
  const control = $('weather');
  control.disabled = true;
  output.textContent = 'Wetterdaten werden geladen …';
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
      body.append(row('td', [day, i < 14 ? 'Rückblick' : 'Prognose', format(daily.temperature_2m_mean[i]) + ' °C',
        format(daily.precipitation_sum[i]) + ' mm', format(hourly.soil_temperature_0cm[noon]) + ' °C',
        format(hourly.soil_moisture_0_to_1cm[noon], 3) + ' m³/m³']));
    });
    const head = node('thead');
    head.append(row('th',['Datum','Zeitraum','Luft Ø (2 m)','Niederschlag','Boden (0 cm, 12 Uhr)','Bodenfeuchte (0–1 cm, 12 Uhr)']));
    table.append(head, body);
    const scroll = node('div', '', 'table-scroll');
    scroll.append(table);
    output.replaceChildren(node('p', 'Modellwerte · Zeitzone ' + timezone + ' · Prognose einschließlich heute'), scroll);
  } catch {
    if (run === weatherRun) output.textContent = 'Wetter- oder Bodendaten derzeit nicht verfügbar.';
  } finally {
    control.disabled = false;
  }
};

function renderSpecies(filter = 'Alle') {
  const items = [...species, ...indicatorPlants];
  $('filters').replaceChildren(...['Alle', ...new Set(items.map(item => item[0]))].map(name => {
    const control = button(name, () => renderSpecies(name));
    control.setAttribute('aria-pressed', String(name === filter));
    return control;
  }));
  $('species').replaceChildren(...items.filter(item => filter === 'Alle' || item[0] === filter)
    .map(([,name,latin,description,photos]) => card(name, node('em', latin), node('p', description),
      ...(photos.length ? [gallery(photos.map(id => 'photos/' + id + '.jpg'), name)] : []))));
}

function renderEntries() {
  for (const layer of Object.values(maps)) {
    layer.entries.clearLayers();
    entries.forEach(entry => mapDot(layer.entries, [entry.lat, entry.lon], '#2879c7', entry.kind + ' · ' + entry.date));
  }
  $('entries').replaceChildren(...entries.map(entry => {
    const actions = node('div', '', 'actions');
    actions.append(button('Bearbeiten', () => startEditing(entry)), button('Löschen', () => {
      if (!confirm('Diesen Fund löschen?')) return;
      if (commitEntries(entries.filter(item => item.id !== entry.id), 'Fund gelöscht.') && editing === entry.id) resetForm();
    }));
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const age = entry.date < cutoff.toLocaleDateString('sv-SE') ? 'Historisch (älter als 30 Tage)' : 'Aktuell';
    return card(entry.kind,
      node('p', [entry.date, age, entry.count + ' Exemplare', entry.visibility === 'private' ? 'Privat' : 'Öffentlicher Entwurf · nur lokal'].join(' · ')),
      node('p', entry.lat.toFixed(5) + ', ' + entry.lon.toFixed(5)),
      ...[entry.habitat, entry.plants, entry.notes].filter(Boolean).map(value => node('p', value)),
      ...(entry.photos.length ? [gallery(entry.photos, entry.kind)] : []), actions);
  }));
}

function commitEntries(next, message) {
  try {
    if (!journalReadable) throw new Error('Fundbuch muss wieder lesbar sein.');
    writeEntries(next);
    entries = next;
    renderEntries();
    $('journal-status').textContent = message;
    return true;
  } catch {
    $('journal-status').textContent = 'Speichern fehlgeschlagen. Prüfe Browserspeicher und Fotogröße.';
    return false;
  }
}

function startEditing(entry) {
  editing = entry.id;
  journal.reset();
  for (const key of ['date','kind','count','habitat','plants','notes','visibility']) fields[key].value = entry[key];
  setJournalPoint([entry.lat,entry.lon], true);
  fields.lat.value = entry.lat;
  fields.lon.value = entry.lon;
  $('entry-title').textContent = 'Fund bearbeiten';
  $('cancel-edit').hidden = false;
  journal.scrollIntoView({block:'nearest'});
}

function resetForm() {
  editing = undefined;
  journal.reset();
  fields.date.value = clock();
  $('entry-title').textContent = 'Fund eintragen';
  $('cancel-edit').hidden = true;
}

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
    if (!entry.kind) throw new Error('Bitte eine Pilzart eingeben.');
    const next = previous ? entries.map(item => item.id === entry.id ? entry : item) : [entry, ...entries];
    if (commitEntries(next, 'Fund gespeichert.')) resetForm();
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
  link.download = 'morelscout-fundbuch-' + clock() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

$('restore').onchange = async event => {
  const input = event.currentTarget;
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 8_000_000) throw new Error('Die Sicherung ist zu groß.');
    const backup = JSON.parse(await file.text());
    commitEntries(mergeEntries(entries, backup), 'Sicherung eingelesen.');
  } catch {
    $('journal-status').textContent = 'Sicherung konnte nicht gelesen werden. Bestehende Funde bleiben erhalten.';
  } finally {
    input.value = '';
  }
};

try { entries = readEntries(); }
catch {
  journalReadable = false;
  $('journal-status').textContent = 'Lokaler Speicher konnte nicht gelesen werden.';
}
resetForm();
initMap('radar', setPoint);
setPoint(defaultPoint);
renderEntries();
renderSpecies();
$('knowledge').append(...knowledge.map(([title,...paragraphs]) => card(title, ...paragraphs.map(line => node('p',line)))));
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline-Modus nicht verfügbar', error));
