import {prepareLeaflet, tileUrl} from './map-assets.js';
import {initExperiences} from './experiences.js';
import {imagesFor} from './image-catalog.js';
import {readLocation, saveLocation, validCoordinates} from './location-state.js';
import {initializeEnvironmentView} from './environment-view.js';
import {observationData, observationFields, outcomes, phenologyMaxAge, regions, seasonPhase, summarizeVisits, visitOutcome} from './observations.js';
import {availableLanguages, language, languages, locale, preference, quantity, savePreference, t, translateDocument} from './i18n.js';
import {cellCenter, communityEnabled, communitySpecies, getCommunity, getReports, publishReport, reportReference, signIn, speciesForName, withdrawReport} from './community.js';
import {groups, references, tables} from './knowledge.js';
import {species} from './species.js';
import {searchPlaces} from './radar.js';
import {areaEnvironment, findHabitats, floodplainSeason, floodplainSeasonFields, floodplainSite, floodplainSiteFields, growthIndex, habitatColors, habitatSpecies, loadHabitatDetails, recentHabitatWeather} from './habitat.js';
import {mergeEntries, readEntries, readPhotos, writeEntries} from './journal.js';

const $ = id => document.getElementById(id);
const journal = $('entry-form');
const fields = journal.elements;
const maps = {};
const pendingMaps = new Map();
const searchLocation = readLocation();
let point = searchLocation.point;
let activeMap;
let syncingMap = false;
let habitatItems = [];
let publicRows = [];
let communitySession;
let refreshExperiences;
let ownedReports = [];
let communityBusy = false;
let editing;
let entries = [];
let scanController;
let detailController;
const habitatDetails = new Map();
let habitatResults;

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
    image.width = 210;
    image.height = 180;
    image.decoding = 'async';
    image.loading = 'lazy';
    const preview = /^(photos|bilder)\/.+\.(jpg|png)$/.test(src)
      ? src.replace(/\.(jpg|png)$/,'.webp') : null;
    if (preview) {
      image.sizes = '(max-width: 300px) calc(90vw - 62px), 210px';
      image.srcset = [210,420].map(width => `previews/v1/${width}/${preview} ${width}w`).join(', ');
      image.onerror = () => {
        image.onerror = null;
        image.removeAttribute('srcset');
        image.src = src;
      };
      image.src = 'previews/v1/210/'+preview;
    } else {
      image.src = src;
    }
    image.alt = title;
    const open = () => {
      const dialog = $('photo-dialog');
      const large = dialog.querySelector('img');
      large.src = src;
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

function ensureMap(key, click) {
  if (maps[key] || pendingMaps.has(key)) return;
  const container = $(key === 'radar' ? 'map' : 'journal-map');
  container.textContent = '';
  const pending = prepareLeaflet(key === 'radar').then(() => {
    initMap(key,click);
    if (!maps[key]) return;
    renderEntryMarkers([maps[key]]);
    if (activeMap === key) syncViewport();
  }).catch(() => {
    container.textContent = t('map.unavailable');
  }).finally(() => pendingMaps.delete(key));
  pendingMaps.set(key,pending);
}

function initMap(key, click) {
  const container = $(key === 'radar' ? 'map' : 'journal-map');
  let map;
  try {
    if (window.L) {
      map = L.map(container, {zoomControl:false, fadeAnimation:key !== 'radar'});
      map.setView(searchLocation.center, searchLocation.zoom);
      configureMap(key, map, click);
      return;
    }
  } catch (error) {
    delete maps[key];
    if (map) {
      try { map.remove(); }
      catch (cleanupError) { console.warn('Map cleanup failed', cleanupError); }
    }
    console.warn('Map initialization failed', error);
  }
  container.textContent = t('map.unavailable');
}

function configureMap(key, map, click) {
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
  map.on('popupopen', ({popup}) => {
    popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t('map.closePopup'));
  });
  L.control.zoom({zoomInTitle:t('map.zoomIn'), zoomOutTitle:t('map.zoomOut')}).addTo(map);
  const tiles = L.tileLayer(tileUrl, {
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
  map.on('click', event => {
    const wrapped = event.latlng.wrap();
    click([wrapped.lat, wrapped.lng]);
  });
  map.on('moveend', () => {
    if (syncingMap || activeMap !== key) return;
    const center = map.getCenter().wrap();
    searchLocation.center = [center.lat,center.lng];
    searchLocation.zoom = map.getZoom();
    saveLocation(searchLocation);
    if (maps[key]?.publicSites) refreshPublicFindings(map);
  });
  maps[key] = {map, entries:L.layerGroup().addTo(map), sites:L.layerGroup().addTo(map), habitatLayers:new Map()};
  maps[key].zero = L.layerGroup().addTo(map);
  if (key === 'journal') {
    L.control.layers({}, {
      [t('journal.resultsLayer')]:maps.journal.entries, [t('journal.zeroLayer')]:maps.journal.zero,
    }).addTo(map);
  }
  if (communityEnabled) maps[key].publicSites = L.layerGroup().addTo(map);
  syncSearchOverlay(maps[key]);
  renderHabitatMarkers();
  renderPublicMarkers();
  if (key === 'journal' && fields.lat.value !== '' && fields.lon.value !== '') renderDraftMarker();

}

function mapDot(layer, coords, color, label, content = node('span',label), offset = [0,0], isPublic = false) {
  const dot = node('span','','find-marker-dot');
  dot.style.setProperty('--marker-color',color);
  const icon = L.divIcon({
    className:'find-marker' + (isPublic ? ' public-find' : ''),
    html:dot, iconSize:[36,36], iconAnchor:[18-offset[0],18-offset[1]], popupAnchor:[offset[0],offset[1]-12],
  });
  return L.marker(coords,{icon,title:label,alt:label,riseOnHover:true})
    .addTo(layer).bindPopup(content,{autoPan:!isPublic});
}

function renderPublicMarkers() {
  const groups = new Map();
  for (const row of publicRows) {
    if (!Object.hasOwn(communitySpecies,row.species_code)) continue;
    const key = row.cell_lat + '/' + row.cell_lon;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  Object.values(maps).forEach(({publicSites}) => {
    if (!publicSites) return;
    publicSites.clearLayers();
    for (const rows of groups.values()) rows.forEach((row,index) => {
      const popup = node('div','','find-popup');
      popup.append(node('strong',row.german_name),node('p',row.scientific_name),
        node('p',t('community.grid',{region:row.region})));
      const offset = [(index-(rows.length-1)/2)*38,-38];
      mapDot(publicSites,cellCenter(row.cell_lat,row.cell_lon),communitySpecies[row.species_code].color,
        row.german_name,popup,offset,true);
    });
  });
}

function communityStatus(message) {
  document.querySelectorAll('.community-status').forEach(status => { status.textContent = message; });
}

let publicRun = 0;
async function refreshPublicFindings(map) {
  const run = ++publicRun;
  if (map.getZoom() < 8) {
    publicRows = [];
    renderPublicMarkers();
    communityStatus(t('public.zoom'));
    return;
  }
  try {
    const rows = await getCommunity(map.getBounds());
    if (run !== publicRun) return;
    if (JSON.stringify(rows) !== JSON.stringify(publicRows)) {
      publicRows = rows;
      renderPublicMarkers();
    }
    communityStatus(rows.length === 200 ? t('public.limit',{count:format(rows.length,0)}) : '');
  } catch {
    if (run === publicRun) communityStatus(t('public.unavailable'));
  }
}

function refreshVisibleCommunity() {
  const map = maps[activeMap]?.map;
  if (communityEnabled && map) refreshPublicFindings(map);
}

function syncSearchOverlay(target) {
  if (!target.center) {
    target.center = L.marker(point, {title:t('map.marker'), alt:t('map.marker'), interactive:false}).addTo(target.map);
    target.circle = L.circle(point, {color:'#517e52', fillOpacity:.1, interactive:false}).addTo(target.map);
  }
  target.center.setLatLng(point);
  target.circle.setLatLng(point).setRadius(searchLocation.radius * 1000);
}

function syncViewport() {
  const target = maps[activeMap];
  if (!target) return;
  const {map,publicSites} = target;
  syncingMap = true;
  try {
    map.invalidateSize({pan:false});
    map.setView(searchLocation.center, searchLocation.zoom, {animate:false});
  } finally { syncingMap = false; }
  if (publicSites) refreshPublicFindings(map);
}

function showSearchPoint() {
  const status = [searchLocation.label, point.map(n => format(n,5)).join(' / '),
    t('map.source.'+searchLocation.source), t('unit.distance',{value:format(searchLocation.radius,0)})].filter(Boolean).join(' · ');
  $('coords').textContent = status;
  $('journal-search-point').textContent = status;
  Object.values(maps).forEach(syncSearchOverlay);
}

function setPoint(coords, {source = 'manual', label = ''} = {}) {
  if (!validCoordinates(coords)) return;
  point = searchLocation.point = coords;
  searchLocation.center = coords;
  searchLocation.source = source;
  searchLocation.label = label;
  saveLocation(searchLocation);
  showSearchPoint();
  syncViewport();
  for (const id of ['weather-result','terrain-result','archive-result']) $(id).replaceChildren();
  renderLocalRadar();
  clearHabitats();
}

const habitatThresholds = {unknown:0,conditional:1,good:3,high:6};
const habitatTargetsKey = 'morelscout.habitat-targets.v1';

function habitatName(item) {
  return item.tags['name:'+language] || item.tags.name || t('habitat.type.'+item.kind);
}
const speciesToShow = () => $('habitat-species').value === 'all' ? habitatSpecies : [$('habitat-species').value];

function renderHabitatMarkers() {
  const visible = new Set(habitatItems.map(item => item.id));
  for (const [key,{sites,habitatLayers}] of Object.entries(maps)) {
    for (const [id,{layer}] of habitatLayers) {
      if (visible.has(id)) continue;
      sites.removeLayer(layer);
      habitatLayers.delete(id);
    }
    for (const item of habitatItems) {
      const previous = habitatLayers.get(item.id);
      if (previous?.geometry === item.geometry && previous?.grade === item.grade) continue;
      if (previous) sites.removeLayer(previous.layer);
      const style = {color:habitatColors[item.grade],weight:2,fillOpacity:.36};
      const layer = (item.geometry ? L.geoJSON(item.geometry,{style,bubblingMouseEvents:false})
        : L.circleMarker(item.point,{...style,bubblingMouseEvents:false,radius:6,dashArray:'2 2'})).addTo(sites);
      const label = habitatName(item);
      layer.bindTooltip(node('span',label));
      const open = () => {
        if (key === 'journal') location.hash = '#radar';
        showHabitat(item);
      };
      layer.on('click',open);
      const makeAccessible = pathLayer => {
        const path = pathLayer.getElement();
        if (!path) return;
        path.setAttribute('tabindex','0');
        path.setAttribute('role','button');
        path.setAttribute('aria-label',label);
        path.addEventListener('keydown',event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
          }
        });
      };
      if (item.geometry) layer.eachLayer(makeAccessible);
      else makeAccessible(layer);
      habitatLayers.set(item.id,{layer,geometry:item.geometry,grade:item.grade});
    }
  }
}

function clearHabitatDetail() {
  detailController?.abort();
  detailController = null;
  $('habitat-detail').replaceChildren();
}

function clearHabitats() {
  scanController?.abort();
  scanController = null;
  clearHabitatDetail();
  habitatDetails.clear();
  habitatResults = null;
  $('scan').disabled = false;
  $('habitat-preview').hidden = true;
  for (const id of ['habitats','habitat-status','habitat-progress']) $(id).replaceChildren();
  habitatItems = [];
  renderHabitatMarkers();
}

function renderHabitatResults() {
  if (!habitatResults) return;
  const selected = speciesToShow();
  const threshold = habitatThresholds[$('habitat-minimum').value];
  const covered = new Set([...habitatDetails.values()].flatMap(item =>
    item.memberIds.map(id => item.kind+'/'+id)));
  habitatItems = habitatResults.items.map(item => habitatDetails.get(item.id) ?? item)
    .filter(item => !covered.has(item.kind+'/'+item.id))
    .map(item => {
      const best = selected.map(species => item.ratings[species]).sort((a,b) => b.index-a.index)[0];
      return {...item,grade:best.grade,index:best.index};
    }).filter(item => item.index >= threshold)
    .sort((a,b) => b.index-a.index || a.km-b.km);
  renderHabitatMarkers();
  const limited = habitatResults.incomplete;
  $('habitat-preview').hidden = !habitatResults.items.some(item => !item.geometry && !habitatDetails.get(item.id)?.geometry);
  $('habitat-status').textContent = habitatItems.length
    ? quantity(limited ? 'habitat.resultsLimited' : 'habitat.results',habitatItems.length)
    : scanController ? '' : t(limited ? 'habitat.emptyPartial' : 'habitat.empty');
  if (habitatResults.catalogVersion) $('habitat-status').append(' '+t(habitatResults.catalogPartial ? 'habitat.catalogPartial' : 'habitat.catalogVersion',{version:habitatResults.catalogVersion}));
  if (habitatResults.catalogVersion?.includes('brandenburg-')) {
    const isFloodplain = item => item.catalogKind === 'floodplain';
    const hidden = habitatResults.items.filter(isFloodplain).length - habitatItems.filter(isFloodplain).length;
    if (hidden > 0) $('habitat-status').append(' '+quantity('habitat.filteredFloodplain',hidden));
  }
  if (habitatResults.oldestCache) {
    $('habitat-status').append(' '+t('habitat.cachedDate',{date:displayDate(new Date(habitatResults.oldestCache).toISOString())}));
  }
  if (habitatItems.length && !maps.radar) $('habitats').closest('details').open = true;
  $('habitats').replaceChildren(...habitatItems.map(item => card(habitatName(item),
    node('p',t('habitat.'+item.grade)+(item.contextComplete ? '' : ' · '+t('habitat.provisional'))),
    button(t('habitat.selectArea'),() => {
      if (maps.radar) maps.radar.map.setView(item.point,Math.max(13,maps.radar.map.getZoom()));
      showHabitat(item);
    }))));
}

function readTargets() {
  try {
    const value = JSON.parse(localStorage.getItem(habitatTargetsKey));
    return Array.isArray(value) ? value.filter(item => typeof item?.id === 'string' && validCoordinates(item.point)) : [];
  } catch { return []; }
}

function writeTargets(targets) {
  try {
    localStorage.setItem(habitatTargetsKey,JSON.stringify(targets));
    renderHabitatTargets();
    return true;
  } catch {
    $('habitat-targets').prepend(node('p',t('habitat.targetError')));
    return false;
  }
}

function renderHabitatTargets() {
  const targets = readTargets();
  $('habitat-targets').replaceChildren(...targets.map(target => {
    const row = node('div','','habitat-target-row');
    row.append(button(target.label,() => setPoint(target.point,{label:target.label})),
      button(t('habitat.targetDelete'),() => writeTargets(readTargets().filter(item => item.id !== target.id))));
    return row;
  }));
  if (!targets.length) $('habitat-targets').append(node('p',t('habitat.targetsEmpty')));
}

function floodplainAssessment() {
  const fieldset = node('fieldset');
  const summary = node('div');
  const observations = {};
  fieldset.append(node('legend',t('floodplain.observations')),node('p',t('floodplain.note')));
  const render = () => {
    const clues = Object.entries(floodplainSite(observations));
    summary.replaceChildren(node('h4',t('floodplain.site')),
      ...(clues.length ? clues.map(([key,yes]) => node('p',t('floodplain.'+key)+' · '+t(yes?'floodplain.yes':'floodplain.no')))
        : [node('p',t('floodplain.unknown'))]),
      ...(observations.denseGround === true ? [node('p',t('floodplain.denseGroundNote'))] : []),
      node('h4',t('habitat.growth')),node('p',t('floodplain.'+floodplainSeason(observations))));
  };
  for (const key of [...floodplainSiteFields,...floodplainSeasonFields]) {
    const label = node('label',t('floodplain.'+key));
    const input = node('select');
    for (const option of ['unknown','yes','no']) input.add(new Option(t('floodplain.'+option),option));
    input.onchange = () => {
      observations[key] = input.value === 'unknown' ? undefined : input.value === 'yes';
      render();
    };
    label.append(input);
    fieldset.append(label);
  }
  fieldset.append(summary);
  render();
  return fieldset;
}

function officialSoilMaps() {
  const sources = [
    ['habitat.bw.geology','https://maps.lgrb-bw.de/?app=lgrb&view=lgrb_geola_geo'],
    ['habitat.bw.soil','https://maps.lgrb-bw.de/?app=lgrb&view=lgrb_geola_bod'],
  ];
  const links = sources.map(([label,url]) => {
    const link = node('a',t(label));
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const row = node('p');
    row.append(link);
    return row;
  });
  return card(t('habitat.bw.title'),node('p',t('habitat.bw.note')),...links);
}

async function showHabitat(item) {
  detailController?.abort();
  const controller = new AbortController();
  detailController = controller;
  const {signal} = controller;
  item = habitatDetails.get(item.id) ?? item;
  const detail = $('habitat-detail');
  const status = node('p');
  const ratingRows = node('div');
  const fieldAssessment = node('div');
  const evidenceCoverage = node('div');
  const conditions = node('div');
  const selected = speciesToShow();
  const renderRatings = () => {
    const treeTags = [...new Set([item.tags.species,item.tags['species:de'],item.tags.genus,item.tags.trees].filter(Boolean))];
    const leafType = ['broadleaved','mixed','needleleaved'].includes(item.tags.leaf_type) ? item.tags.leaf_type : 'unknown';
    evidenceCoverage.replaceChildren(
      node('p',t(item.catalog ? 'habitat.catalogVegetation' : 'habitat.osmVegetation',{leaf:t('habitat.leaf.'+leafType),trees:treeTags.join(' · ') || t('habitat.unknownMeasurements')})),
      node('p',t(item.catalog ? 'habitat.catalogCoverage' : item.contextComplete ? 'habitat.checkedContext' : 'habitat.provisional')),
      ...(item.catalogCode ? [node('p',t('habitat.catalogLrt',{code:item.catalogCode}))] : []),
      ...(item.catalog && (item.tags.water_nearby === 'yes' || item.tags.ditch_nearby === 'yes')
        ? [node('p',t('habitat.catalogWaterSource'))] : []),
      ...(item.catalogKind === 'coniferMeadow' ? [node('p',t('habitat.catalogTransitionNote'))] : []),
      ...(item.yellowProfile === 'floodplain' && item.catalogKind !== 'floodplain' ? [node('p',t('habitat.floodplainUnconfirmed'))] : []),
      ...(item.oldestCache ? [node('p',t('habitat.cachedDate',{date:displayDate(new Date(item.oldestCache).toISOString())}))] : []));

    ratingRows.replaceChildren(...selected.map(species => {
      const rating = item.ratings[species];
      const profile = species === 'yellow' && item.yellowProfile;
      const labels = [t(communitySpecies[species].label),...(profile ? [t('floodplain.profile.'+profile)] : [])];
      if (item.catalog && !rating.notes.length) {
        return node('p',[...labels,t('habitat.catalogRatingOpen')].join(' · '));
      }
      const notes = rating.notes.map(reason => t((item.nameHints?.includes(reason) ? 'habitat.nameHint.' : 'habitat.reason.')+reason));
      return node('p',[...labels,t('habitat.'+rating.grade),t('habitat.habitatScore',{index:format(rating.index,0)}),
        notes.join(', ') || t('habitat.cupUnknown')].join(' · '));
    }));
    if (selected.includes('yellow') && item.yellowProfile === 'floodplain' && !fieldAssessment.hasChildNodes()) {
      fieldAssessment.append(floodplainAssessment());
    }
  };
  const showUpdate = latest => {
    if (signal.aborted) return;
    item = latest;
    habitatDetails.set(item.id,item);
    renderRatings();
    renderHabitatResults();
  };
  const source = item.catalogSource;
  const sourceLabel = source
    ? node('p',source.attribution+' · '+source.license+' · '+source.date)
    : node('a',t('habitat.geometry'));
  if (source) {
    for (const url of source.links ?? [source.url]) {
      if (!/^https:\/\//.test(url)) continue;
      const link = node('a',new URL(url).hostname);
      link.href = url;
      sourceLabel.append(' · ',link);
    }
  }
  if (!source) sourceLabel.href = 'https://www.openstreetmap.org/'+item.id;
  const save = button(t('habitat.targetSave'),() => {
    const targets = readTargets().filter(target => target.id !== item.id);
    if (writeTargets([...targets,{id:item.id,point:item.point,label:habitatName(item)}])) save.textContent = t('habitat.targetSaved');
  });
  renderRatings();
  detail.replaceChildren(card(habitatName(item),node('p',t(item.catalogKind ? 'habitat.catalog.'+item.catalogKind : 'habitat.type.'+item.kind)),sourceLabel,status,ratingRows,
    node('h3',t('habitat.quality')),evidenceCoverage,node('p',t('habitat.missing')),save,fieldAssessment,conditions,officialSoilMaps()));
  requestAnimationFrame(() => {
    if (!signal.aborted) detail.scrollIntoView({block:'nearest'});
  });
  let environment;
  const loadEnvironment = sample => {
    conditions.textContent = t('habitat.enriching');
    environment = areaEnvironment(sample,signal);
  };
  if (item.geometry && (item.contextComplete || item.catalog)) loadEnvironment(item.point);
  if (!item.contextComplete && !item.catalog) {
    try {
      const latest = await loadHabitatDetails(item,point,{
        signal,progress:stage => { status.textContent = t('habitat.progress.'+stage); },
        onOutline: outline => {
          if (!item.geometry) showUpdate(outline);
          loadEnvironment(outline.point);
        },
      });
      if (signal.aborted) return;
      showUpdate(latest);
      status.textContent = item.contextComplete ? '' : t('habitat.contextPartial');
    } catch {
      if (signal.aborted) return;
      status.textContent = t('habitat.outlineError');
    }
  }
  // Model values require a usable sample from the actual outline.
  if (!item.geometry) return;
  const [weather,terrain,ph] = await (environment ?? areaEnvironment(item.point,signal));
  if (signal.aborted) return;
  const phenology = seasonPhase(entries,$('season-region').value,clock(),item.point,5).phase;
  const floodplainGrowth = item.yellowProfile === 'floodplain' && selected.includes('yellow');
  const growth = growthIndex(weather,floodplainGrowth ? undefined : phenology);
  const recent = recentHabitatWeather(weather);
  const aspect = terrain?.aspect;
  const slopeClue = selected.includes('yellow') && Number.isFinite(aspect)
    ? (phenology === 'early' && aspect >= 135 && aspect <= 225 ? 'earlySlope'
      : phenology === 'late' && (aspect >= 315 || aspect <= 45) ? 'lateSlope' : null)
    : null;
  const unknown = t('habitat.unknownMeasurements');
  conditions.replaceChildren(node('p',t('habitat.sample',{point:item.point.map(value => format(value,4)).join(' / ')})),
    node('p',t('habitat.soilSample',{ph:ph === null ? unknown : format(ph)})),
    ...(terrain ? [node('p',t('habitat.terrainSource',{elevation:format(terrain.elevation,0)}))] : []),
    node('p',terrain ? t('habitat.terrainSample',{
      slope:format(terrain.slope),aspect:terrain.aspect === null ? unknown : format(terrain.aspect,0)+'°',
    }) : t('habitat.terrainMissing')),
    ...(slopeClue && !floodplainGrowth ? [node('p',t('habitat.'+slopeClue))] : []),
    node('h3',t('habitat.growth')),
    node('p',growth.index === null ? unknown : t('habitat.growthScore',{index:growth.index,total:growth.total})),
    node('p',t(floodplainGrowth ? 'floodplain.weatherNote' : 'habitat.growthNote')),
    node('p',t('habitat.growthFields',{temp:format(growth.temp),moisture:format(growth.moisture,3)})),
    node('p',t('habitat.weatherSource')),
    ...(recent ? [
      node('p',t('habitat.weatherPeriod',{from:displayDate(recent.from),to:displayDate(recent.to)})),
      node('p',t('habitat.weatherHistory',{rain:format(recent.rain),air:format(recent.mean),frost:format(recent.frostDays,0)})),
    ] : []),
    ...growth.checks.map(([key,result]) => node('p',t('habitat.growth.'+key)+' · '+t(result?'habitat.growthMet':'habitat.growthNotMet'))));
}

function renderDraftMarker() {
  const target = maps.journal;
  if (!target) return;
  const coords = [fields.lat.valueAsNumber,fields.lon.valueAsNumber];
  if (!validCoordinates(coords)) {
    target.draft?.remove();
    target.draft = null;
    return;
  }
  if (!target.draft) target.draft = L.marker(coords, {title:t('map.findMarker'), alt:t('map.findMarker'), zIndexOffset:100}).addTo(target.map);
  target.draft.setLatLng(coords);
}

function setJournalPoint(coords) {
  clearGpsMetadata();
  fields.lat.value = coords[0].toFixed(5);
  fields.lon.value = coords[1].toFixed(5);
  journalDirty = true;
  renderDraftMarker();
}

function route() {
  const id = location.hash.slice(1);
  const knowledgeGroup = groups.some(([group]) => id === 'wissen-' + group);
  const current = knowledgeGroup ? 'wissen' : ['radar','arten','wissen','fundbuch','community','profil'].includes(id) ? id : 'radar';
  if (current === 'arten' && !$('filters').childElementCount) renderSpecies();
  if (current === 'wissen') renderKnowledge();
  if (knowledgeGroup) document.getElementById(id)?.scrollIntoView();
  if (!CSS.supports('selector(main:has(> section:target))')) {
    document.querySelectorAll('main > section').forEach(section => { section.hidden = section.id !== current; });
  }
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if (current === 'community') refreshExperiences();
  activeMap = current === 'fundbuch' ? 'journal' : current === 'radar' ? 'radar' : undefined;
  if (activeMap === 'journal') renderEntries();
  if (activeMap) ensureMap(activeMap,activeMap === 'radar' ? setPoint : setJournalPoint);
  syncViewport();
}

document.querySelectorAll('[data-gps]').forEach(control => {
  control.onclick = () => {
    const search = control.dataset.gps !== 'journal';
    const status = $(activeMap !== 'journal' ? 'habitat-status' : 'journal-status');
    if (!navigator.geolocation) {
      status.textContent = t('gps.unavailable');
      return;
    }
    control.disabled = true;
    status.textContent = t('gps.loading');
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const position = [coords.latitude, coords.longitude];
      if (search) setPoint(position, {source:'gps'});
      else {
        setJournalPoint(position);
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
      setPoint([Number(item.lat), Number(item.lon)], {label:item.display_name});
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
  searchLocation.radius = radius;
  saveLocation(searchLocation);
  showSearchPoint();
  clearHabitats();
  renderLocalRadar();
};

$('scan').onclick = async () => {
  clearHabitats();
  const controller = new AbortController();
  scanController = controller;
  const status = $('habitat-status');
  const progress = $('habitat-progress');
  $('scan').disabled = true;
  try {
    if (activeMap === 'radar' && maps.radar?.circle) {
      maps.radar.map.fitBounds(maps.radar.circle.getBounds(),{padding:[14,14],animate:false});
    }
    const result = await findHabitats(point,Number($('radius').value),{
      signal:controller.signal,
      progress:stage => { if (scanController === controller) progress.textContent = t('habitat.progress.'+stage); },
      onResults: result => {
        if (scanController !== controller) return;
        habitatResults = result;
        renderHabitatResults();
      },
    });
    if (scanController !== controller) return;
    scanController = null;
    habitatResults = result;
    renderHabitatResults();
  } catch (error) {
    if (scanController !== controller) return;
    scanController = null;
    console.warn('Habitat search failed',error.message);
    status.textContent = t('habitat.overpassError');
  } finally {
    if (!scanController) {
      progress.textContent = '';
      $('scan').disabled = false;
    }
  }
};

const packagePortraits = [
  ['trees','conifers','',[]], ['plants','autumnCrocus','Colchicum autumnale',[]],
  ['gallery','lilyIllustration','',[]], ['gallery','budArchive','',[]],
];
const portraits = [...species, ...packagePortraits.filter(([,id]) => imagesFor(id).length)];

function packageGallery(id) {
  const photos = imagesFor(id);
  if (!photos.length) return [];
  const type = id === 'lilyIllustration' ? 'illustration' : id === 'budArchive' ? 'archive' : null;
  const label = id === 'giantFalseMorel' ? t('images.yellowGiant') : t('species.'+id+'.name');
  return [...(id === 'giantFalseMorel' ? [node('p',label)] : []),
    ...(type ? [node('p',t('images.'+type))] : []),gallery(photos.map(image => image.pfad),label)];
}

const toxicSpecies = new Set(['falseMorel','giantFalseMorel','autumnCrocus']);

function renderSpecies(filter = 'all') {
  const filters = ['all', ...new Set(portraits.map(([category]) => category))];
  $('filters').replaceChildren(...filters.map(category => {
    const control = button(t('filter.' + category), () => renderSpecies(category));
    control.setAttribute('aria-pressed', String(category === filter));
    return control;
  }));
  $('species').replaceChildren(...portraits.filter(([category]) => filter === 'all' || category === filter)
    .map(([category,id,latin,photos]) => {
      const key = 'species.' + id;
      const name = t(key + '.name');
      const plant = category === 'plants' || category === 'trees' || (category === 'habitat');
      const source = node('a', t(plant ? 'species.plantReference' : 'species.reference'));
      const query = encodeURIComponent(latin.split(' ').slice(0,2).join(' '));
      source.href = 'https://www.gbif.org/species/search?q=' + query;
      const toxic = toxicSpecies.has(id);
      const portrait = card(name, node('em', latin),
        ...(toxic ? [node('p',t('species.toxic'),'species-toxicity')] : []),
        node('p',t(key + '.description')),
        ...(latin ? [source] : []),
        ...packageGallery(id),
        ...(photos.length ? [node('p',t('editor.ownerPhoto')), gallery(photos.map(photo => 'photos/' + photo + '.jpg'), name)] : []));
      if (toxic) portrait.classList.add('toxic-species');
      return portrait;
    }));
}

function renderEntryMarkers(layers) {
  for (const layer of layers) {
    layer.entries.clearLayers();
    layer.zero?.clearLayers();
    const places = new Map();
    for (const entry of entries) {
      const key = entry.lat + '/' + entry.lon;
      if (!places.has(key)) places.set(key,[]);
      places.get(key).push(entry.id);
    }
    entries.forEach(entry => {
      const outcome = visitOutcome(entry);
      if (outcome === 'none' && !layer.zero) return;
      const species = communitySpecies[speciesForName(entry.kind)];
      const color = outcome === 'none' ? '#626779' : species?.color ?? '#2879c7';
      const colocated = places.get(entry.lat + '/' + entry.lon);
      const index = colocated.indexOf(entry.id);
      const angle = index * Math.PI * 2 / colocated.length;
      const spread = colocated.length === 1 ? 0 : Math.max(36,colocated.length*6);
      mapDot(outcome === 'none' ? layer.zero : layer.entries, [entry.lat, entry.lon], color,
        [entry.kind, t('outcome.'+outcome), displayDate(entry.date)].filter(Boolean).join(' · '),
        undefined,[Math.cos(angle)*spread,Math.sin(angle)*spread]);
    });
  }
}

function renderEntries() {
  renderEntryMarkers(Object.values(maps));
  renderLocalRadar();
  if (activeMap !== 'journal') return;
  $('entries').replaceChildren(...entries.map(entry => {
    const actions = node('div', '', 'actions');
    actions.append(button(t('journal.edit'), () => startEditing(entry)), button(t('journal.delete'), () => deleteEntry(entry)));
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
      ...(entry.photos.length ? [gallery(entry.photos, entry.kind || outcome)] : []), actions,
      ...(communityEnabled && visitOutcome(entry) === 'found' ? [sharingControls(entry)] : []));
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
  for (const key of ['date','kind','count','habitat','plants','notes']) fields[key].value = entry[key];
  setJournalPoint([entry.lat,entry.lon]);
  fields.lat.value = entry.lat;
  fields.lon.value = entry.lon;
  renderDraftMarker();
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
  renderDraftMarker();
  $('entry-title').textContent = t('journal.new');
  $('cancel-edit').hidden = true;
}

function clearGpsMetadata() {
  fields.gpsAccuracy.value = '';
  fields.elevation.value = '';
}
journal.addEventListener('input', event => {
  journalDirty = true;
  if (['lat','lon'].includes(event.target.name)) {
    clearGpsMetadata();
    renderDraftMarker();
  }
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
      visibility:previous?.visibility ?? 'private',
      ...(previous?.communityOwner ? {communityOwner:previous.communityOwner} : {}),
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

function sharingControls(entry) {
  const wrapper = node('div');
  if (!communitySession) {
    const link = node('a',t('community.signInHint'));
    link.href = '#profil';
    wrapper.append(link);
    return wrapper;
  }
  if (entry.communityOwner && entry.communityOwner !== communitySession.userId) {
    wrapper.append(node('p',t('community.deleteNeedsOwner')));
    return wrapper;
  }
  const label = node('label',t('community.pickSpecies'));
  const species = node('select');
  for (const [code,variant] of Object.entries(communitySpecies)) species.add(new Option(t(variant.label),code));
  species.value = speciesForName(entry.kind) ?? '';
  label.append(species);
  const share = button(t(entry.communityOwner ? 'community.update' : 'community.share'),() => shareEntry(entry.id,species.value));
  share.disabled = !species.value;
  species.onchange = () => { share.disabled = !species.value; };
  wrapper.append(label,share);
  return wrapper;
}

async function runCommunityAction(status, action) {
  if (communityBusy || !communitySession) return false;
  communityBusy = true;
  $('community-logout').disabled = true;
  try {
    await action(communitySession);
    return true;
  } catch {
    $(status).textContent = t('community.failed');
    return false;
  } finally {
    communityBusy = false;
    $('community-logout').disabled = false;
  }
}

async function shareEntry(id, code) {
  if (!Object.hasOwn(communitySpecies,code) || !confirm(t('community.confirmShare'))) return;
  await runCommunityAction('journal-status',async session => {
    const entry = entries.find(item => item.id === id);
    if (!entry || visitOutcome(entry) !== 'found' || (entry.communityOwner && entry.communityOwner !== session.userId)) return;
    const ref = await reportReference(id,session.userId);
    // Preserve the account association before attempting the remote write. A
    // timeout can follow a committed release, so a retry uses the same reference.
    if (!commitEntries(entries.map(item => item.id === id ? {...item, communityOwner:session.userId} : item),'')) return;
    await publishReport(session.token,ref,code,entry.lat,entry.lon);
    refreshVisibleCommunity();
    $('journal-status').textContent = t('community.saved');
    await loadOwnedReports();
  });
}

async function deleteEntry(entry) {
  if (!confirm(t('journal.confirmDelete'))) return;
  if (entry.communityOwner) {
    if (!communitySession || entry.communityOwner !== communitySession.userId) {
      $('journal-status').textContent = t('community.deleteNeedsOwner');
      return;
    }
    const withdrawn = await runCommunityAction('journal-status',async session => {
      await withdrawReport(session.token,await reportReference(entry.id,session.userId));
      ownedReports = await getReports(session.token);
      renderCommunityAccount();
      refreshVisibleCommunity();
    });
    if (!withdrawn) return;
  }
  if (commitEntries(entries.filter(item => item.id !== entry.id),t('journal.deleted')) && editing === entry.id) resetForm();
}

function renderCommunityAccount() {
  $('community-login').hidden = !communityEnabled || Boolean(communitySession);
  $('community-logout').hidden = !communitySession;
  const list = $('community-mine');
  list.hidden = !communitySession;
  list.replaceChildren(node('h3',t('community.manage')));
  if (!ownedReports.length) list.append(node('p',t('community.none')));
  for (const report of ownedReports) {
    const title = [report.german_name,report.scientific_name,t('community.grid',{region:report.region})].join(' · ');
    list.append(node('p',title),button(t('community.withdraw'),async () => {
      if (!confirm(t('community.confirmWithdraw'))) return;
      await runCommunityAction('community-account-status',async session => {
        await withdrawReport(session.token,report.entry_ref);
        ownedReports = ownedReports.filter(item => item.entry_ref !== report.entry_ref);
        const ownerEntries = entries.filter(item => item.communityOwner === session.userId);
        for (const entry of ownerEntries) {
          if (await reportReference(entry.id,session.userId) !== report.entry_ref) continue;
          const next = entries.map(item => item.id === entry.id ? {...item,communityOwner:undefined} : item);
          commitEntries(next,'');
          break;
        }
        renderCommunityAccount();
        refreshVisibleCommunity();
        $('community-account-status').textContent = t('community.withdrawn');
      });
    }));
  }
}

async function loadOwnedReports() {
  ownedReports = await getReports(communitySession.token);
  renderCommunityAccount();
}

function initializeCommunity() {
  for (const legend of document.querySelectorAll('.community-legend')) {
    const entries = node('p','','legend');
    for (const variant of Object.values(communitySpecies)) {
      const entry = node('span',t(variant.label));
      entry.style.setProperty('--dot',variant.color);
      entries.append(entry);
    }
    legend.append(node('p',t('community.markerStyle')),entries);
    if (communityEnabled) legend.append(node('p',t('community.unverified')),button(t('community.refresh'),refreshVisibleCommunity));
  }
  const status = $('community-account-status');
  if (!communityEnabled) status.textContent = t('community.disabled');
  renderCommunityAccount();
  $('community-login').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      const session = await signIn(form.elements.email.value,form.elements.password.value);
      ownedReports = await getReports(session.token);
      communitySession = session;
      renderCommunityAccount();
      renderEntries();
      status.textContent = t('community.signedIn');
    } catch {
      status.textContent = t('community.loginFailed');
    } finally {
      form.elements.password.value = '';
      submit.disabled = false;
    }
  };
  $('community-logout').onclick = () => {
    communitySession = undefined;
    refreshExperiences();
    ownedReports = [];
    status.textContent = '';
    renderCommunityAccount();
    renderEntries();
  };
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
$('habitat-species').replaceChildren(new Option(t('habitat.all'),'all'),
  ...habitatSpecies.map(species => new Option(t(communitySpecies[species].label),species)));
$('habitat-minimum').replaceChildren(new Option(t('habitat.showAll'),'unknown'),
  ...['conditional','good','high'].map(grade => new Option(t('habitat.'+grade),grade)));
for (const id of ['habitat-species','habitat-minimum']) $(id).onchange = () => {
  clearHabitatDetail();
  renderHabitatResults();
};
renderHabitatTargets();
initializeCommunity();
$('radius').value = searchLocation.radius;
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
showSearchPoint();
renderEntries();
function chapterTable(kind) {
  const wrapper = node('div', '', 'table-scroll');
  const table = node('table');
  const header = table.createTHead().insertRow();
  for (const key of ['event','observation']) header.append(node('th',t('editor.table.'+key)));
  const body = table.createTBody();
  for (const id of tables[kind]) {
    const row = body.insertRow();
    const key = 'editor.table.'+kind+'.'+id;
    const label = node('th', t(key+'.key'));
    label.scope = 'row';
    row.append(label,node('td',t(key+'.value')));
  }
  wrapper.append(table);
  return wrapper;
}

function renderChapter([id, count, sources, tableKind]) {
  const key = 'knowledge.' + id;
  const paragraphs = Array.from({length:count}, (_, index) => node('p', t(key + '.p' + (index + 1))));
  const sourceList = node('ul');
  for (const source of sources) {
    const [author,year,title,url] = references[source];
    const item = node('li');
    const link = node('a', title);
    link.href = url;
    item.append(author+' ('+(year ?? t('bio.undated'))+'). ',link);
    sourceList.append(item);
  }
  const chapter = node('article', '', 'card');
  const illustrations = {
    floodplain:['ash','wildGarlic','yellowMorel'],
    phenology:['wildCherry','birch','pear','apple','ash','dandelion'],
    identification:['falseMorel','giantFalseMorel','thimbleCap'],
    halfFreeHabitats:['halfFree'], blackHabitats:['blackMorel'],
    plants:['wildGarlic','autumnCrocus','lilyIllustration'],
  };
  const groups = illustrations[id] ?? [];
  chapter.append(node('h3',t(key + '.title')), ...paragraphs,
    ...(id === 'phenology' && groups.some(group => imagesFor(group).length) ? [node('p',t('images.phenology'))] : []),
    ...groups.flatMap(group => {
      const illustrations = packageGallery(group);
      if (id === 'floodplain' && group !== 'ash') {
        const originals = species.find(([,key]) => key === group)[3];
        illustrations.unshift(gallery(originals.slice(0,1).map(photo => 'photos/'+photo+'.jpg'),t('species.'+group+'.name')));
      }
      return illustrations.length ? [node('h4',t('species.'+group+'.name')), ...illustrations] : [];
    }),
    ...(tableKind ? [chapterTable(tableKind)] : []),
    ...(sources.length ? [node('h4',t('bio.label')), sourceList] : []));
  return chapter;
}

function renderKnowledge() {
  const contents = $('knowledge-contents');
  if (contents.childElementCount) return;
  for (const [group,items] of groups) {
    const title = t('knowledge.group.'+group);
    const section = $('wissen-'+group);
    const heading = node('h2',title);
    heading.id = section.id + '-title';
    section.setAttribute('aria-labelledby',heading.id);
    section.append(heading,...items.map(renderChapter));
    const link = node('a',title);
    link.href = '#' + section.id;
    contents.append(link);
  }
}
refreshExperiences = initExperiences({node,button,card,gallery,displayDate,getSession:() => communitySession});
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(() => {
    const warmPhotos = () => setTimeout(async () => {
      const registration = await navigator.serviceWorker.ready;
      registration.active?.postMessage('cache-original-photos');
    },15000);
    if (document.readyState === 'complete') warmPhotos();
    else window.addEventListener('load',warmPhotos,{once:true});
  }).catch(error => console.warn('Offline mode unavailable',error));
}
