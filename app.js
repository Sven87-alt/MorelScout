import {buildSeasonOutlook, seasonClock} from './seasonal-outlook.js';
import {mergeMapGroups} from './map-clusters.js';
import {services} from './config.js';
import {openMapInfo,closeMapInfo,showMushroom,isMorel} from './map-info.js';
import {communityBounds as habitatBounds} from './community.js';
import {api as habitatApi} from './community.js';
import {memberSession, requireMember, openMemberMode, logout} from './member-account.js';
import {appConfirm} from './app-dialogs.js';
import {renderAchievements} from './achievements.js';
import {rateCatalogArea} from './habitat.js';
import {morelPin} from './morel-pin.js';
import {installHistoricalFinds,loadHistoricalMapCount} from './historical-finds.js';
import {prepareLeaflet, tileUrl} from './map-assets.js';
import {installRadarCompass} from './radar-compass.js';
import {initExperiences} from './experiences.js';
import {imagesFor} from './image-catalog.js';
import {fungiImages, illustratedProfilePhotos} from './fungi-images.js';
import {editorialPreviews} from './editorial-previews.js';
import {readLocation, saveLocation, validCoordinates} from './location-state.js';
import {initializeEnvironmentView} from './environment-view.js';
import {initializeSeasonView} from './season-view.js';
import {distanceKm, observationData, observationFields, outcomes, regions, visitOutcome} from './observations.js';
import {availableLanguages, currentLanguage, language, languages, locale, preference, quantity, savePreference, t, translateDocument} from './i18n.js';
import {cellCenter, communityEnabled, communitySpecies, getCommunity, getReports, publishReport, reportReference, speciesForName} from './community.js';
import {groups, phenologyPhases, references} from './knowledge.js';
import {indicatorGroups, species, speciesForFilter} from './species.js';
import {lexiconCategories, readLexiconRoute, navigateLexicon, backToLexicon} from './view-history.js';
import {searchPlaces} from './radar.js';
import {cachedHabitatNavigationWays, findHabitats, habitatCategory, habitatColors, habitatNavigationTarget, loadHabitatDetails} from './habitat.js';
import {mergeEntries, readEntries, readPhotos, writeEntries, journalDeletions, rememberJournalDeletions, mergeJournalSync, fetchFindEnvironment, normalizeLocationEvidence, findLocationQuality, filterJournalVisits} from './journal.js';

const $ = id => document.getElementById(id);
const updateSeason = initializeSeasonView($('season-result'));
const journal = $('entry-form');
const fields = journal.elements;
const maps = {};
const pendingMaps = new Map();
const searchLocation = readLocation();
let point = searchLocation.point;
let radarCursor = null;
let radarCursorSource = 'manual';
let activeMap;
let syncingMap = false;
let habitatItems = [];
let publicRows = [];
let communitySession;
let refreshExperiences;
let ownedReports = [];
let communityBusy = false;
let editing;
let locationEvidence=normalizeLocationEvidence(null);
function showLocationEvidence(){const host=$('find-location-quality');if(!host)return;const e=locationEvidence;host.textContent=e.source==='gps'?('GPS · ± '+(e.accuracy===null?'?':Math.round(e.accuracy))+' m · '+(e.accuracy===null||e.accuracy>100?t('ui.app.retryRecommended'):e.accuracy<=20?t('ui.app.veryGood'):e.accuracy<=50?t('ui.app.good'):t('ui.app.limited'))):e.source==='map'?t('ui.app.mapLocationSelected'):e.source==='manual'?t('ui.app.manualCoordinates'):t('ui.app.chooseFindLocation');}
let entries = [];
let scanController;
let detailController;
let detailTrigger;
let currentGps;
const habitatDetails = new Map();
let habitatResults;
let habitatsVisible = false;
const habitatGlyphs={orchard:'<path d="M12 7c-5-5-10 0-8 6s5 8 8 5c3 3 6 1 8-5s-3-11-8-6Z"/><path d="M12 7V3m0 3 5-3"/>',floodplain:'<path d="M3 8q3-4 6 0t6 0t6 0M3 13q3-4 6 0t6 0t6 0M3 18q3-4 6 0t6 0t6 0"/>',transition:'<path d="m12 2-6 7h3l-5 6h6v6h4v-6h6l-5-6h3Z"/>',birch:'<path d="M12 2c-5 0-8 5-8 9s3 5 8 5 8-1 8-5-3-9-8-9ZM12 10v12m-4-9 4 3 4-3"/>'};
function habitatSymbol(category,color){
 const tree=(x,y)=>'<path d="M'+x+' '+y+'v15" stroke="#a57842" stroke-width="3"/><path d="M'+x+' '+(y-12)+'l-8 15h5l-7 9h20l-7-9h5Z" fill="#21834c" stroke="#a4d66c" stroke-width="1"/>';
 const art={floodplain:'<path d="M5 38Q19 27 33 33T44 22L48 35Q33 44 14 48Z" fill="#50c5ed"/><path d="M8 32L12 9M12 20L5 12M12 19L23 7" stroke="#b48b52" stroke-width="5"/><path d="M3 9Q12 0 25 8L22 17L4 18Z" fill="#80c94e"/><path d="M12 39Q24 33 35 36" stroke="#e0f7ff" stroke-width="2" fill="none"/>',orchard:'<path d="M24 39V19M24 28L13 16M24 26L35 15" stroke="#b28a52" stroke-width="5"/><path d="M8 23Q0 11 13 8Q20 0 29 7Q43 4 44 18Q41 29 28 24Q15 31 8 23Z" fill="#78a94c"/>'+[[12,14],[22,9],[32,14],[37,21],[18,23],[27,19]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4.5" fill="#fff1df" stroke="#e9b5b4"/>').join(''),transition:tree(13,19)+tree(33,16)+tree(24,25),birch:[10,24,37].map((x,i)=>'<path d="M'+x+' 39L'+(x+2)+' 5" stroke="#fff4df" stroke-width="6"/><path d="M'+x+' 14h5m-6 10h5m-6 9h5" stroke="#333b35" stroke-width="2"/>').join('')};
 const safe=/^#[0-9a-f]{6}$/i.test(color||'')?color:'#a9d65e';
 return '<svg viewBox="0 0 48 56" width="36" height="42" aria-hidden="true"><defs><clipPath id="hc-'+category+'"><circle cx="24" cy="24" r="20"/></clipPath></defs><path d="M24 54L15 40H33Z" fill="'+safe+'"/><circle cx="24" cy="24" r="23" fill="#102b1b" stroke="'+safe+'" stroke-width="2"/><g clip-path="url(#hc-'+category+')"><path d="M0 37Q24 29 48 37V48H0Z" fill="#588b32"/>'+(art[category]||'<path d="M24 39V10M24 23Q5 24 7 9Q25 7 24 23M24 30Q44 29 41 14Q24 15 24 30" fill="#a5d65f" stroke="#c6e99a" stroke-width="2"/>')+'</g></svg>';
}
function refreshHabitatArtwork(){for(const category of ['orchard','floodplain','transition','birch'])for(const el of document.querySelectorAll('.habitat-'+category+' .habitat-legend-icon'))el.innerHTML=habitatSymbol(category,({orchard:'#ff9b43',floodplain:'#25d9ca',transition:'#c19aff',birch:'#b9e65b'})[category]);}

function syncHabitatAreaNotice() {
  const radar=maps.radar;
  if(!radar)return;
  let notice=$('habitat-area-notice');
  if(!notice){
    notice=document.createElement('p');notice.id='habitat-area-notice';notice.setAttribute('role','status');notice.hidden=true;
    $('habitat-panel').prepend(notice);
  }
  const outside=habitatsVisible && radar.circle && radar.map.distance(radar.map.getCenter(),radar.circle.getLatLng())>radar.circle.getRadius();
  notice.hidden=!outside;
  notice.textContent=outside?(t('ui.app.theMapCenterIsOutsideTheAnalyzedSearchAreaTapTheCrossha')):'';
}
function syncHabitatToggle() {
  refreshHabitatArtwork();
  const control = $('scan');
  for (const id of ['habitat-panel','habitat-legend','habitat-progress','habitat-status','habitats']) { const el=$(id); if(el) el.hidden=!habitatsVisible; }
  control.setAttribute('aria-pressed',String(habitatsVisible));
  const label = t(habitatsVisible ? 'radar.hideHabitats' : 'radar.showHabitats');
  control.setAttribute('aria-label',label);
  control.title = label;
  syncReportedHabitatVisibility();
  syncHabitatAreaNotice();
  if($('radar-map-modal')?.open) scheduleWideHabitats();

}

let journalReadable = false;
let journalOwner;
let journalRevision = 0;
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

function previewImage(src, title, sizes = '(max-width: 300px) calc(90vw - 62px), 210px', editorial = false, customPreview) {
  const image = node('img');
  image.width = 210;
  image.height = 180;
  image.decoding = 'async';
  image.loading = 'lazy';
  const preview = /^(photos|bilder)\/.+\.(jpg|png)$/.test(src)
    ? src.replace(/\.(jpg|png)$/,'.webp') : null;
  if (customPreview) {
    image.src = customPreview;
  } else if (preview) {
    const cropped = editorial && (editorialPreviews.has(src) || src.startsWith('bilder/begleitpflanzen/') || src.startsWith('bilder/commons-zeigerpflanzen/'));
    const [version, widths] = cropped ? ['v2', [240,480]] : ['v1', [210,420]];
    const url = width => `previews/${version}/${width}/${preview}`;
    image.sizes = sizes;
    image.srcset = widths.map(width => `${url(width)} ${width}w`).join(', ');
    image.onerror = () => {
      image.onerror = null;
      image.removeAttribute('srcset');
      image.src = src;
    };
    image.src = url(widths[0]);
  } else {
    image.src = src;
  }
  image.alt = title;
  return image;
}

function openPhoto(src, title, caption = '') {
  const dialog = $('photo-dialog');
  const large = dialog.querySelector('img');
  large.src = src;
  large.alt = title;
  const label = $('photo-caption');
  label.textContent = caption;
  label.hidden = !caption;
  dialog.showModal();
}

function gallery(photos, title, editorial = false) {
  const element = node('div', '', editorial ? 'gallery knowledge-gallery' : 'gallery');
  photos.forEach(src => {
    const image = previewImage(src,title,undefined,editorial);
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
      map = L.map(container, {zoomControl:false, fadeAnimation:key !== 'radar', ...(key==='radar'?{zoomSnap:0,zoomDelta:0.5,touchZoom:true}: {})});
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
    const element=popup.getElement();
    element.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t('map.closePopup'));
    const frame=map.getContainer().closest('.radar-map-frame');frame?.classList.add('morel-popup-open');
    const wrapper=element.querySelector('.leaflet-popup-content-wrapper');
    if(wrapper)wrapper.style.cssText='background:#142a20!important;color:#f5f4e8!important;border:1px solid #728575;border-radius:14px;';
    const content=element.querySelector('.leaflet-popup-content');
    if(content){content.style.cssText='color:#f5f4e8!important;font-size:14px;line-height:1.5;max-width: min(240px,calc(100vw - 90px));max-height:40vh;overflow:auto;';for(const child of content.querySelectorAll('p,span,small,div,li,strong,b,h2,h3'))child.style.setProperty('color',child.matches('strong,b,h2,h3')?'#e8bc60':'#f5f4e8','important');}
    element.querySelector('.leaflet-popup-tip')?.style.setProperty('background','#142a20','important');
    element.querySelector('.leaflet-popup-close-button')?.style.setProperty('color','#e8bc60','important');
  });
  map.on('popupclose',()=>map.getContainer().closest('.radar-map-frame')?.classList.remove('morel-popup-open'));
  L.control.zoom({position:key === 'radar' ? 'bottomright' : 'topleft',zoomInTitle:t('map.zoomIn'), zoomOutTitle:t('map.zoomOut')}).addTo(map);
  const tiles = L.tileLayer(tileUrl, {
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  if (key === 'radar') {
    const imagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom:19, attribution:'Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'});
    const regionalTiles=L.tileLayer(tileUrl,{maxZoom:19,opacity:.65,attribution:'&copy; OpenStreetMap contributors',className:'morel-region-basemap'});
    const regionStyle=document.createElement('style');regionStyle.textContent='.morel-region-basemap{filter:grayscale(.85) saturate(.35) contrast(.8) brightness(1.15)}';document.head.append(regionStyle);
    let baseMode=0;
    const toggle = $('radar-basemap');
    function switchBase(mode) {
      baseMode=mode;
      map.getContainer().style.setProperty('--cluster-opacity', ['0.80','1','1'][mode]);
      map.removeLayer(tiles);map.removeLayer(imagery);map.removeLayer(regionalTiles);
      if(mode===0)imagery.addTo(map);
      if(mode===1)tiles.addTo(map);
      if(mode===2)regionalTiles.addTo(map);
      map.getContainer().style.background='';
      const label=mode===0?(language==='tr'?t('tr.map.satellite'):'Satellitenkarte'):mode===1?(language==='tr'?t('tr.map.street'):'Straßenkarte'):(language==='tr'?t('tr.map.regions'):'Morchelregionen');
      toggle.title=label;toggle.setAttribute('aria-label',label);
      toggle.setAttribute('aria-pressed',String(mode!==1));
      map.fire('morelregionsmode',{only:mode===2});
    }
    toggle.onclick = () => switchBase((baseMode+1)%3);
    $('radar-center').onclick = () => {if(radarCursor){const coords=radarCursor;setPoint(coords,{source:radarCursorSource});}else map.panTo(point);};
    updateRadarCursorControl();
    $('radar-overview').onclick = () => { const circle=maps.radar?.circle; if(circle) map.fitBounds(circle.getBounds(),{padding:[24,24],animate:false}); };
    $('radar-overview').title = t('ui.app.searchAreaOverview');
    $('radar-overview').setAttribute('aria-label',$('radar-overview').title);
    let failures = 0;
    imagery.on('tileload', () => { failures = 0; });
    imagery.on('tileerror', () => { if (baseMode===0 && ++failures >= 6) switchBase(1); });
    switchBase(0);
  } else tiles.addTo(map);
  tiles.on('tileerror', () => {
    map.getContainer().setAttribute('aria-label', t('map.partial'));
  });
  map.on('click', event => {
    const wrapped = event.latlng.wrap();
    if(key==='journal' && $('journal-map-dialog').open && journalOwner){
      if(journal.hidden){resetForm();openJournalTab();}
      click([wrapped.lat,wrapped.lng]);
      $('journal-map-dialog').close();
      requestAnimationFrame(()=>journal.scrollIntoView({block:'start'}));
      return;
    }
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
  map.on('moveend',renderHabitatMarkers);
  if(key==='radar')map.on('zoomend',renderPublicMarkers);
  if(key==='radar')map.on('moveend',syncHabitatAreaNotice);
  maps[key].zero = L.layerGroup().addTo(map);
  if (key === 'radar') { maps.radar.compass = installRadarCompass(L,map); installHistoricalFinds(L,map,$('radar-history'),()=>language,enabled=>syncRadarFindLayers(enabled),()=>[maps.radar.entries,maps.radar.publicSites,maps.radar.confirmedSites].filter(Boolean)); }
  if (key === 'journal') {
    const imagery=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'});
    const control=L.control({position:'topright'});
    control.onAdd=()=>{const toggle=node('button','','journal-basemap-toggle');toggle.type='button';toggle.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/></svg>';let satellite=false;const label=()=>{toggle.title=language==='tr'?(satellite?t('tr.ui.streetMap'):t('tr.ui.satelliteMap')):language==='de'?(satellite?'Straßenkarte anzeigen':'Satellitenkarte anzeigen'):(satellite?'Show street map':'Show satellite map');toggle.setAttribute('aria-label',toggle.title);};label();L.DomEvent.disableClickPropagation(toggle);L.DomEvent.on(toggle,'click',()=>{satellite=!satellite;map.removeLayer(satellite?tiles:imagery);(satellite?imagery:tiles).addTo(map);label();});return toggle;};control.addTo(map);
    const dummy=node('button');dummy.innerHTML='<svg viewBox="0 0 24 24"></svg>';installHistoricalFinds(L,map,dummy,()=>language,()=>{},()=>[],true);
  }
  if (communityEnabled) {maps[key].publicSites = L.layerGroup().addTo(map);maps[key].reportedHabitats=L.layerGroup().addTo(map);}
  maps[key].confirmedSites = L.layerGroup().addTo(map);
  renderConfirmedLocations(maps[key].confirmedSites);
  if(key==='radar'){syncRadarFindLayers(false);syncReportedHabitatVisibility();}
  syncSearchOverlay(maps[key]);
  renderHabitatMarkers();
  renderPublicMarkers();
  if(communityEnabled)refreshPublicFindings(map);
  if(key==='journal')renderJournalPreview();
  if (key === 'journal' && fields.lat.value !== '' && fields.lon.value !== '') renderDraftMarker();

  // The initial route and splash can lay out the map after Leaflet starts.
  // Refresh its bounds when the actual map dimensions become available.
  const container = map.getContainer();
  const resizeObserver = new ResizeObserver(() => {
    if (container.clientWidth && container.clientHeight) map.invalidateSize({pan:false,debounceMoveend:true});
  });
  resizeObserver.observe(container);
  map.once('unload',() => resizeObserver.disconnect());

}

function syncRadarFindLayers(enabled){const radar=maps.radar;if(!radar)return;for(const layer of [radar.entries,radar.zero,radar.publicSites,radar.confirmedSites]){if(!layer)continue;if(enabled){if(!radar.map.hasLayer(layer))layer.addTo(radar.map);}else radar.map.removeLayer(layer);}}

function mapDot(layer, coords, color, label, content = node('span',label), offset = [0,0], isPublic = false, confirmed = false, pinKind = 'morel', speciesCode, latin) {
  const dot = node('span','','find-marker-dot');
  dot.style.setProperty('--marker-color',color);
  const icon = pinKind ? morelPin(L,color,{dashed:isPublic&&!confirmed,offset,kind:pinKind,speciesCode}) : L.divIcon({
    className:'find-marker' + (isPublic ? ' public-find' : ''),
    html:dot, iconSize:[36,36], iconAnchor:[18-offset[0],18-offset[1]], popupAnchor:[offset[0],offset[1]-12],
  });
  if(pinKind && pinKind!=='none'){
    const target=L.latLng(coords), link=node('a',t('ui.app.navigateHere'),'find-navigation');
    link.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:target.lat+','+target.lng,travelmode:'walking'});
    link.target='_blank';link.rel='noopener noreferrer';
    const wrapper=node('div');wrapper.append(content,link);
    if(isPublic&&!confirmed)wrapper.append(node('p',t('ui.app.navigationToThePublishedGridCenterNotTheExactFindLocati')));
    wrapper.append(node('p',t('ui.app.findRecordsDoNotGuaranteeFutureFindsObserveLocalAccessA')));
    content=wrapper;
  }
  const marker=L.marker(coords,{icon,title:label,alt:label,riseOnHover:true}).addTo(layer);
  if(isMorel(speciesCode)){marker.on('click',()=>{if(marker._map)showMushroom(marker._map,speciesCode,latin);});return marker;}
  return marker.bindPopup(content,{autoPan:!isPublic});
}

// Explicitly released operator locations; no journal metadata.
const confirmedLocations = Object.freeze([
  {point:[49.00067,8.74115],species:'yellow',latin:'Morchella esculenta agg.',color:'#a05b00'},
  {point:[49.08719,8.79713],species:'yellow',latin:'Morchella esculenta agg.',color:'#a05b00'},
  {point:[51.85786,13.91543],species:'cup',latin:'Disciotis venosa',color:'#875c38'},
  {point:[49.0639,8.77221],species:'cup',latin:'Disciotis venosa',color:'#875c38'},
  {point:[48.9863,8.77298],species:'cup',latin:'Disciotis venosa',color:'#875c38'},
  {point:[48.99536,8.78439],species:'cup',latin:'Disciotis venosa',color:'#875c38'},
  {point:[49.06428,8.77274],species:'cup',latin:'Disciotis venosa',color:'#875c38'},
  {point:[49.06429,8.77267],species:'yellow',latin:'Morchella esculenta agg.',color:'#a05b00'}
]);
function renderConfirmedLocations(layer) {
  for (const site of confirmedLocations) {
    const name = t(site.species === 'yellow' ? 'species.yellowMorel.name' : 'public.confirmedCup');
    const popup = node('div','','find-popup');
    popup.append(node('strong',name),node('p',site.latin),node('p',t('public.confirmedExact')));
    const offset = site.point[0] === 49.06428 ? [-12,0] : site.point[0] === 49.06429 ? [12,0] : [0,0];
    mapDot(layer,site.point,communitySpecies[site.species]?.color ?? site.color,name,popup,offset,true,true,'morel',site.species,site.latin);
  }
}

let publicHabitats=[];
const reportedHabitatTranslation = new Set(["Streuobstwiese","Eschenbestand","Auwald","Pappelbestand","Birkenwald","Nadelwald-Wiesen-Übergang","Kalkschotterweg","Sonstiges Habitat","Speisemorchel-Gruppe","Spitzmorchel-Gruppe","Käppchenmorchel","Unbekannt"]);
const reportedHabitatColors={'Streuobstwiese':'#ff9b43','Auwald':'#25d9ca','Nadelwald-Wiesen-Übergang':'#c19aff','Birkenwald':'#b9e65b','Eschenbestand':'#e8bc60','Pappelbestand':'#80c6a0','Kalkschotterweg':'#d6d1bc','Sonstiges Habitat':'#a879cf'};
function renderPublicMarkers() {
  const groups = new Map();
  for (const row of publicRows) {
    if (row.species_code==='habitat'||!Object.hasOwn(communitySpecies,row.species_code)) continue;
    const key = row.cell_lat + '/' + row.cell_lon;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  Object.entries(maps).forEach(([key,{map,publicSites,reportedHabitats}]) => {
    if (!publicSites) return;
    publicSites.clearLayers();reportedHabitats?.clearLayers();
    const habitatLabel = value => reportedHabitatTranslation.has(value) ? t('habitat.report.value.'+value.replaceAll(' ','_')) : value;
    for(const row of publicHabitats){
      const coords=row.latitude!=null&&row.longitude!=null?[Number(row.latitude),Number(row.longitude)]:cellCenter(row.cell_lat,row.cell_lon);
      if(key==='radar'&&(map.getZoom()<7||!withinRadarHabitatRadius(coords)))continue;
      if(key==='radar'&&map.getZoom()<15){L.marker(coords,{icon:L.divIcon({className:'habitat-cluster',html:'',iconSize:[30,30],iconAnchor:[15,15]}),title:t('ui.app.habitats')}).addTo(reportedHabitats||publicSites).on('click',()=>map.setView(coords,Math.min(15,map.getZoom()+2)));continue;}
      const types=row.habitat_types?.length?row.habitat_types:['Sonstiges Habitat'];
      const popup=node('div','','find-popup reported-habitat-popup');popup.append(node('strong',t('habitat.report.legend')),node('p',types.map(habitatLabel).join(' · ')),node('p',row.morel_groups?.length?(t('habitat.report.possibleGroups')+': ')+row.morel_groups.map(habitatLabel).join(', '):t('habitat.report.groupsUnknown')),node('p',t('habitat.report.notFind')));
      const symbol=node('span');symbol.style.cssText='display:flex;gap:3px;padding:4px;background:#142a20;border:2px dashed white;border-radius:8px;';for(const type of types){const dot=node('span');dot.style.cssText='width:12px;height:12px;border-radius:3px;background:'+reportedHabitatColors[type];symbol.append(dot);}
      L.marker(row.latitude!=null&&row.longitude!=null?[Number(row.latitude),Number(row.longitude)]:cellCenter(row.cell_lat,row.cell_lon),{icon:L.divIcon({className:'reported-habitat-marker',html:symbol,iconSize:[types.length*15+10,24]}),title:t('habitat.report.legend'),zIndexOffset:2000}).addTo(reportedHabitats||publicSites).on('click',e=>{const marker=e.target,map=marker._map;if(!map)return;const body=node('div','','reported-habitat-body');body.append(node('p',(language==='tr'?t('tr.ui.potentialMorels'):'Potenzielle Morchelvorkommen'),'habitat-species-label'),node('p',row.morel_groups?.map(habitatLabel).join(' · ')||(language==='tr'?t('tr.map.unknown'):'Unbekannt'),'habitat-species-value'));if(currentGps){const km=distanceKm(currentGps,[marker.getLatLng().lat,marker.getLatLng().lng]);body.append(node('p',(km<1?Math.round(km*1000)+' m':format(km)+' km')+(language==='tr'?t('tr.map.away'):' entfernt'),'habitat-distance-value'));}const link=node('a',(language==='tr'?t('tr.map.navigate'):'Navigation starten'),'habitat-navigation-link');const ll=marker.getLatLng();link.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:ll.lat+','+ll.lng,travelmode:'walking'});link.target='_blank';link.rel='noopener noreferrer';const card=openMapInfo(map,{title:types.map(habitatLabel).join(' · '),icon:symbol.cloneNode(true),body,details:node('p',t('habitat.report.notFind'))});card.classList.add('reported-habitat-card');card.append(link);});
    }
    for (const rows of groups.values()) rows.forEach((row,index) => {
      const popup = node('div','','find-popup');
      popup.append(node('strong',turkishSpeciesLabel(row.german_name,row.species_code)),node('p',row.scientific_name),
        node('p',t('community.grid',{region:row.region})));
      const offset = [(index-(rows.length-1)/2)*38,-38];
      mapDot(publicSites,cellCenter(row.cell_lat,row.cell_lon),communitySpecies[row.species_code].color,
        turkishSpeciesLabel(row.german_name,row.species_code),popup,offset,true,false,'morel',row.species_code,row.scientific_name);
    });
  });
}

function syncReportedHabitatVisibility(){const radar=maps.radar;const layer=radar?.reportedHabitats;if(layer){if(habitatsVisible&&!radar.map.hasLayer(layer))layer.addTo(radar.map);else if(!habitatsVisible&&radar.map.hasLayer(layer))radar.map.removeLayer(layer);}const legend=$('reported-habitat-legend');if(legend)legend.hidden=!habitatsVisible||!publicHabitats.length;}
function renderReportedHabitatLegend(){
 const base=$('habitat-legend');if(!base)return;
 let legend=$('reported-habitat-legend');if(!legend){legend=node('div');legend.id='reported-habitat-legend';base.after(legend);}
 legend.replaceChildren();const types=[...new Set(publicHabitats.flatMap(row=>row.habitat_types?.length?row.habitat_types:['Sonstiges Habitat']))];legend.hidden=!habitatsVisible||!types.length;
 if(types.length){legend.append(node('h3',t('habitat.report.legend')));for(const type of types){const item=node('div');item.style.cssText='display:flex;align-items:center;gap:8px;margin:6px 0;';const dot=node('span');dot.style.cssText='width:18px;height:18px;border:2px dashed white;border-radius:4px;background:'+reportedHabitatColors[type];item.append(dot,node('span',t('habitat.report.value.'+type.replaceAll(' ','_'))));legend.append(item);}}
}
function communityStatus(message) {
  document.querySelectorAll('.community-status').forEach(status => { status.textContent = message; });
}

let publicRun = 0;
async function refreshPublicFindings(map) {
  const run = ++publicRun;
  if (map.getZoom() < 8) {
    publicRows = [];publicHabitats=[];
    renderPublicMarkers();renderReportedHabitatLegend();
    communityStatus(t('public.zoom'));
    return;
  }
  try {
    const bounds = map.getBounds();
    const [finds,habitats] = await Promise.allSettled([
      getCommunity(bounds),
      habitatApi('/rest/v1/rpc/community_habitat_precise_feed',{body:habitatBounds(bounds)}),
    ]);
    if (run !== publicRun) return;
    publicRows = finds.status === 'fulfilled' ? finds.value : [];
    publicHabitats = habitats.status === 'fulfilled' ? habitats.value : [];
    renderPublicMarkers();
    renderReportedHabitatLegend();
    communityStatus(finds.status === 'rejected' || habitats.status === 'rejected' ? t('public.unavailable')
      : publicRows.length === 200 ? t('public.limit',{count:format(publicRows.length,0)}) : '');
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
    target.center = L.marker(point, {title:t('map.marker'), alt:t('map.marker'), interactive:target.map === maps.radar?.map,bubblingMouseEvents:false}).addTo(target.map);
    if(target.map === maps.radar?.map) target.center.on('click',()=>{const ll=target.center.getLatLng();const link=node('a',document.documentElement.lang==='de'?'Zum Standort navigieren':t('ui.app.navigateHere'),'find-navigation');link.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:ll.lat+','+ll.lng});link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='white-space:nowrap;overflow-wrap:normal;margin:0;font-size:13px';target.center.bindPopup(link,{minWidth:190,maxWidth:240,className:'cursor-navigation-popup'}).openPopup();});
    target.circle = L.circle(point, {color:target.map === maps.radar?.map ? '#ffffff' : '#517e52', weight:2, fillOpacity:.04, interactive:false}).addTo(target.map);
  }
  target.center.setLatLng(target.map === maps.radar?.map && radarCursor ? radarCursor : point);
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

function updateRadarCursorControl(){const control=$('radar-center');const label=t(radarCursor ? 'radar.confirmCursor' : 'radar.centerCursor');control.title=label;control.setAttribute('aria-label',label);control.setAttribute('aria-pressed',String(!!radarCursor));}
function selectRadarCursor(coords,source='manual'){if(!validCoordinates(coords))return;radarCursor=coords;radarCursorSource=source;maps.radar?.center?.setLatLng(coords);updateRadarCursorControl();}
function setPoint(coords, {source = 'manual', label = ''} = {}) {
  if (!validCoordinates(coords)) return;
  radarCursor=null;updateRadarCursorControl();
  point = searchLocation.point = coords;
  searchLocation.center = coords;
  searchLocation.source = source;
  searchLocation.label = label;
  saveLocation(searchLocation);
  showSearchPoint();
  syncViewport();
  for (const id of ['weather-result','terrain-result','archive-result']) $(id)?.replaceChildren();
  renderLocalRadar();
  if (activeMap === 'radar') updateTerrain(true);
  if (habitatsVisible) scanHabitats(false,true);
  else clearHabitats();

}

const habitatTargetsKey = 'morelscout.habitat-targets.v1';

function habitatName(item) {
  return habitatLabel(item) || habitatType(item);
}

function habitatLabel(item) {
  return item.tags['name:'+language] || item.tags.name;
}
function habitatType(item) {
  if (habitatCategory(item) === 'birch') return t('habitat.catalog.birchWoodland');
  if (item.catalogKind) return t('habitat.catalog.'+item.catalogKind);
  if (item.kind === 'orchard' && item.tags.orchard === 'meadow_orchard') return t('habitat.catalog.orchard');
  if (habitatCategory(item) === 'floodplain') return t('habitat.catalog.potentialFloodplain');
  return t('habitat.type.'+item.kind);
}

const habitatSpeciesByCategory = {
  orchard:['yellow','halfFree'],floodplain:['yellow','halfFree'],transition:['black'],birch:['black'],
};


function isOtherOrchard(item) {
  return item.catalogKind === 'otherOrchard' || (!item.catalogKind && item.kind === 'orchard' && item.tags?.orchard !== 'meadow_orchard');
}

function withinRadarHabitatRadius(coords){const circle=maps.radar?.circle;return L.latLng(coords).distanceTo(circle?circle.getLatLng():L.latLng(point))<=(circle?circle.getRadius():searchLocation.radius*1000);}
function habitatClusterSpacing(zoom){return 88*Math.pow(44/88,Math.max(0,Math.min(1,(zoom-7)/7)));}
function groupHabitatItems(items,map,zoom){
  const spacing=habitatClusterSpacing(zoom), cells=new Map();
  for(const item of items){const p=map.project(item.point,zoom),key=Math.floor(p.x/spacing)+'/'+Math.floor(p.y/spacing);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(item);}
  return mergeMapGroups(cells.values(),item=>{const p=L.latLng(item.point);return [p.lat,p.lng];},p=>map.project(p,zoom));
}
function renderHabitatMarkers() {
  if(document.getElementById('radar-map-modal')?.open) scheduleWideHabitats();
  for (const [key,{map,sites,habitatLayers}] of Object.entries(maps)) {
    if(key==='radar' && document.getElementById('radar-map-modal')?.open) continue;
    const displayed = (key === 'radar' && (!habitatsVisible || map.getZoom()<7) ? [] : habitatItems).filter(item => (key!=='radar'||withinRadarHabitatRadius(item.point)) && (!isOtherOrchard(item) || map.getZoom() >= 11));
    const clustered=key==='radar' && map.getZoom()<15;
    if(clustered){
      sites.clearLayers();habitatLayers.clear();
      const bounds=map.getBounds().pad(.1);
      for(const group of groupHabitatItems(displayed.filter(item=>bounds.contains(item.point)),map,map.getZoom())){const n=group.length,center=[group.reduce((a,x)=>a+L.latLng(x.point).lat,0)/n,group.reduce((a,x)=>a+L.latLng(x.point).lng,0)/n];L.marker(center,{icon:L.divIcon({className:'habitat-cluster',html:'<span>'+n+'</span>',iconSize:[30,30],iconAnchor:[15,15]}),bubblingMouseEvents:false,title:t('ui.app.habitats')}).addTo(sites).on('click',()=>map.setView(center,Math.min(15,map.getZoom()+2)));}
      continue;
    }
    if(!habitatLayers.size)sites.clearLayers();
    const visible = new Set(displayed.map(item => item.id));
    for (const [id,{layer}] of habitatLayers) {
      if (visible.has(id)) continue;
      sites.removeLayer(layer);
      habitatLayers.delete(id);
    }
    for (const item of displayed) {
      const previous = habitatLayers.get(item.id);
      const category = habitatCategory(item);
      const secondary = isOtherOrchard(item);
      const overview = key === 'radar' && map.getZoom() < 14;
      const markerMode = overview || !item.geometry;
      if (previous?.geometry === item.geometry && previous?.category === category && previous?.markerMode === markerMode) continue;
      if (previous) sites.removeLayer(previous.layer);
      const color = ({orchard:'#ff9b43',floodplain:'#25d9ca',transition:'#c19aff',birch:'#b9e65b'})[category] || habitatColors[category];
      const style = {color,weight:secondary ? 2 : 3,fillColor:color,fillOpacity:secondary ? .48 : .65,opacity:1};
      const layer = (markerMode
        ? L.marker(item.point,{icon:L.divIcon({className:'habitat-symbol',html:habitatSymbol(category,color),iconSize:[36,42],iconAnchor:[18,40]}),bubblingMouseEvents:false,keyboard:true})
        : L.featureGroup([L.geoJSON(item.geometry,{style,bubblingMouseEvents:false}),L.marker(item.point,{icon:L.divIcon({className:'habitat-symbol',html:habitatSymbol(category,color),iconSize:[36,42],iconAnchor:[18,40]}),bubblingMouseEvents:false,keyboard:true})])).addTo(sites);
      const label = habitatName(item);
      layer.bindTooltip(node('span',label));
      const open = trigger => {
        if (key === 'journal') location.hash = '#radar';
        showHabitat(item,trigger);
      };
      layer.on('click',event => open(event.originalEvent?.target));
      const makeAccessible = pathLayer => {
        if(typeof pathLayer.getElement!=='function'){pathLayer.eachLayer?.(makeAccessible);return;}
        const path = pathLayer.getElement();
        if (!path) return;
        path.setAttribute('tabindex','0');
        path.setAttribute('role','button');
        path.setAttribute('aria-label',label);
        path.addEventListener('keydown',event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open(path);
          }
        });
      };
      if (!markerMode) layer.eachLayer(makeAccessible);
      else makeAccessible(layer);
      habitatLayers.set(item.id,{layer,geometry:item.geometry,category,markerMode});
    }
  }
}

function highlightHabitat(item) {
  const radar = maps.radar;
  if (!radar) return;
  radar.selection?.remove();
  radar.selection = null;
  if (!item) return;
  const options = {color:'#152f25',weight:4,fill:false,interactive:false};
  radar.selection = (item.geometry ? L.geoJSON(item.geometry,{...options,style:options})
    : L.circleMarker(item.point,{...options,radius:10})).addTo(radar.map);
}

function clearHabitatDetail(restoreFocus = false) {
  detailController?.abort();
  detailController = null;
  highlightHabitat();
  const detail = $('habitat-detail');
  detail.hidden = true;
  detail.replaceChildren();
  if (restoreFocus) detailTrigger?.focus({preventScroll:true});
  detailTrigger = null;
}

function clearHabitats() {
  scanController?.abort();
  scanController = null;
  clearHabitatDetail();
  habitatDetails.clear();
  habitatResults = null;
  habitatsVisible = false;
  syncHabitatToggle();
  $('scan').disabled = false;
  $('scan').removeAttribute('aria-busy');
  $('habitat-preview').hidden = true;
  for (const id of ['habitats','habitat-status','habitat-progress']) $(id).replaceChildren();
  habitatItems = [];
  renderHabitatMarkers();
}

function renderHabitatResults() {
  if (!habitatResults) return;
  habitatItems = habitatResults.items.filter(item => ['orchard','floodplain','transition','birch'].includes(habitatCategory(item))).sort((a,b) => a.km-b.km);
  renderHabitatMarkers();
  const limited = habitatResults.incomplete;
  $('habitat-preview').hidden = !habitatItems.some(item => !item.geometry && !habitatDetails.get(item.id)?.geometry);
  $('habitat-status').textContent = habitatItems.length || scanController ? '' : t(limited ? 'habitat.emptyPartial' : 'habitat.empty');
  if (habitatResults.catalogUnavailable) $('habitat-status').textContent = t('ui.app.noHabitatCatalogDataAvailableForThisSearchAreaOrTheData');
  if (habitatItems.length) {
    $('habitat-status').textContent = `${format(habitatItems.length,0)} ${t('ui.app.potentialHabitatsWithinSearchRadius')}${limited ? (t('ui.app.ncompleteData')) : ''}`;

  }
  $('habitats').replaceChildren(...habitatItems.map(item => card(habitatName(item),
    node('p',[habitatLabel(item) && habitatType(item),t('unit.distance',{value:format(item.km)})].filter(Boolean).join(' · ')),
    button(t('habitat.selectArea'),event => {const dialog=$('habitat-results-dialog');if(dialog.open)dialog.close();showHabitat(item,$('habitat-status'));}))));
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
    row.append(button(target.label,() => {setPoint(target.point,{label:target.label});location.hash='#radar';},'secondary home-target-open'),
      button(t('habitat.targetDelete'),() => writeTargets(readTargets().filter(item => item.id !== target.id))));
    return row;
  }));
  if (!targets.length) $('habitat-targets').append(node('p',t('habitat.targetsEmpty')));
  $('habitat-targets').append(button('+ '+t('radar.selectPoint'),()=>{location.hash='#radar';},'secondary home-target-add'));
}

async function showHabitat(item,trigger) {
  closeMapInfo();
  detailController?.abort();
  const controller = new AbortController();
  detailController = controller;
  detailTrigger = trigger;
  const {signal} = controller;
  item = habitatDetails.get(item.id) ?? item;
  const detail = $('habitat-detail');
  const status = node('p');
  status.setAttribute('role','status');
  const type = node('p');
  const explanation = node('p');
  const interested = node('p','','habitat-species-value');const speciesLabel=node('p',language==='tr'?t('tr.ui.potentialMorels'):language==='de'?'Potenzielle Morchelvorkommen':language==='fr'?'Morilles potentielles':'Potential morels','habitat-species-label');
  const distance = node('p');
  const gpsDistance = node('p','','habitat-distance-value');
  gpsDistance.setAttribute('role','status');
  const targetNotice = node('p');
  const navigate = node('a',language==='tr'?t('tr.ui.startNavigation'):language==='de'?'➤  Navigation starten':language==='fr'?'➤  Démarrer la navigation':'➤  Start navigation','habitat-navigation-link');
  navigate.target = '_blank';
  navigate.rel = 'noopener noreferrer';
  let gpsStatus = '';
  const locate = button(t('gps.myLocation'),() => {
    locate.disabled = true;
    gpsStatus = t('gps.loading');
    updateGpsDistance();
    requestHabitatGps().then(position => {
      if (signal.aborted) return;
      currentGps = position;
      gpsStatus = '';
      updateGpsDistance();
    }).catch(error => {
      if (signal.aborted) return;
      gpsStatus = t('habitat.navigationGps')+' '+t(error.message);
      updateGpsDistance();
    }).finally(() => { locate.disabled = false; });
  });
  let ways = [];
  const updateNavigation = () => {
    const target = habitatNavigationTarget(item,ways);
    targetNotice.textContent = t(target.publicWay ? 'habitat.navigationPublicWay' : 'habitat.navigationApproximate');
    const url = new URL('https://www.google.com/maps/dir/');
    url.search = new URLSearchParams({api:'1',destination:target.point.join(','),travelmode:'walking'});
    navigate.href = url.href;
    updateGpsDistance();
  };
  const updateGpsDistance = () => {
    const km=currentGps?distanceKm(currentGps,item.point):null;gpsDistance.hidden=km===null;gpsDistance.textContent=km===null?'':(km<1?Math.round(km*1000)+' m':format(km)+' km')+' '+(language==='tr'?t('tr.ui.away'):language==='de'?'entfernt':language==='fr'?'de distance':'away');if(gpsStatus)status.textContent=gpsStatus;
  };
  const updateDetails = () => {
    const category = habitatCategory(item);
    type.textContent = (habitatLabel(item) ? habitatType(item) : '') + (item.catalogCode ? (habitatLabel(item) ? ' · ' : '')+item.catalogCode : '');
    type.hidden = !type.textContent;
    const reason = category === 'floodplain' && item.catalogKind !== 'floodplain' ? 'potentialFloodplain' : category;
    explanation.textContent = t('habitat.guide.'+reason);
    const species = habitatSpeciesByCategory[category];
    interested.hidden = !species;
    speciesLabel.hidden=!species;interested.textContent = species ? species.map(code=>t(communitySpecies[code].label)).join(' · ') : '';
    distance.textContent = t('habitat.searchDistance',{distance:format(item.km)});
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
  } else {
    sourceLabel.href = 'https://www.openstreetmap.org/'+item.id;
  }
  const save = button(t('habitat.targetSave'),() => {
    const targets = readTargets().filter(target => target.id !== item.id);
    if (writeTargets([...targets,{id:item.id,point:item.point,label:habitatName(item)}])) save.textContent = t('habitat.targetSaved');
  });
  const close = button('×',() => clearHabitatDetail(true));close.setAttribute('aria-label',t('habitat.closeDetail'));
  const actions = node('div','','actions');
  actions.append(navigate,locate,save);
  close.classList.add('habitat-detail-close');
  const title = node('h2',habitatType(item));
  title.id = 'habitat-detail-title';
  title.tabIndex = -1;
  const header = node('header','','habitat-detail-header');
  const glyph=node('span');const category=habitatCategory(item);glyph.innerHTML=habitatSymbol(category,({orchard:'#ff9b43',floodplain:'#25d9ca',transition:'#c19aff',birch:'#b9e65b'})[category]||habitatColors[category]);const heading=node('div');heading.append(title);if(habitatLabel(item))heading.append(node('small',habitatLabel(item)));header.append(glyph,heading,close);
  const panel = node('article','','card');
  const extra=node('details');extra.append(node('summary','Weitere Informationen'),type,explanation,distance,targetNotice,sourceLabel,status,locate,save);actions.replaceChildren(navigate);panel.append(header,speciesLabel,interested,gpsDistance,extra,actions);
  updateDetails();
  updateNavigation();
  detail.replaceChildren(panel);
  const frame=maps.radar?.map.getContainer().closest('.radar-map-frame');if(frame)frame.after(detail);
  detail.hidden = false;
  detail.onkeydown = event => {
    if (event.key === 'Escape') clearHabitatDetail(true);
  };
  detail.scrollTop = 0;
  detail.scrollIntoView({block:'nearest',behavior:'smooth'});
  title.focus({preventScroll:true});
  highlightHabitat(item);
  cachedHabitatNavigationWays(item).then(cached => {
    ways = cached;
    if (!signal.aborted) updateNavigation();
  });
  if (item.geometry || item.catalog) return;
  try {
    const latest = await loadHabitatDetails(item,point,{
      signal,outlineOnly:true,progress:stage => { if (!signal.aborted) status.textContent = t('habitat.progress.'+stage); },
    });
    if (signal.aborted) return;
    item = latest;
    habitatDetails.set(item.id,item);
    highlightHabitat(item);
    updateNavigation();
    status.textContent = item.oldestCache
      ? t('habitat.cachedDate',{date:displayDate(new Date(item.oldestCache).toISOString())}) : '';
  } catch {
    if (!signal.aborted) status.textContent = t('habitat.outlineError');
  }
}

function requestHabitatGps() {
  return new Promise((resolve,reject) => {
    if (!navigator.geolocation) {
      reject(new Error('gps.unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(({coords}) => {
      const position = [coords.latitude,coords.longitude];
      if (validCoordinates(position)) resolve(position);
      else reject(new Error('gps.failed'));
    }, error => reject(new Error(error.code === 1 ? 'gps.denied' : 'gps.failed')),
    {timeout:12000,maximumAge:30000});
  });
}

function renderDraftMarker() {
  const target = maps.journal;
  if (!target) return;
  const coords = [(fields.lat.value===''?NaN:Number(fields.lat.value)),(fields.lon.value===''?NaN:Number(fields.lon.value))];
  if (!validCoordinates(coords)) {
    target.draft?.remove();
    target.draft = null;
    return;
  }
  if (!target.draft) target.draft = L.marker(coords, {title:t('map.findMarker'), alt:t('map.findMarker'), zIndexOffset:100}).addTo(target.map);
  target.draft.setLatLng(coords);
}

function setJournalPoint(coords,source='map',accuracy=null) {
  if (!journalOwner) return;
  if(!validCoordinates(coords))return;
  locationEvidence=normalizeLocationEvidence({source,accuracy,capturedAt:source==='gps'?new Date().toISOString():null,changed:!!editing});showLocationEvidence();
  
  fields.lat.value = coords[0].toFixed(5);
  fields.lon.value = coords[1].toFixed(5);
  journalDirty = true;
  renderDraftMarker();
}

function memberPrompt(){if(document.getElementById('member-required-dialog'))return;const d=node('dialog');d.id='member-required-dialog';d.style.cssText='width:min(90vw,400px);background:#142a20;color:#e5eee7;border:1px solid #e8bc60;border-radius:16px;padding:20px;';d.append(node('h2','MorelScout'),node('p',language==='tr'?t('tr.ui.accountRequired'):language==='de'?'Für diese Funktion benötigst du ein kostenloses MorelScout-Profil.':language==='fr'?'Un compte MorelScout gratuit est nécessaire.':'A free MorelScout account is required.'),button(t('ui.member-account.register'),()=>{d.close();openMemberMode(true);}),button(t('ui.member-account.signIn'),()=>{d.close();openMemberMode(false);}),button(t('common.close'),()=>d.close()));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();}
function route() {
  const id = location.hash.slice(1);
  if(id==='fundbuch'){const host=$('fundbuch');const member=journalOwner;let invite=$('journal-member-invite');if(!invite){invite=card('MorelScout',node('p',language==='tr'?t('tr.journal.invite'):document.documentElement.lang.startsWith('de')?'Dokumentiere deine Pilzfunde mit einem kostenlosen MorelScout-Profil.':'Document your finds with a free MorelScout account.'),button(t('ui.member-account.register'),()=>openMemberMode(true)),button(t('ui.member-account.signIn'),()=>openMemberMode(false)));invite.id='journal-member-invite';host.prepend(invite);}for(const child of host.children){if(child===invite){child.hidden=!!member;continue;}if(!member){if(!child.hasAttribute('data-member-hidden')){child.dataset.memberHidden=String(child.hidden);child.hidden=true;}}else if(child.hasAttribute('data-member-hidden')){child.hidden=child.dataset.memberHidden==='true';delete child.dataset.memberHidden;}}}
  if(id.startsWith('arten/morelGuide')){history.replaceState(null,'','#wissen');return route();}
  const knowledgeGroup = groups.some(([group]) => id === 'wissen-' + group);
  const radarSeason = id === 'radar-season';
  const lexiconRoute = readLexiconRoute(location.hash);
  const current = knowledgeGroup ? 'wissen' : radarSeason ? 'radar' : lexiconRoute ? 'arten'
    : ['radar','arten','wissen','fundbuch','community','profil','ueber-morelscout'].includes(id) ? id : 'start';
  if(current==='arten'){
    $('arten').hidden=false;
    renderSpecies(lexiconRoute.filter,lexiconRoute.detail);
  }
  if (current === 'wissen') {
    renderKnowledge();
    const selected = knowledgeGroup ? id : null;
    $('knowledge-contents').hidden=!!selected;
    for (const [group] of groups) {
      const section = $('wissen-'+group);
      section.hidden = section.id !== selected;
      if (!section.hidden && !section.dataset.chaptersLoaded) { section.append(...groups.find(([key])=>key===group)[1].map(renderChapter)); section.dataset.chaptersLoaded='true'; }
    }
    for (const link of $('knowledge-contents').querySelectorAll('a')) {
      if (link.hash === '#'+selected) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }

  document.querySelectorAll('main > section').forEach(section => { section.hidden = section.id !== current; });
  document.querySelector('main').setAttribute('data-routed','');
  document.querySelectorAll('.top nav a').forEach(link => {
    if (link.hash === '#' + current) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  if(current==='ueber-morelscout') refreshAboutCounts();
  if (current === 'community') refreshExperiences();
  if (current === 'profil') {const host=$('profile-achievements');if(host)try{renderAchievements(host,entries,language);}catch(error){console.error(error);host.textContent=language==='tr'?t('tr.badge.unavailable'):'Abzeichen konnten nicht geladen werden / Achievements unavailable';}}
  if (activeMap === 'radar' && current !== 'radar') maps.radar?.compass?.disable();
  activeMap = current === 'fundbuch' ? 'journal' : current === 'radar' ? 'radar' : undefined;
  document.body.classList.toggle('home-active',current === 'start');
  if (current === 'start') { $('home-location').textContent = searchLocation.label || ''; updateTerrain(); }
  if (activeMap === 'radar') updateTerrain();
  if (activeMap === 'journal') {restoreJournalTab();renderEntries();}
  else refreshSeason();
  if (activeMap && (activeMap !== 'journal' || journalOwner)) ensureMap(activeMap,activeMap === 'radar' ? selectRadarCursor : setJournalPoint);
  syncViewport();
  if (id === 'legal-imprint' || id === 'legal-contact') {
    const panel = $(id);
    panel.open = true;
    const summary = panel.querySelector('summary');
    summary.focus({preventScroll:true});
    requestAnimationFrame(() => panel.scrollIntoView());
  } else if (radarSeason) requestAnimationFrame(() => $('radar-season').scrollIntoView());
  else {
    if (current === 'ueber-morelscout') $('founder-title').focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}

function gpsNotice(control,message,error=true){const parent=control.closest('dialog[open]')||document.querySelector('dialog[open]')||document.body;document.querySelectorAll('.gps-notice').forEach(n=>n.remove());if(!message)return;const n=node('div',message,'gps-notice');n.setAttribute('role',error?'alert':'status');if(error){const close=node('button','×');close.type='button';close.setAttribute('aria-label',t('ui.app.close'));close.onclick=()=>n.remove();n.append(close);}parent.append(n);}
function gpsConsent(request){const d=document.createElement('dialog');d.className='gps-consent';const title=node('h2','MorelScout · '+t('gps.consent'));const copy=node('p',t('gps.consentCopy'));const hosting=node('p',language==='tr'?t('tr.ui.locationHost',{host:location.hostname}):language==='de'?'Im nächsten Systemfenster erscheint '+location.hostname+' statt MorelScout. Das ist die offizielle Webadresse dieser App.':language==='fr'?'La prochaine fenêtre système affiche '+location.hostname+' : c’est l’adresse officielle de MorelScout.':'The next system prompt displays '+location.hostname+' instead of MorelScout. This is the official web address of this app.');const yes=node('button',t('gps.consent'));const no=node('button',t('gps.notNow'));yes.type=no.type='button';no.className='secondary';d.append(title,copy,hosting,yes,no);d.setAttribute('aria-label',title.textContent);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});no.onclick=()=>d.close();yes.onclick=()=>{d.close();request();};d.showModal();}
document.querySelectorAll('[data-gps]').forEach(control => {
  const request = () => {
    const search = control.dataset.gps !== 'journal';
    const revision = journalRevision;
    if (!search && !journalOwner) return;
    const status = $(activeMap !== 'journal' ? 'habitat-status' : 'journal-status');
    if (!navigator.geolocation) {
      gpsNotice(control,t('gps.unavailable'));
      return;
    }
    control.disabled = true;
    control.setAttribute('aria-busy','true');
    gpsNotice(control,t('ui.app.locating'),false);
    if(control.dataset.gps !== 'radar') status.textContent = t('gps.loading');
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!search && revision !== journalRevision) {
        control.disabled = false;
        control.removeAttribute('aria-busy');
        return;
      }
      const position = [coords.latitude, coords.longitude];
      try{localStorage.setItem('morelscout-gps-consent','1');}catch{}
      gpsNotice(control,'');
      if (search) {
        currentGps = position;
        if (control.dataset.gps === 'radar' && maps.radar) {
          const radar = maps.radar;
          if (!radar.gpsMarker) radar.gpsMarker = L.circleMarker(position,{radius:8,color:'#ffffff',weight:3,fillColor:'#268cff',fillOpacity:1,interactive:false}).addTo(radar.map);
          radar.gpsMarker.setLatLng(position).bringToFront();
          selectRadarCursor(position,'gps');
          radar.map.setView(position,$('radar-map-modal').open?16:radar.map.getZoom(),{animate:false});

        } else setPoint(position, {source:'gps'});
      }
      else {
        setJournalPoint(position,'gps',coords.accuracy);

      }
      if(control.dataset.gps !== 'radar') status.textContent = t('gps.success');
      control.disabled = false;
      control.removeAttribute('aria-busy');
    }, error => {
      if(error.code===1){try{localStorage.removeItem('morelscout-gps-consent');}catch{}}
      const french=language === 'fr';
      const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
      const message=error.code===1?(apple?(french?'Localisation refusée. Réglages > Confidentialité et sécurité > Service de localisation > Sites web Safari : autoriser pendant l’utilisation. Vérifiez aussi les réglages du site dans Safari. Ouvrez MorelScout dans Safari et réessayez.':t('ui.app.locationDeniedIphoneSettingsPrivacySecurityLocationServ')):(t('ui.app.locationDeniedCheckBrowserAppPermissionsAndWebsiteLocat'))):error.code===3?(t('ui.app.locationTimedOutTryAgainOutdoors')):(t('ui.app.locationUnavailableCheckLocationServices'));
      gpsNotice(control,message);
      if(status)status.textContent=message;
      control.disabled = false;
      control.removeAttribute('aria-busy');
      const notice=document.querySelector('.gps-notice');if(notice){const retry=node('button',language === 'fr'?'Réessayer':t('ui.app.retry'));retry.type='button';retry.className='gps-retry';retry.onclick=()=>{notice.remove();request();};notice.append(retry);}
    }, {timeout:25000, maximumAge:30000,enableHighAccuracy:false});
  };
  control.onclick=()=>{let accepted=false;try{accepted=localStorage.getItem('morelscout-gps-consent')==='1';}catch{}if(accepted)request();else gpsConsent(request);};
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
  const keepHabitats = habitatsVisible;
  showSearchPoint();
  if (keepHabitats) {
    renderHabitatMarkers();
    scanHabitats(false,true);
  } else clearHabitats();
  renderLocalRadar();

};

$('radar-refresh').textContent=t('ui.app.refreshRadar');
$('radar-refresh').onclick=()=>scanHabitats(false);
$('scan').onclick = () => {
  if($('radar-map-modal').open){if(!habitatsVisible && (!habitatResults || habitatResults.catalogUnavailable)){scanHabitats(false);return;}habitatsVisible=!habitatsVisible;syncHabitatToggle();return;}
  if (habitatsVisible) {
    habitatsVisible = false;
    clearHabitatDetail();
    renderHabitatMarkers();
    syncHabitatToggle();
    return;
  }
  if (habitatResults && !habitatResults.catalogUnavailable) {
    habitatsVisible = true;
    renderHabitatMarkers();
    syncHabitatToggle();
    return;
  }
  scanHabitats(false);
};
syncHabitatToggle();
async function scanHabitats(fit,retain=false) {
  if(retain){scanController?.abort();clearHabitatDetail();habitatDetails.clear();habitatResults=null;$('habitats').replaceChildren();$('habitat-status').textContent='';}else clearHabitats();
  habitatsVisible = true;
  syncHabitatToggle();
  const controller = new AbortController();
  scanController = controller;
  const status = $('habitat-status');
  const progress = $('habitat-progress');
  $('scan').disabled = true;
  $('scan').setAttribute('aria-busy','true');
  progress.textContent = t('ui.app.analyzingHabitats');
  try {
    if (fit && activeMap === 'radar' && maps.radar?.circle) {
      maps.radar.map.fitBounds(maps.radar.circle.getBounds(),{padding:[14,14],animate:false});
    }
    const result = await findHabitats(point,Number($('radius').value),{
      catalogOnly:true,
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
    try{
      const sites=await maps.radar?.map.morelHistoricalSearch?.(point,Number($('radius').value));
      if(habitatResults!==result||!sites)return;
      const section=node('section');section.append(node('h3',language==='tr'?t('tr.ui.historicalFinds'):language==='de'?'Dokumentierte historische Fundstellen':'Documented historical finds'));
      section.append(node('p',language==='tr'?t('tr.ui.historicalNoGuarantee'):language==='de'?'Historische Nachweise, keine aktuelle Fundgarantie.':'Historical evidence, not a guarantee of current finds.'));
      for(const site of sites.slice(0,100)){
        const link=node('a',t('ui.app.navigateHere'),'habitat-navigation-link');link.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:site.point.join(',')});link.target='_blank';link.rel='noopener noreferrer';
        section.append(card(site.name,node('p',format(site.km)+' km · ± '+site.u+' m'),button(language==='tr'?t('tr.ui.showOnMap'):language==='de'?'Auf Karte zeigen':'Show on map',()=>{selectRadarCursor(site.point);maps.radar.map.setView(site.point,15);}),link));
      }
      if(!sites.length)section.append(node('p',language==='tr'?t('tr.ui.noAccurateRecords'):language==='de'?'Keine ausreichend genauen historischen Fundstellen im Suchradius.':'No sufficiently accurate historical finds within radius.'));
      $('habitats').append(section);$('habitats').closest('details').open=true;
    }catch(error){console.warn('Historical radius search unavailable',error);}
  } catch (error) {
    if (scanController !== controller) return;
    scanController = null;
    if(!retain) habitatsVisible = false;
    syncHabitatToggle();
    console.warn('Habitat search failed',error.message);
    status.textContent = t('ui.app.habitatCatalogAnalysisFailed');
  } finally {
    if (!scanController) {
      progress.textContent = '';
      $('scan').disabled = false;
      $('scan').removeAttribute('aria-busy');
    }
  }
};

function packageGallery(id) {
  if (fungiImages[id]) {
    return [lexiconGallery(lexiconPhotos(id),t('species.'+id+'.name'))];
  }
  const photos = imagesFor(id);
  if (!photos.length) return [];
  const type = id === 'lilyIllustration' ? 'illustration' : id === 'budArchive' ? 'archive' : null;
  const label = t('species.'+id+'.name');
  return [...(type ? [node('p',t('images.'+type))] : []),gallery(photos.map(image => image.pfad),label,true)];
}

const lexiconSources = {
  stGeorgesMushroom:[['GIZ Bonn','https://gizbonn.de/giftzentrale-bonn/pilze/giftige-pilze-und-ihre-doppelgaenger/mairitterling-calocybe-gambosa'],['Stadt Wien','https://www.wien.gv.at/gesundheit/pilzberatung-mairitterling'],['Naturhistorisk museum, Universitetet i Oslo','https://www.nhm2.uio.no/botanisk/bot-mus/sopp/fakta/fakt-4.htm']],
  ash:[['Waldwissen','https://www.waldwissen.net/de/lebensraum-wald/baeume-und-waldpflanzen/laubbaeume/laubbaeume-im-winter-erkennen']],
  wildGarlic:[['BfR','https://www.bfr.bund.de/presseinformation/baerlauch-vorsicht-vor-verwechslungen/'],
    ['Universitätsklinikum Freiburg','https://www.uniklinik-freiburg.de/giftberatung/aktuelle-themen/vorsicht-beim-baerlauchsammeln.html']],
  lilyOfValley:[['BfR','https://www.bfr.bund.de/bfr-giftgarten/maigloeckchen/']],
  autumnCrocus:[['Universitätsklinikum Freiburg','https://www.uniklinik-freiburg.de/giftberatung/aktuelle-themen/vorsicht-beim-baerlauchsammeln.html']],
  arum:[['GIZ Bonn','https://gizbonn.de/giftzentrale-bonn/pflanzen/aronstab-gefleckter']],
  ivy:[['GIZ Bonn','https://gizbonn.de/giftzentrale-bonn/pflanzen/efeugemeiner']],
  anemone:[['GIZ Bonn','https://gizbonn.de/giftzentrale-bonn/pflanzen/buschwindroeschen']],
  horsetail:[['Universität Zürich','https://www.vetpharm.uzh.ch/GIFTDB/PFLANZEN/0043_bot.htm']],
  celandine:[['Botanischer Garten Potsdam','https://www.uni-potsdam.de/de/botanischer-garten/aktuelles/pflanze-des-monats/archiv/ficaria-verna']],
};

function lexiconGallery(photos, name, habitat = false) {
  const grid = node('div','','lexicon-gallery');
  for (const {path,caption,preview,file,author,license,speciesName,illustration,mobile,width} of photos) {
    const figure = node('figure');
    const photoName = speciesName || name;
    const label = illustration ? photoName+' · '+t('lexicon.aiIllustration') : caption ? photoName+' · '+caption : photoName;
    const zoom = node('div','','lexicon-zoom');
    const fullImage = node('img');
    if (illustration) {
      fullImage.sizes = '(max-width:760px) calc(100vw - 32px), 760px';
      fullImage.srcset = mobile+' 800w, '+path+' '+width+'w';
    }
    fullImage.src = path;
    fullImage.alt = label;
    fullImage.loading = 'lazy';
    fullImage.decoding = 'async';
    fullImage.classList.add('ms-documentary-photo');
    zoom.append(fullImage);
    figure.append(zoom);
    if (habitat) figure.append(node('div',photoName,'habitat-photo-label'));
    if (illustration) {
      const caption = node('figcaption','','mycology-illustration-caption');
      caption.append(node('span','✎ '+t('lexicon.aiIllustrationTitle'),'mycology-illustration-title'),node('span',t('lexicon.aiIllustrationOrigin'),'mycology-illustration-origin'));
      caption.title = t('lexicon.aiIllustrationSafety');
      figure.append(caption);
    } else if (author) {
      const credit = node('figcaption');
      const source = node('a',author);
      source.href = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file).replaceAll('%2C',',');
      const licenseLink = node('a',license);
      const [variant,version] = String(license||'').replace(/^CC /,'').toLowerCase().split(' ');
      if(variant)licenseLink.href = variant === 'cc0' ? 'https://creativecommons.org/publicdomain/zero/1.0/'
        : 'https://creativecommons.org/licenses/'+variant+'/'+version+'/';
      if (caption) credit.append(caption,' · ');
      credit.append(source,' · ',licenseLink,' · '+t('lexicon.fungusPreviewEdited'));
      figure.append(credit);
    } else if (caption) figure.append(node('figcaption',caption));
    grid.append(figure);
  }
  return grid;
}

function lexiconCredits(id, latin, photos) {
  const links = [...(lexiconSources[id] ?? [])];
  if (latin) {
    const query = encodeURIComponent(latin.split(' ').slice(0,2).join(' '));
    links.push(['GBIF','https://www.gbif.org/species/search?q='+query]);
  }
  const platforms = new Set();
  for (const photo of photos) {
    if (photo.author) continue;
    if (!photo.file) {
      links.push([t('lexicon.photo',{id:photo.id}),photo.path]);
      continue;
    }
    const pexels = /^pexels-.+-(\d+)\.jpg$/i.exec(photo.file);
    const pixabay = /-(\d+)(?:_1920)?\.(?:jpg|png)$/i.exec(photo.file);
    const unsplash = /-([a-zA-Z0-9_-]{11})-unsplash\.jpg$/.exec(photo.file);
    if (unsplash) {
      platforms.add('Unsplash');
      links.push([photo.credit ?? photo.file,'https://unsplash.com/photos/'+unsplash[1]]);
    } else if (pexels) {
      platforms.add('Pexels');
      links.push([photo.credit ?? photo.file,'https://www.pexels.com/photo/'+pexels[1]+'/']);
    } else if (pixabay) {
      platforms.add('Pixabay');
      links.push([photo.file,'https://pixabay.com/photos/id-'+pixabay[1]+'/']);
    }
  }
  if (platforms.has('Pexels')) links.push([t('lexicon.license',{platform:'Pexels'}),'https://www.pexels.com/license/']);
  if (platforms.has('Pixabay')) links.push([t('lexicon.license',{platform:'Pixabay'}),'https://pixabay.com/service/license-summary/']);
  if (platforms.has('Unsplash')) links.push([t('lexicon.license',{platform:'Unsplash'}),'https://unsplash.com/license']);
  const details = node('details','','lexicon-credits');
  const list = node('ul');
  for (const [label,url] of links) {
    const row = node('li');
    const link = node('a',label);
    link.href = url;
    row.append(link);
    list.append(row);
  }
  details.append(node('summary',t('lexicon.credits')),list);
  return details;
}

function lexiconPhotos(id, originals = []) {
  const existing = [
    ...imagesFor(id).filter(image => !['pexels-anna-malysheva-61455485-12186572.jpg','pexels-eugene-golovesov-1810803-15784629.jpg'].includes(image.datei)).map(image => ({path:image.pfad,file:image.datei,credit:image.credit,author:image.author,license:image.license,reviewRequired:image.reviewRequired,
      caption:image.captionKey ? t(image.captionKey) : image.reviewRequired ? t('lexicon.plantPhotoUnconfirmed') : image.gruppe.startsWith('illustrationen/') ? t('lexicon.illustration')
        : image.gruppe.startsWith('archiv/') ? t('lexicon.drawing') : ''})),
    ...originals.map(photo => ({path:'photos/'+photo+'.jpg',id:photo})),
  ];
  const images = fungiImages[id];
  if (!images) return existing;
  return images.action === 'replace' ? images.photos : [...existing,...images.photos];
}

function lexiconNavigate(filter, detail) {
  navigateLexicon(history, location, route, filter, detail);
}
function lexiconBack(filter) {
  backToLexicon(history, route, filter);
}
function renderSpecies(filter, selectedDetail) {
  const detailView=$('lexicon-detail-view');
  const listParts=[$('arten').querySelector('.lexicon-hero'),$('arten').querySelector('.lexicon-safety'),$('filters'),$('indicator-filters'),$('lexicon-count'),$('species')];
  detailView.hidden=true;detailView.replaceChildren();
  for(const el of listParts)el.hidden=false;
  const mainFilters = $('filters');
  const plantFilters = $('indicator-filters');
  if (!mainFilters.childElementCount) {
    for (const [container, choices] of [[mainFilters, lexiconCategories], [plantFilters, indicatorGroups]]) {
      for (const choice of choices) {
        const control = button(choice === 'morelRelatives' ? (language==='tr' ? 'Kuzugöbeği akrabaları' : document.documentElement.lang.split('-')[0] === 'de' ? 'Morchelverwandte' : 'Morel relatives') : t('filter.' + choice), () => {
          lexiconNavigate(choice);
        });
        if (container === plantFilters) {
          const categoryCovers = {
            limeIndicators:'assets/file_00000000d3388210ba90da1f603f4b41.png',
            wetIndicators:'assets/file_000000007b5c81f4b6206a6c99fcb782.png',
            seasonIndicators:'assets/file_000000006fc88210911e9489b871c9ca.png',
            blackIndicators:'assets/file_00000000bbb48210b67bc5e7447bf064.png',
            acidIndicators:'assets/file_0000000024a881f4915cc7162d8073b2.png'
          };
          const cover = categoryCovers[choice];
          const caption = node('span','','habitat-category-caption');
          caption.append(node('strong',t('filter.'+choice)),node('small',speciesForFilter(choice).length+' '+t('ui.app.species')));
          control.replaceChildren();
          if (cover) control.append(previewImage(cover,t('filter.'+choice), '130px',true));
          else control.append(node('span','◇','habitat-category-placeholder'));
          control.append(caption,node('span','›','lexicon-arrow'));
        }
        control.dataset.speciesFilter = choice;
        container.append(control);
      }
    }
  }

  const selectedGroup = indicatorGroups.includes(filter);
  plantFilters.hidden = filter !== 'plants' && !selectedGroup;
  for (const control of mainFilters.children) {
    control.setAttribute('aria-pressed', String(control.dataset.speciesFilter === (selectedGroup ? 'plants' : filter)));
  }
  for (const control of plantFilters.children) {
    if (!control.dataset.speciesFilter) continue;
    control.setAttribute('aria-pressed', String(control.dataset.speciesFilter === filter));
  }

  if (!plantFilters.querySelector('.habitat-indicator-note')) {
    const notes = {de:'Viele Morchelarten bevorzugen kalk- und basenreiche Böden. Habitatzeiger liefern natürliche Hinweise auf die Bodenbeschaffenheit, geeignete Lebensräume und saisonale Wachstumsbedingungen. Sie sind jedoch keine Garantie für ein Morchelvorkommen.',en:'Many morel species prefer calcareous or base-rich soils. Habitat indicators provide clues about soil, habitats and seasonal conditions, but do not guarantee morel occurrence.'};
    const lang = document.documentElement.lang.split('-')[0];
    const note = node('p',lang==='tr'?t('tr.ui.habitatIndicatorNote'):notes[lang] || notes.en,'habitat-indicator-note');
    plantFilters.append(note);
  }
  const choices=speciesForFilter(filter);
  const awaitingIndicatorGroup = filter === 'plants';
  $('lexicon-count').textContent=choices.length+' '+(t('ui.app.species'));
  const groupBackId='habitat-group-back';
  document.getElementById(groupBackId)?.remove();
  if(selectedGroup){
    for(const el of listParts.slice(0,4))el.hidden=true;
    const nav=node('div','','habitat-group-navigation');nav.id=groupBackId;
    nav.append(node('h2',t('filter.'+filter)));
    $('lexicon-count').before(nav);
    nav.scrollIntoView({block:'start'});
  }
  $('species').hidden=awaitingIndicatorGroup;
  if(awaitingIndicatorGroup){$('species').replaceChildren();return;}
  let showSelectedDetail;
  $('species').replaceChildren(...choices
    .map(([category,id,latin,originals]) => {
      const name = t('species.'+id+'.name');
      const plant = ['plants','trees','habitat'].includes(category);
      const morelProfile=['yellowMorel','blackMorel','halfFree','thimbleCap','thimbleConica','veinedCup','falseMorel','giantFalseMorel','stGeorgesMushroom'].includes(id);
      const warningKey = 'lexicon.'+id+'.warning';
      const warning = t(warningKey);
      const photos = lexiconPhotos(id,originals);
      const tile = node('article','','woodland-species-tile');
      const toggle = node('button','','woodland-species-cover');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded','false');
      const treeCovers = {ash:'esche.webp',alder:'erle.webp',elm:'ulme.webp',oak:'eiche.webp',poplar:'pappel.webp',wildCherry:'wildkirsche.webp',birch:'birke.webp',maple:'ahorn.webp',willow:'weide.webp',conifers:'1796482439431.jpg',apple:'kulturapfel.webp'};
      const treeCover = filter === 'trees' ? treeCovers[id] : null;
      const coverPhoto = treeCover ? {path:treeCover} : illustratedProfilePhotos(id,photos)[0];
      if (coverPhoto) toggle.append(previewImage(coverPhoto.path,name,'(max-width:760px) 90vw, 420px',true,coverPhoto.mobile || coverPhoto.preview));
      const caption = node('span','','woodland-species-caption');
      caption.append(node('strong',name),node('em',latin));
      if (treeCover) {
        const illustrationCaption = node('small','','mycology-illustration-caption');
        illustrationCaption.append(node('span',document.documentElement.lang.split('-')[0] === 'de' ? '✎ Botanische Illustration' : '✎ Botanical illustration','mycology-illustration-title'),node('span',t('lexicon.aiIllustrationOrigin'),'mycology-illustration-origin'));
        illustrationCaption.title = t('lexicon.aiIllustrationSafety');
        caption.append(illustrationCaption);
      }
      if (photos[0]?.reviewRequired) caption.append(node('small',photos[0].caption));
      if (warning !== warningKey) caption.append(node('small',warning,'woodland-warning'));
      toggle.append(caption,node('span','›','lexicon-arrow'));
      const openDetail = () => {
        
        const content = [];
        if (latin) content.push(node('em',latin));
        if (plant) {
          if (plant) {
            const german = document.documentElement.lang.split('-')[0] === 'de';
            const value = field => {const key='lexicon.'+id+'.'+field;const v=t(key);return v===key?'':v;};
            const tags=node('div','','plant-ecology-tags');
            for(const group of indicatorGroups.filter(group=>speciesForFilter(group).some(row=>row[1]===id))) tags.append(node('span',t('filter.'+group)));
            const profiles={"maple":["","1","",""],"willow":["","","",""],"wildGarlic":["2","12","2","0"],"primrose":["","","",""],"orchid":["","","",""],"ash":["12","12","12","12"],"alder":["","23","","12"],"elm":["12","12","12","12"],"oak":["","","","12"],"poplar":["","12","","2"],"wildCherry":["12","1","12","12"],"birch":["","","01","2"],"celandine":["12","12","2","01"],"anemone":["012","1","12","01"],"horsetail":["","","",""],"ivy":["","1","12","01"],"lilyOfValley":["","01","01","01"],"autumnCrocus":["12","12","12","12"],"conifers":["","","",""],"arum":["12","1","2","01"],"sloe":["12","01","12","12"],"apple":["12","1","12","2"],"pear":["12","01","12","2"],"stoneFruit":["","","","2"],"dandelion":["","12","2","12"],"coltsfoot":["2","12","","2"],"butterbur":["12","23","2","12"],"foxglove":["","","","12"],"hepatica":["2","01","1","1"],"woodMercury":["2","","2","0"],"bilberry":["0","1","0","01"],"cowslip":["12","01","01","12"],"mezereon":["12","1","12","01"],"whiteHelleborine":["12","01","01","01"],"marshMarigold":["","23","12","12"],"touchMeNot":["","12","2","01"],"meadowsweet":["","23","12","12"],"heather":["0","01","0","2"],"wavyHairGrass":["0","01","0","12"],"sheepSorrel":["0","01","0","2"]};
            const axes = [
              ['reaction',['acid','neutral','base']], ['moisture',['dry','fresh','moist','wet']],
              ['nutrients',['low','medium','high']], ['light',['shade','partial','sun']],
            ].map(([label,choices])=>[t('species.ecology.'+label),choices.map(choice=>t('species.ecology.'+choice))]);
            const profile=profiles[id]||['','','',''];
            const facts=node('dl','','plant-profile-grid');
            for(const [label,v] of [[t('lexicon.bloom'),value('bloom')],[t('lexicon.where'),value('habitat')],...axes.slice(0,2).map(([label,labels],i)=>[label,labels.filter((_,j)=>profile[i].includes(String(j))).join(' / ')])]){
              const cell=node('div');cell.append(node('dt',label),node('dd',v||(t('species.ecology.species'))));facts.append(cell);
            }
            const ecology=node('section','','plant-ecology-profile');
            ecology.append(node('h3',t('species.ecology.title')));
            axes.forEach(([label,labels],i)=>{
              const line=node('div','','plant-scale-line');line.append(node('span',label,'plant-scale-label'));
              const scale=node('div','','plant-qualitative-scale');
              labels.forEach((name,j)=>{const cell=node('div');cell.append(node('span','',profile[i].includes(String(j))?'filled':''),node('small',name));scale.append(cell);});
              if(profile[i])line.append(scale);else line.append(node('p',t('species.ecology.variable')));
              ecology.append(line);
            });
            ecology.append(node('p',t('species.ecology.caveat')));
            content.push(tags,facts,ecology);
            for(const [field,label] of [['recognition',t('lexicon.recognize')],['search',t('lexicon.search')]]){
              if(value(field)){const section=node('section','','plant-profile-text');section.append(node('h3',label),node('p',value(field)));content.push(section);}
            }
            const source=node('section','','plant-profile-source');source.append(node('h3',t('species.plantReference')));
            const link=node('a','FloraWeb (BfN)');link.href='https://www.floraweb.de/';link.target='_blank';link.rel='noopener noreferrer';source.append(link);content.push(source);
          } else {
          const facts = node('dl','','lexicon-facts');
          for (const [field,label] of [['recognition','recognize'],['habitat','where'],['search','search'],['bloom','bloom']]) {
            const key = 'lexicon.'+id+'.'+field;
            const value = t(key);
            if (value !== key) facts.append(node('dt',t('lexicon.'+label)),node('dd',value));
          }
          content.push(facts);
          }
        } else {
          if(morelProfile){
            const german=document.documentElement.lang.split('-')[0]==='de';
            const p=({"stGeorgesMushroom":["April–Juni, regional abweichend","Wiesen, Hecken, grasige Waldränder","12","1","","12","Wiesen, Weiden, Parks, Hecken und grasige Waldränder, häufig auf basenreichen Böden. Nicht an bestimmte Begleitbäume gebunden.","Weißlicher bis cremefarbener, fleischiger Hut, dicht stehende helle Lamellen und kräftiger Stiel. Das Fleisch riecht häufig nach Mehl oder frischer Gurke.","Maipilze erscheinen häufig gegen Ende der Morchelsaison. Die Wachstumszeiten können sich überschneiden. Geeignete Standorte auch nach Morcheln absuchen und für das nächste Frühjahr vormerken. Ein Maipilzfund allein ist kein verlässlicher Morchelzeiger.","Verwechslungsgefahr insbesondere mit dem giftigen Ziegelroten Risspilz und anderen hellen Lamellenpilzen. Geruch, Farbe und Fotos allein reichen nicht zur sicheren Bestimmung."],"yellowMorel":["März–Mai","Laubwald, Auen, Obstwiesen","12","1","12","12","Lichte Laub- und Auwälder, alte Streuobstwiesen und Heckenränder, häufig bei Eschen, Ulmen, Eichen und Obstbäumen.","Der rundliche bis eiförmige Hut besitzt unregelmäßige, durch Rippen begrenzte Waben. Hut und Stiel bilden einen innen hohlen Fruchtkörper; der Hutrand ist mit dem Stiel verwachsen.","Suche auf frischen, häufig basen- und nährstoffreichen, gut durchlüfteten Böden. Zu Saisonbeginn sind sonnige, windgeschützte Stellen und süd- bis südwestexponierte Hänge interessant. Bei Trockenheit lohnt sich auch der Halbschatten. Die Apfelblüte kann regional die Hauptsaison anzeigen.","Giftige Frühjahrslorcheln besitzen meist hirnartig gewundene statt regelmäßig begrenzter Waben und einen gekammerten Innenraum. Verpeln tragen ihren Hut nur an der Stielspitze. Kein Einzelmerkmal erlaubt eine sichere Verzehrfreigabe."],"blackMorel":["März–Mai, regional früher","Nadel- und Mischwald, Mulchbeete","","1","","12","Nadel- und Mischwälder, Waldwege, Böschungen, Lichtungen und Mulchbeete, unter anderem bei Fichten, Tannen, Kiefern und regional Birken.","Der meist kegelige Hut besitzt ausgeprägte Längsrippen und quer verbundene Waben. Die Rippen können mit zunehmendem Alter nachdunkeln. Hut und Stiel sind innen hohl.","Suche auf frischen, gut durchlüfteten Böden an lichten Waldwegen und Übergängen zu Waldwiesen. Früh im Frühjahr sind sonnige, windgeschützte Böschungen interessant; bei Trockenheit auch halbschattige Stellen. Die Kalkansprüche unterscheiden sich zwischen den Arten.","Giftige Lorcheln können ähnlich gefärbt sein, besitzen jedoch meist gewundene statt wabenartig gegliederter Hüte. Eine sichere Bestimmung erfordert mehrere Merkmale."],"halfFree":["März–Mai","Laubwald, Auen, Gebüsche","12","12","12","12","Frische, nährstoffreiche Laub- und Auwälder, Gebüsche und lichte Gehölzränder.","Der wabenartige Hut ist etwa auf halber Höhe mit dem Stiel verwachsen; der untere Hutrand hängt frei. Der Fruchtkörper ist innen hohl.","Suche im Frühjahr auf gut durchlüfteten, häufig basenreichen Böden an geschützten, wärmebegünstigten Auenrändern. Bei Trockenheit sind halbschattige Stellen interessant.","Bei Verpeln ist der Hut nur an der Stielspitze befestigt. Auch giftige Frühjahrspilze müssen ausgeschlossen werden; Einzelmerkmale reichen nicht aus."],"thimbleCap":["März–Mai, regional früher","Auen, Gebüsche, Laubwald","12","12","","12","Lichte Auwälder, Gebüsche und Gehölzränder, unter anderem bei Pappeln und Weiden.","Der längliche, stark runzelige Hut ist nur an der Stielspitze befestigt. Junge Stiele können watteartig gefüllt sein.","Suche früh im Frühjahr auf frischen, häufig basenreichen Böden an sonnigen, windgeschützten Stellen. Bei Trockenheit lohnt sich der Halbschatten.","Käppchenmorcheln besitzen einen etwa auf halber Höhe angewachsenen Wabenhut. Auch Lorcheln müssen ausgeschlossen werden. Keine Verzehrfreigabe anhand des Profils."],"thimbleConica":["April–Mai, regional abweichend","Hecken, lichte Laubwälder","12","1","","12","Lichte Laubwälder, Gebüsche, Hecken und Auenränder.","Der glatte bis leicht runzelige, glockenförmige Hut ist nur an der Stielspitze befestigt.","Suche im Frühjahr auf frischen, häufig basenreichen Böden an sonnigen bis halbschattigen, windgeschützten Gehölzsäumen.","Die Böhmische Verpel besitzt einen deutlich stärker runzeligen Hut; die Käppchenmorchel einen Wabenhut mit teilweise angewachsenem Hutrand. Keine Verzehrfreigabe anhand des Profils."],"veinedCup":["März–Mai","Laubwald, Auen","12","12","12","01","Frische bis feuchte, nährstoffreiche Laub- und Auwälder sowie Gebüschränder.","Schalenförmiger Schlauchpilz mit häufig geaderter Innenfläche und chlorartigem Geruch. Er gehört nicht zur Gattung Morchella.","Suche im Frühjahr an geschützten, lichten bis halbschattigen Stellen mit gut durchlüftetem Boden. Gemeinsame Lebensräume mit Speise- und Käppchenmorcheln können einen Suchhinweis liefern.","Andere Becherlinge können ähnlich aussehen. Geruch und Form allein reichen nicht zur sicheren Bestimmung."],"falseMorel":["März–Mai","Nadel- und Mischwald, sandige Böden","01","01","","12","Vor allem Kiefernwälder, lichte Waldwege, sandige Böschungen und gestörte Böden.","Unregelmäßig hirnartig gewundener, brauner Hut ohne echte Waben; Innenraum häufig gekammert.","Kann im Frühjahr in ähnlichen Suchgebieten wie Spitzmorcheln auftreten, besonders in Kiefernbeständen. Das gemeinsame Habitat ist kein sicherer Morchelzeiger.","Lebensgefährlich giftig. Enthält Gyromitrin; auch nach Zubereitung besteht Vergiftungsgefahr. Nicht verzehren. Echte Morcheln besitzen typischerweise abgegrenzte Waben."],"giantFalseMorel":["März–Mai","Laub- und Mischwald, Totholzumgebung","","12","","01","Laub- und Mischwälder, häufig in der Nähe von Totholz und Laubgehölzen.","Breiter, hellbrauner bis ockerfarbener, unregelmäßig gelappter und gewundener Hut; kräftiger heller Stiel.","Frische Waldstandorte im Frühjahr können sich mit Morchelhabitaten überschneiden. Die Art ist kein zuverlässiger Morchelzeiger.","Nicht verzehren. Giftigkeit und Verwechslungsrisiken innerhalb der Lorchelgruppe sind erheblich. Eine sichere Bestimmung ist anhand einzelner Merkmale nicht möglich."]})[id];
            if(german){
              const facts=node('dl','','plant-profile-grid');
              for(const [label,value] of [['Fruktifikationszeit',p[0]],['Lebensraum',p[1]]]){const cell=node('div');cell.append(node('dt',label),node('dd',value));facts.append(cell);}
              content.push(facts);
              const ecology=node('section','','plant-ecology-profile');ecology.append(node('h3','Ökologisches Standortprofil'));
              const axes=[['Bodenreaktion',['Sauer','Neutral','Basenreich']],['Bodenfeuchte',['Trocken','Frisch','Feucht','Nass']],['Nährstoffversorgung',['Arm','Mittel','Reich']],['Lichtverhältnisse',['Schattig','Halbschattig','Sonnig']]];
              axes.forEach(([label,labels],i)=>{const line=node('div','','plant-scale-line');line.append(node('span',label,'plant-scale-label'));const scale=node('div','','plant-qualitative-scale');labels.forEach((name,j)=>{const cell=node('div');cell.append(node('span','',p[i+2].includes(String(j))?'filled':''),node('small',name));scale.append(cell);});line.append(p[i+2]?scale:node('p','Artabhängig / variabel'));ecology.append(line);});
              ecology.append(node('p','Qualitative Orientierung; keine Messwerte oder Fundprognose.'));content.push(ecology);
              for(const [label,value] of [['Erkennungsmerkmale',p[7]],['Lebensraum und Begleitbäume',p[6]],[['falseMorel','giantFalseMorel'].includes(id)?'Vorkommen und Wachstumsbedingungen':'Hinweise zur Suche',p[8]],['Verwechslungsmöglichkeiten',p[9]]]){const section=node('section','','plant-profile-text');section.append(node('h3',label),node('p',value));content.push(section);}

            }else{const section=node('section','','plant-profile-text');section.append(node('h3',language==='tr'?t('tr.ui.identificationHabitat'):'Identification and habitat'),node('p',t('species.'+id+'.description')));content.push(section);}
            content.push(button(language==='tr'?t('tr.ui.findingMorels'):german?'Morcheln finden ›':'Finding morels ›',()=>{location.hash='wissen';},'lexicon-back'));
          }else content.push(node('p',t(category === 'gallery' ? 'lexicon.galleryText' : 'species.'+id+'.description')));
        }
        if (warning !== warningKey) content.push(node('p',warning,'species-toxicity'));
        const profilePhotos = illustratedProfilePhotos(id,photos);
        if (profilePhotos.length) content.push(lexiconGallery(profilePhotos,name));
        content.push(lexiconCredits(id,latin,photos));
        const detail = node('div','','woodland-species-detail');
        detail.append(...content);
        const heading=node('header','','lexicon-detail-heading');heading.append(node('h1',name),node('em',latin));
        const galleryEl=detail.querySelector('.lexicon-gallery');
        if(galleryEl){
          const figures=[...galleryEl.children];let current=0;
          const controls=node('div','','lexicon-photo-controls');
          const count=node('span');
          const show=()=>{figures.forEach((f,i)=>f.hidden=i!==current);count.textContent=(current+1)+' / '+figures.length; captions.forEach((c,i)=>{if(c)c.hidden=i!==current;});};
          controls.append(button('‹',()=>{current=(current+figures.length-1)%figures.length;show();}),count,button('›',()=>{current=(current+1)%figures.length;show();}));
          const captions=figures.map(f=>f.querySelector('.mycology-illustration-caption'));
          galleryEl.classList.add('lexicon-slider');galleryEl.append(controls,...captions.filter(Boolean));show();
        }
        detail.hidden=false;
        if(plant||morelProfile){
          detail.classList.add('plant-profile-detail');
          const duplicate=detail.querySelector(':scope > em');if(duplicate)duplicate.remove();
          const title=node('div','','plant-profile-title');title.append(node('h1',name),node('em',latin));
          detail.prepend(title);if(galleryEl)detail.prepend(galleryEl);
          detailView.replaceChildren(detail);
        }else{
          if(galleryEl)detail.prepend(galleryEl);
          detailView.replaceChildren(heading,detail);
        }
        document.getElementById('habitat-group-back')?.remove();
        for(const el of listParts)el.hidden=true;
        detailView.hidden=false;detailView.scrollIntoView({block:'start'});
      };
      toggle.onclick=()=>lexiconNavigate(filter,id);
      if(selectedDetail===id)showSelectedDetail=openDetail;
      if (id === 'yellowMorel' || id === 'veinedCup') tile.classList.add('woodland-wide');
      tile.append(toggle);
      return tile;
    }));
  showSelectedDetail?.();
}

function renderEntryMarkers(layers) {
  for (const layer of layers) {
    layer.entries.clearLayers();
    layer.zero?.clearLayers();
    const places = new Map();
    for (const entry of entries.filter(e=>visitOutcome(e)==='found')) {
      const key = entry.lat + '/' + entry.lon;
      if (!places.has(key)) places.set(key,[]);
      places.get(key).push(entry.id);
    }
    entries.filter(e=>visitOutcome(e)==='found').forEach(entry => {
      const outcome = visitOutcome(entry);
      if (outcome === 'none' && !layer.zero) return;
      const species = communitySpecies[speciesForName(entry.kind)];
      const color = outcome === 'none' ? '#626779' : species?.color ?? '#858d89';
      const colocated = places.get(entry.lat + '/' + entry.lon);
      const index = colocated.indexOf(entry.id);
      const angle = index * Math.PI * 2 / colocated.length;
      const spread = colocated.length === 1 ? 0 : Math.max(36,colocated.length*6);
      mapDot(outcome === 'none' ? layer.zero : layer.entries, [entry.lat, entry.lon], color,
        [turkishSpeciesLabel(entry.kind), t('outcome.'+outcome), displayDate(entry.date)].filter(Boolean).join(' · '),
        undefined,[Math.cos(angle)*spread,Math.sin(angle)*spread],false,false,outcome==='none' ? 'none' : outcome==='found' ? (species && species !== communitySpecies.other ? 'morel' : 'other') : false,outcome==='found'?speciesForName(entry.kind):undefined);
    });
  }
}

function renderJournalPreview(){}
let journalShowAll=false;
function journalKindKey(value){const raw=String(value||'').trim();return ({'seisemorchel':'Speisemorchel','speisemorchel':'Speisemorchel','speisemorchel-gruppe':'Speisemorchel','spitzmorchel-gruppe':'Spitzmorchel','spitzmorchel':'Spitzmorchel','morchelbecherlinge':'Morchelbecherling','morchelbecherling':'Morchelbecherling'})[raw.toLowerCase()]||raw;}
function journalFilterOptions(id,values,label){const select=$(id),old=select.value;select.replaceChildren(new Option(label,''),...values.map(([value,name])=>new Option(name,value)));if([...select.options].some(o=>o.value===old))select.value=old;}
function renderJournalSeason(finds){
  const host=$('journal-season-content');if(!host)return;
  $('journal-season-title').textContent=t('ui.app.myMushroomSeason');
  const current=String(new Date().getFullYear()), years=[...new Set([current,...finds.map(e=>e.date.slice(0,4))])].sort().reverse();
  const previous=host.querySelector('select')?.value;
  const select=node('select');select.setAttribute('aria-label',t('ui.app.year'));for(const y of years)select.add(new Option(y,y));select.value=years.includes(previous)?previous:current;
  const content=node('div');const draw=()=>{const rows=finds.filter(e=>e.date.startsWith(select.value+'-'));const months=Array(12).fill(0),sites=new Map();for(const e of rows){const m=Number(e.date.slice(5,7))-1;if(m>=0&&m<12)months[m]++;const key=e.lat+','+e.lon;sites.set(key,(sites.get(key)||0)+1);}
  const metrics=node('div','','journal-season-metrics');for(const [v,l] of [[rows.length,t('ui.app.finds')],[new Set(rows.map(e=>speciesForName(e.kind)??e.kind.trim().toLowerCase()).filter(Boolean)).size,t('ui.app.species2')],[sites.size,t('ui.app.locations')]]){const tile=node('div');tile.append(node('strong',String(v)),node('small',l));metrics.append(tile);}
  const chart=node('div','','journal-month-chart');const max=Math.max(1,...months);months.forEach((v,i)=>{const label=new Intl.DateTimeFormat(locale,{month:'short'}).format(new Date(2026,i,1));const col=node('div');const bar=node('span','','journal-month-bar');bar.style.height=Math.max(2,v/max*100)+'px';if(v===max&&v>0)bar.classList.add('peak');col.title=label+': '+v;col.setAttribute('aria-label',col.title);col.append(node('small',String(v)),bar,node('small',label.slice(0,1)));chart.append(col);});
  const first=rows.filter(e=>['yellow','black','halfFree'].includes(speciesForName(e.kind))||/morchel/i.test(e.kind)&&!/lorchel|becherling/i.test(e.kind)).sort((a,b)=>a.date.localeCompare(b.date))[0];const best=Math.max(...months);const bestMonths=months.map((v,i)=>v===best&&v>0?new Intl.DateTimeFormat(locale,{month:'long'}).format(new Date(2026,i,1)):null).filter(Boolean);
  const highlights=node('div','','journal-season-highlights');for(const [label,value] of [[t('ui.app.bestMonth'),best?bestMonths.join(', ')+' · '+best:'–'],[t('ui.app.firstMorelFind'),first?displayDate(first.date):'–'],[t('ui.app.bestLocation'),sites.size?Math.max(...sites.values())+' '+t('ui.app.recordedFinds'):'–']]){const line=node('div');const glyph=node('span','','journal-highlight-icon');glyph.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+['<path d="M8 3h8v7a4 4 0 0 1-8 0ZM8 5H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4M12 14v5m-5 2h10"/>','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>','<path d="M20 9c0 6-8 12-8 12S4 15 4 9a8 8 0 1 1 16 0Z"/><circle cx="12" cy="9" r="3"/>'][highlights.children.length]+'</svg>';const copy=node('div');copy.append(node('strong',label),node('small',value));line.append(glyph,copy);highlights.append(line);}content.replaceChildren(metrics,node('h3',t('ui.app.findsByMonth')),chart,node('h3',t('ui.app.personalHighlights')),highlights);};select.onchange=draw;host.replaceChildren(select,content);draw();
}
function drawJournalSeasonBars(finds, reset=false) {
  const chart=document.querySelector('#fundbuch .journal-stat-decoration');if(!chart)return;
  const today=seasonClock().date,year=today.slice(0,4);
  const bucket=date=>Number(date.slice(5,7))<=3?0:Number(date.slice(5,7))===4?1:2;
  const morels=finds.filter(e=>['yellow','black','halfFree'].includes(speciesForName(e.kind))&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.date<=today);
  const counts=[0,0,0];for(const e of morels)if(e.date.startsWith(year+'-'))counts[bucket(e.date)]+=Math.max(0,Number(e.count)||0);
  let targets=[10,25,15];
  if(!reset){
    const key='morelscout.season-bars.v1.'+journalOwner+'.'+year;
    let saved;try{saved=JSON.parse(localStorage.getItem(key));}catch{}
    if(Array.isArray(saved)&&saved.length===3&&saved.every(n=>Number.isInteger(n)&&n>=5)&&saved.reduce((a,b)=>a+b,0)===50)targets=saved;
    else {
      try {
        const model=buildSeasonOutlook({point,finds:morels,radius:searchLocation.radius});
        const regional=[0,0,0];for(const series of Object.values(model.region.history||{}))series.forEach((n,i)=>{regional[i<8?0:i<12?1:2]+=n;});
        const prior=[0,0,0];for(const e of morels)if(e.date.slice(0,4)<year)prior[bucket(e.date)]+=Math.max(0,Number(e.count)||0);
        const rt=regional.reduce((a,b)=>a+b,0),pt=prior.reduce((a,b)=>a+b,0);
        const weights=targets.map((n,i)=>.8*n/50+.1*(rt>=20?regional[i]/rt:n/50)+.1*(pt>=10?prior[i]/pt:n/50));
        const raw=weights.map(w=>50*w),rounded=raw.map(Math.floor);
        for(let i=rounded.reduce((a,b)=>a+b,0);i<50;i++){const j=raw.map((v,k)=>v-rounded[k]).indexOf(Math.max(...raw.map((v,k)=>v-rounded[k])));rounded[j]++;}
        targets=rounded;
        localStorage.setItem(key,JSON.stringify(targets));
      }catch{}
    }
  }
  const label=language==='tr'?t('tr.ui.journalSeason'):language==='fr'?'Saison':language==='en'?'Mushroom season':'Pilzsaison';
  chart.setAttribute('aria-label',label);chart.replaceChildren();
  const title=document.createElementNS(chart.namespaceURI,'title');title.textContent=label;chart.append(title);
  counts.forEach((count,i)=>{const ratio=Math.min(1,count/targets[i]),h=18+ratio*42;const bar=document.createElementNS(chart.namespaceURI,'rect');bar.setAttribute('x',String(14+i*27));bar.setAttribute('y',String(64-h));bar.setAttribute('width','16');bar.setAttribute('height',String(h));bar.setAttribute('rx','5');bar.setAttribute('fill',reset?'#405b48':'hsl('+ratio*120+',65%,49%)');chart.append(bar);});
}
function turkishSpeciesLabel(name, code) {
  if (language !== 'tr') return name;
  code ??= typeof name === 'string' ? speciesForName(name) : undefined;
  return code === 'habitat' ? t('tr.map.reported') : communitySpecies[code] ? t(communitySpecies[code].label) : name;
}

function renderEntries() {
  renderEntryMarkers(Object.values(maps));
  renderLocalRadar();
  if (activeMap !== 'journal' || !journalOwner) return;
  renderJournalPreview();
  const finds = entries.filter(entry => visitOutcome(entry) === 'found');
  renderJournalSeason(finds);
  
  $('journal-count-finds').textContent = format(finds.length,0);
  const stats=$('journal-count-finds').closest('dl');if(!stats.classList.contains('journal-prototype-stats')){
    stats.classList.add('journal-prototype-stats');
    const primary=$('journal-count-finds').parentElement;primary.prepend(node('span',language==='tr'?t('tr.ui.archive'):language==='fr'?'Mes archives':language==='en'?'My find archive':'Mein Fundarchiv','journal-stat-caption'));
    const chart=document.createElementNS('http://www.w3.org/2000/svg','svg');chart.setAttribute('viewBox','0 0 100 70');chart.classList.add('journal-stat-decoration');chart.setAttribute('role','img');chart.setAttribute('tabindex','0');chart.style.cursor='pointer';const openSeason=()=>{const season=$('journal-season-stats');season.open=!season.open;if(season.open)season.scrollIntoView({block:'nearest'});};chart.addEventListener('click',openSeason);chart.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openSeason();}});primary.append(chart);
    const years=node('div');const dd=node('dd','0');dd.id='journal-count-years';years.append(dd,node('dt',language==='tr'?t('tr.ui.findYears'):language==='fr'?'Années':language==='en'?'Find years':'Fundjahre'));primary.after(years);
    const hero=document.querySelector('.journal-new-hero');hero.prepend(node('span','M O R E L S C O U T','journal-brand-kicker'));const emblem=node('span','','journal-hero-morel');emblem.setAttribute('aria-hidden','true');emblem.style.backgroundImage='url(data:image/webp;base64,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)';hero.querySelector('h1').prepend(emblem);
  }
  $('journal-count-years').textContent=format(new Set(finds.map(e=>e.date.slice(0,4))).size,0);
  drawJournalSeasonBars(finds);

  $('journal-count-sites').textContent = format(new Set(finds.map(entry => entry.lat+','+entry.lon)).size,0);
  $('journal-count-species').textContent = format(new Set(finds.map(entry => speciesForName(entry.kind) ?? entry.kind.trim().toLowerCase()).filter(Boolean)).size,0);
  $('journal-count-visits').textContent=format(finds.reduce((sum,e)=>sum+e.count,0),0);
  try {let achievementHost=$('journal-achievements');if(!achievementHost){achievementHost=node('article','','card');achievementHost.id='journal-achievements';$('journal-season-stats').after(achievementHost);}renderAchievements(achievementHost,entries,language);const season=$('journal-season-stats');let shortcuts=season.closest('.journal-shortcuts');if(!shortcuts){shortcuts=node('div','','journal-shortcuts');season.before(shortcuts);shortcuts.append(season,achievementHost);}const seasonTitle=$('journal-season-title');seasonTitle.replaceChildren(node('span',language==='tr'?t('tr.ui.journalSeason'):language==='fr'?'Saison':language==='en'?'Mushroom season':'Pilzsaison'),node('small',language==='tr'?t('tr.ui.yearOverview'):language==='fr'?'Vue annuelle':language==='en'?'Year overview':'Jahresübersicht'));const awardSummary=achievementHost.querySelector('summary');if(awardSummary){const count=awardSummary.textContent.match(/\d+\s*\/\s*\d+/)?.[0]||'';awardSummary.replaceChildren(node('span',language==='tr'?t('tr.ui.achievements'):language==='fr'?'Réussites':language==='en'?'Achievements':'Erfolge'),node('small',count.replace('/',language==='de'?' von ':' / ')));}}catch(error){console.error('Achievement rendering failed',error);}
  const archiveKinds=new Map();
  for(const [code,variant] of Object.entries(communitySpecies)){if(code==='habitat')continue;const label=t(variant.label);archiveKinds.set(journalKindKey(label),turkishSpeciesLabel(journalKindKey(label)));}
  for(const e of entries){const key=journalKindKey(e.kind);if(key)archiveKinds.set(key,turkishSpeciesLabel(key));}
  journalFilterOptions('journal-filter-kind',[...archiveKinds].sort((a,b)=>a[1].localeCompare(b[1],locale)),t('ui.app.allSpecies'));
  journalFilterOptions('journal-filter-year',[...new Set(entries.map(e=>e.date.slice(0,4)))].sort().reverse().map(v=>[v,v]),t('ui.app.allYears'));
  journalFilterOptions('journal-filter-month',Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Intl.DateTimeFormat(locale,{month:'long'}).format(new Date(2026,i,1))]),t('ui.app.allMonths'));
  const {finds:filtered, unsuccessful:filteredMisses} = filterJournalVisits(entries.filter(e=>!$('journal-filter-kind').value||journalKindKey(e.kind)===$('journal-filter-kind').value), {
    kind:'',
    year:$('journal-filter-year').value,
    month:$('journal-filter-month').value,
  });
  const host=$('entries');
  const opened=new Set([...host.querySelectorAll('details[open][data-archive-key]')].map(d=>d.dataset.archiveKey));
  const firstRender=!host.dataset.archiveReady;
  host.dataset.archiveReady='1';
  $('journal-show-all').hidden=true;
  const labels=(de,en,fr,key)=>language==='tr'?t(key):language==='de'?de:language==='fr'?fr:en;
  const findCount=n=>format(n,0)+' '+(n===1?labels('Fund','Find','Trouvaille', 'tr.ui.find'):labels('Funde','Finds','Trouvailles', 'tr.ui.find'));
  const groups=new Map();
  for(const entry of filtered){
    const year=entry.date.slice(0,4), code=speciesForName(entry.kind), key=code||entry.kind.trim().toLowerCase();
    if(!groups.has(year))groups.set(year,new Map());
    const species=groups.get(year);
    if(!species.has(key))species.set(key,{name:communitySpecies[code]?t(communitySpecies[code].label):entry.kind,items:[]});
    species.get(key).items.push(entry);
  }
  const accordion=(key,cls,title,meta,initial=false)=>{
    const d=node('details','',cls);d.dataset.archiveKey=key;d.open=opened.has(key)||(firstRender&&initial);
    const s=node('summary');s.append(node('span',title,'archive-name'),node('small',meta,'archive-meta'));d.append(s);return d;
  };
  const makeEntry=entry=>{
    const actions = node('div', '', 'actions');
    if(!entry.communityOwner&&entry.visibility==='private')actions.append(button(t('journal.edit'), () => startEditing(entry)),button(t('journal.delete'), () => deleteEntry(entry)));
    if(visitOutcome(entry)==='none'){
      const detail=card(t('outcome.none'),node('p',displayDate(entry.date)),...(entry.notes?[node('p',entry.notes)]:[]),actions);
      return detail;
    }
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const age = entry.date < cutoff.toLocaleDateString('sv-SE') ? t('journal.historical') : t('public.current');
    const outcome = t('outcome.'+visitOutcome(entry));

    const detail=card(communitySpecies[speciesForName(entry.kind)] ? t(communitySpecies[speciesForName(entry.kind)].label) : entry.kind || outcome,
      node('p',outcome),
      node('p', [displayDate(entry.date), age, quantity('journal.specimens', entry.count), entry.visibility === 'private' ? t('journal.private') : t('journal.localDraft')].join(' · ')),
      node('p', [entry.lat, entry.lon].map(value => format(value, 5)).join(' / ')),
      ...[entry.habitat, entry.plants, entry.notes].filter(Boolean).map(value => node('p', value)),
      ...(entry.environment?[node('p', (language==='fr'?'Données modélisées':t('ui.app.modelledEnvironmentalData'))+' · Open-Meteo'),node('p',Object.entries((language==='tr'?{air:t('tr.ui.airUnit'),soil:t('tr.ui.soilUnit'),moisture:'m³/m³',rain7:t('tr.ui.rain7'),rain14:t('tr.ui.rain14'),rain30:t('tr.ui.rain30'),elevation:'m'}:{air:'Air °C',soil:'Soil °C',moisture:'m³/m³',rain7:'7d mm',rain14:'14d mm',rain30:'30d mm',elevation:'m'})).filter(([k])=>Number.isFinite(entry.environment[k])).map(([k,label])=>label+': '+format(entry.environment[k],2)).join(' · '))]:[]),

      ...(entry.photos.length ? [gallery(entry.photos, turkishSpeciesLabel(entry.kind) || outcome)] : []), actions,
      ...(communityEnabled && visitOutcome(entry) === 'found' ? [sharingControls(entry)] : []));

    const wrap=node('details','','archive-entry');wrap.dataset.archiveKey='entry:'+entry.id;wrap.open=opened.has(wrap.dataset.archiveKey);
    const summary=node('summary');summary.append(node('span',displayDate(entry.date)),node('span',format(entry.count,0)),node('span',entry.observation?.development?t('value.'+entry.observation.development):'–'));wrap.append(summary,detail);return wrap;
  };
  const unsuccessful=new Map();
  for(const entry of filteredMisses){
    const year=entry.date.slice(0,4);
    if(!unsuccessful.has(year))unsuccessful.set(year,[]);
    unsuccessful.get(year).push(entry);
    if(!groups.has(year))groups.set(year,new Map());
  }
  if(!groups.size)groups.set($('journal-filter-year').value||seasonClock().date.slice(0,4),new Map());
  const years=[...groups.entries()].sort(([a],[b])=>b.localeCompare(a));
  host.replaceChildren(...years.map(([year,species],i)=>{
    const all=[...species.values()];
    const y=accordion('year:'+year,'archive-year',year,findCount(all.reduce((n,g)=>n+g.items.length,0)),i===0);
    const misses=unsuccessful.get(year)||[];
    const summary=y.querySelector('summary');summary.style.cssText='display:flex;align-items:center;gap:8px;list-style:none';const archiveStyle=node('style');archiveStyle.textContent='.archive-year:has(>summary>.archive-controls)>summary::after,.archive-year:has(>summary>.archive-controls)>summary::before,.archive-year:has(>summary>.archive-controls)>summary::-webkit-details-marker{display:none!important;content:none!important}';summary.append(archiveStyle);
    const findPanel=node('details');findPanel.dataset.archiveKey='finds:'+year;findPanel.open=opened.has(findPanel.dataset.archiveKey)||(firstRender&&i===0);
    const missPanel=node('details');missPanel.dataset.archiveKey='misses:'+year;missPanel.open=opened.has(missPanel.dataset.archiveKey);
    for(const panel of [findPanel,missPanel]){const marker=node('summary');marker.hidden=true;panel.append(marker);}
    const controls=node('span','','archive-controls');controls.style.cssText='display:flex;align-items:center;gap:4px;margin-left:auto;flex-wrap:nowrap;min-width:0';
    const control=(label,panel)=>{const b=node('button',label);b.type='button';b.style.cssText='font:inherit;font-size:.75rem;line-height:1.2;color:inherit;background:transparent;border:0;padding:4px;white-space:normal;display:flex;align-items:center;gap:4px';if(controls.children.length)b.style.borderLeft='1px solid #607a57';const arrow=node('span',panel.open&&y.open?'▴':'▾');arrow.setAttribute('aria-hidden','true');b.append(arrow);const syncExpanded=()=>{const open=panel.open&&y.open;b.setAttribute('aria-expanded',String(open));arrow.textContent=open?'▴':'▾';};syncExpanded();y.addEventListener('toggle',syncExpanded);panel.addEventListener('toggle',syncExpanded);b.onclick=e=>{e.preventDefault();e.stopPropagation();if(!y.open){y.open=true;panel.open=true;}else panel.open=!panel.open;syncExpanded();};return b;};
    controls.append(control(findCount(all.reduce((n,g)=>n+g.items.length,0)),findPanel),control(format(misses.length,0)+' '+labels('Erfolglose Durchgänge','Unsuccessful visits','Sorties sans résultat','outcome.none'),missPanel));
    summary.querySelector('.archive-meta').replaceWith(controls);
    if(misses.length)missPanel.append(...misses.map(makeEntry));else missPanel.append(node('p',labels('Noch keine erfolglosen Durchgänge dokumentiert.','No unsuccessful visits recorded.','Aucune sortie sans résultat enregistrée.','outcome.none')));
    for(const [key,g] of [...species.entries()].sort((a,b)=>a[1].name.localeCompare(b[1].name,locale))){
      const s=accordion('species:'+year+':'+key,'archive-species',g.name,findCount(g.items.length)+' · '+format(g.items.reduce((n,e)=>n+e.count,0),0)+' '+labels('Stk.','pcs.','ex.', 'tr.ui.pieces'));
      const code=speciesForName(g.items[0].kind),name=g.name.toLowerCase();
      const art=/cup|becherling|peziz/.test(code+' '+name)?4:code==='yellow'?0:code==='black'?1:code==='halfFree'?2:/verpa|verpel|thimble/.test(code+' '+name)?3:5;
      const icon=node('span','','archive-art-icon');icon.setAttribute('aria-hidden','true');icon.style.cssText='display:block;width:38px;height:38px;background-image:url(data:image/webp;base64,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);background-size:600% 100%;background-position:'+art*20+'% center;background-repeat:no-repeat;';
      s.querySelector('summary').prepend(icon);
      const head=node('div','','archive-columns');head.append(node('span',labels('Datum','Date','Date', 'tr.ui.date')),node('span',labels('Anz.','Qty','Qté', 'tr.ui.amount')),node('span',labels('Reife','Stage','Stade', 'tr.ui.stage')));s.append(head,...g.items.map(makeEntry));findPanel.append(s);
    }y.append(findPanel,missPanel);return y;
  }));
}

// Account-scoped durable journal queue. Remote tombstones prevent stale imports on other devices.
const journalQueueKey = owner => 'morelscout.journal.pending.v1.'+owner;
const journalQueue = owner => JSON.parse(localStorage.getItem(journalQueueKey(owner)) || '{}');
let journalSyncRunning=false;
function queueJournalChanges(owner, before, after) {
  const pending=journalQueue(owner), old=new Map(before.map(e=>[e.id,e])), fresh=new Map(after.map(e=>[e.id,e]));
  for(const [id,e] of fresh) if(JSON.stringify(old.get(id))!==JSON.stringify(e)) pending[id]={entry_id:id,payload:e,deleted:false};
  const newlyDeleted = [...old.keys()].filter(id=>!fresh.has(id));
  for (const id of newlyDeleted) pending[id]={entry_id:id,payload:null,deleted:true};
  localStorage.setItem(journalQueueKey(owner),JSON.stringify(pending));
  if (newlyDeleted.length) rememberJournalDeletions(owner,newlyDeleted);
}
async function syncJournalCloud(){
  const owner=journalOwner;
  if(!owner||!journalReadable||journalSyncRunning||!navigator.onLine)return;
  journalSyncRunning=true;
  try {
    const account=await requireMember();
    if(account?.id!==owner||journalOwner!==owner)return;
    const headers={apikey:services.memberKey,Authorization:'Bearer '+account.token,'Content-Type':'application/json'};
    const url=services.memberUrl+'/rest/v1/private_journal_entries';
    const get=async()=>{
      const rows=[];
      for(let offset=0;;offset+=50){
        const res=await fetch(url+'?user_id=eq.'+encodeURIComponent(owner)+'&select=entry_id,payload,deleted&order=entry_id&limit=50&offset='+offset,{headers,cache:'no-store'});
        if(!res.ok)throw Error('Journal HTTP '+res.status);
        const page=await res.json();rows.push(...page);if(page.length<50)return rows;
      }
    };
    let remote=await get();
    if(journalOwner!==owner)return;
    const known=new Set(remote.map(r=>r.entry_id));
    const remoteDeleted = new Set(remote.filter(row=>row.deleted).map(row=>row.entry_id));
    const pending = journalQueue(owner);
    const deleted = rememberJournalDeletions(owner, [...remoteDeleted, ...Object.values(pending).filter(row=>row.deleted).map(row=>row.entry_id)]);
    for (const id of deleted) {
      if (remoteDeleted.has(id)) delete pending[id];
      else pending[id] = {entry_id:id,payload:null,deleted:true};
    }
    for(const e of entries)if(!deleted.has(e.id)&&!known.has(e.id)&&!Object.hasOwn(pending,e.id))pending[e.id]={entry_id:e.id,payload:e,deleted:false};
    localStorage.setItem(journalQueueKey(owner),JSON.stringify(pending));
    for(const row of Object.values(pending)){
      if(journalOwner!==owner)return;
      const res=await fetch(url+'?on_conflict=user_id,entry_id',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({...row,user_id:owner})});
      if(!res.ok)throw Error('Journal HTTP '+res.status);
      const latest=journalQueue(owner);
      if(JSON.stringify(latest[row.entry_id])===JSON.stringify(row)){delete latest[row.entry_id];localStorage.setItem(journalQueueKey(owner),JSON.stringify(latest));}
    }
    remote=await get();
    if(journalOwner!==owner)return;
    const confirmedDeleted = rememberJournalDeletions(owner, remote.filter(row=>row.deleted).map(row=>row.entry_id));
    const next = mergeEntries([], mergeJournalSync(remote, journalQueue(owner), confirmedDeleted));
    writeEntries(owner,next);entries=next;renderEntries();
  }catch(error){console.warn('Journal sync pending',error);if(journalOwner===owner)$('journal-status').textContent=language==='tr'?t('tr.ui.journalSyncPending'):'Fundbuch: lokal gespeichert – Synchronisierung ausstehend.';}
  finally{journalSyncRunning=false;}
}
window.addEventListener('online',syncJournalCloud);
window.addEventListener('focus',syncJournalCloud);
setInterval(syncJournalCloud,30000);

function commitEntries(next, message) {
  try {
    if (!journalOwner || !journalReadable) throw new Error('Journal storage is unreadable');
    const deleted = journalDeletions(journalOwner);
    next = next.filter(entry=>!deleted.has(entry.id));
    queueJournalChanges(journalOwner,entries,next);
    writeEntries(journalOwner,next);
    entries = next;
    void syncJournalCloud();
    renderEntries();
    $('journal-status').textContent = message;
    return true;
  } catch {
    $('journal-status').textContent = t('journal.saveFailed');
    return false;
  }
}

function startEditing(entry, recordHistory = true) {
  if(recordHistory)openJournalTab(entry.id);
  else revealJournalForm();
  editing = entry.id;
  journalDirty = false;
  journal.reset();
  for (const key of ['date','count','habitat','plants','notes']) fields[key].value = entry[key];
  for(const key of ['soilType','aspect','trees','development','moisture','event']) if(fields[key]) {const f=fields[key],v=entry.observation?.[key]??'';if(f.multiple){for(const o of f.options)o.selected=String(v).split(';').includes(o.value);}else f.value=v;}
  if(fields.trees?.value){fields.plants.value=[fields.plants.value,fields.trees.value].filter(Boolean).join('; ');fields.trees.value='';}
  journal.dispatchEvent(new Event('morel-habitat-refresh'));
  fields.kind.value = speciesForName(entry.kind) ?? 'other';
  fields.otherKind.value = speciesForName(entry.kind) ? '' : entry.kind;
  syncOtherKind();
  fields.searchOutcome.value=visitOutcome(entry)==='none'?'none':'found';
  fields.searchOutcome.dispatchEvent(new Event('change'));
  setJournalPoint([entry.lat,entry.lon]);
  fields.lat.value = entry.lat;
  fields.lon.value = entry.lon;
  locationEvidence=normalizeLocationEvidence(entry.locationEvidence);showLocationEvidence();
  renderDraftMarker();


  journalDirty = false;
  $('entry-title').textContent = t('journal.editTitle');
  $('cancel-edit').hidden = false;
  journal.scrollIntoView({block:'nearest'});
}

function resetForm() {
  editing = undefined;
  locationEvidence=normalizeLocationEvidence(null);showLocationEvidence();
  journalDirty = false;
  journal.reset();
  fields.date.value = clock();
  syncOtherKind();
  renderDraftMarker();
  $('entry-title').textContent = t('journal.new');
  $('cancel-edit').hidden = true;
}


journal.addEventListener('input', event => {
  journalDirty = true;
  if (['lat','lon'].includes(event.target.name)) {
    locationEvidence=normalizeLocationEvidence({source:'manual',changed:!!editing});showLocationEvidence();
    
    renderDraftMarker();
  }
});

$('cancel-edit').onclick = ()=>{resetForm();closeJournalTab();};
const journalTabs=node('div','','journal-view-tabs'), archiveTab=node('button',language==='tr'?t('tr.ui.myFinds'):language==='fr'?'Mes trouvailles':language==='en'?'My finds':'Meine Funde'), newTab=$('journal-new-entry');
archiveTab.type='button';newTab.textContent=language==='tr'?t('tr.ui.newFind'):language==='fr'?'Nouvelle trouvaille':language==='en'?'Record find':'Fund erfassen';journalTabs.append(archiveTab,newTab);journal.before(journalTabs);
const updateJournalTabs=()=>{archiveTab.setAttribute('aria-pressed',String(journal.hidden));newTab.setAttribute('aria-pressed',String(!journal.hidden));};
function revealJournalForm() {
  journal.hidden = false;
  requestAnimationFrame(() => {
    if (!journal.hidden && location.hash === '#fundbuch') fields.searchOutcome.closest('label').scrollIntoView({block:'center'});
  });
}
function openJournalTab(entryId = null) {
  if (location.hash === '#fundbuch' && !history.state?.journalForm) {
    history.pushState({journalForm:true,entryId},'',location.href);
  }
  revealJournalForm();
}
function closeJournalTab() {
  journal.hidden = true;
  if (location.hash === '#fundbuch' && history.state?.journalForm) history.back();
}
function restoreJournalTab() {
  if (location.hash !== '#fundbuch' || !journalOwner) return;
  const state = history.state;
  if (!state?.journalForm) { journal.hidden = true; return; }
  const entry = entries.find(item => item.id === state.entryId);
  if (state.entryId && !entry) { journal.hidden = true; return; }
  if (entry && editing !== entry.id) startEditing(entry,false);
  else {
    if (!entry && editing) resetForm();
    revealJournalForm();
  }
}
archiveTab.onclick=closeJournalTab;
newTab.onclick=()=>{if(journal.hidden){resetForm();openJournalTab();}};
window.addEventListener('popstate',restoreJournalTab);
new MutationObserver(updateJournalTabs).observe(journal,{attributes:true,attributeFilter:['hidden']});updateJournalTabs();
const filterToggle=node('button',language==='tr'?t('tr.ui.filters'):language==='fr'?'Filtres':language==='en'?'Filters':'Filter','journal-filter-toggle');filterToggle.type='button';const filterHost=document.querySelector('.journal-filters');filterHost.hidden=true;filterToggle.setAttribute('aria-expanded','false');filterToggle.onclick=()=>{filterHost.hidden=!filterHost.hidden;filterToggle.setAttribute('aria-expanded',String(!filterHost.hidden));};filterHost.before(filterToggle);
const mapOpen=$('journal-preview-open');document.querySelector('.journal-new-hero').append(mapOpen);mapOpen.replaceChildren();const mapSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');mapSvg.setAttribute('viewBox','0 0 24 24');mapSvg.setAttribute('width','24');mapSvg.setAttribute('height','24');mapSvg.setAttribute('fill','none');mapSvg.setAttribute('stroke','currentColor');mapSvg.setAttribute('stroke-width','1.7');const mapPath=document.createElementNS(mapSvg.namespaceURI,'path');mapPath.setAttribute('d','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15');mapSvg.append(mapPath);mapOpen.append(mapSvg);const mapLabel=node('span');mapLabel.id='journal-preview-label';mapLabel.hidden=true;mapOpen.append(mapLabel);
$('journal-preview-open').onclick=()=>{const dialog=$('journal-map-dialog');dialog.showModal();ensureMap('journal',setJournalPoint);requestAnimationFrame(()=>{maps.journal?.map.invalidateSize();maps.journal?.map.setView(searchLocation.center,searchLocation.zoom);});};
$('journal-map-close').onclick=()=>$('journal-map-dialog').close();
$('journal-map-dialog').addEventListener('close',()=>{$('journal-preview-open').focus();});
$('journal-map-expand').onclick=()=>{const map=$('journal-map');map.classList.toggle('journal-map-expanded');$('journal-map-expand').setAttribute('aria-label',map.classList.contains('journal-map-expanded')?t('ui.app.shrinkMap'):t('ui.app.openFindMap'));$('journal-map-expand').setAttribute('aria-pressed',String(map.classList.contains('journal-map-expanded')));maps.journal?.map.invalidateSize();};
for(const id of ['journal-filter-kind','journal-filter-year','journal-filter-month'])$(id).onchange=()=>{journalShowAll=false;renderEntries();};
const archiveKindSelect=$('journal-filter-kind');
const archiveKindPicker=node('details');archiveKindPicker.style.cssText='width:100%;min-width:0;color:#e6eadf';
const archiveKindSummary=node('summary');archiveKindSummary.style.cssText='padding:10px 12px;border:1px solid #62795b;border-radius:10px;background:#10271d;color:#c6ad72;cursor:pointer;overflow-wrap:anywhere';
const archiveKindChoices=node('div');archiveKindChoices.style.cssText='display:grid;gap:4px;padding:6px;border:1px solid #62795b;border-radius:10px;background:#10271d';
archiveKindPicker.append(archiveKindSummary,archiveKindChoices);archiveKindSelect.after(archiveKindPicker);archiveKindSelect.hidden=true;archiveKindSelect.style.display='none';
function syncArchiveKindPicker(){archiveKindSummary.textContent=archiveKindSelect.selectedOptions[0]?.textContent||t('ui.app.allSpecies');archiveKindChoices.replaceChildren(...Array.from(archiveKindSelect.options,o=>{const b=button((o.selected?'✓ ':'')+o.textContent,()=>{archiveKindSelect.value=o.value;archiveKindPicker.open=false;archiveKindSelect.dispatchEvent(new Event('change'));syncArchiveKindPicker();});b.type='button';b.setAttribute('aria-pressed',String(o.selected));b.style.cssText='text-align:left;background:#10271d;color:'+(o.selected?'#e5c373':'#e6eadf')+';border:0;padding:10px;';return b;}));}
new MutationObserver(syncArchiveKindPicker).observe(archiveKindSelect,{childList:true});archiveKindSelect.addEventListener('change',syncArchiveKindPicker);syncArchiveKindPicker();

$('journal-show-all').onclick=()=>{journalShowAll=!journalShowAll;renderEntries();};
if (language !== 'de') {
  for (const id of ['new-title', 'new-subtitle', 'new-tagline', 'label-finds', 'label-sites', 'label-species', 'label-visits', 'new-entry', 'legend-label', 'preview-label', 'map-close-label', 'list-title']) {
    $('journal-'+id).textContent = t('journal.dashboard.'+id);
  }
}
journal.onsubmit = async event => {
  event.preventDefault();
  if (!journalOwner) return;
  const revision = journalRevision;
  const data = new FormData(journal);
  const entryId = editing;
  const previous = entries.find(entry => entry.id === entryId);
  const save = journal.querySelector('button:not([type])');
  save.disabled = true;
  try {
    const unsuccessful=data.get('searchOutcome')==='none';
    const photos = unsuccessful?[]:await readPhotos(fields.photos.files);
    if (revision !== journalRevision || entryId !== editing || (entryId && !entries.some(entry => entry.id === entryId))) return;
    const entry = {
      id:entryId || crypto.randomUUID(),
      date:data.get('date'), kind:(unsuccessful?'':data.get('kind') === 'other' ? (data.get('otherKind') || '').trim() : ({yellow:'Speisemorchel-Gruppe',black:'Spitzmorchel-Gruppe',halfFree:'Käppchenmorchel',cup:'Aderiger Morchelbecherling',thimbleCap:'Böhmische Verpel',thimbleConica:'Fingerhutverpel'}[data.get('kind')] ?? data.get('kind')).trim()),
      locationEvidence:normalizeLocationEvidence(locationEvidence),
      outcome:unsuccessful?'none':'found', observation:observationData({...previous?.observation,...Object.fromEntries(['soilType','aspect','trees','development','moisture','event'].map(k=>[k,['soilType','event'].includes(k)?data.getAll(k).filter(Boolean).join(';'):data.get(k)]))}),
      count:unsuccessful?0:Number(data.get('count')), lat:Number(data.get('lat')), lon:Number(data.get('lon')),
      habitat:data.get('habitat'), plants:data.get('plants'), notes:data.get('notes'),
      visibility:unsuccessful?'private':previous?.visibility ?? 'private',
      ...(previous?.communityOwner ? {communityOwner:previous.communityOwner} : {}),
      photos:unsuccessful?[]:(photos.length || data.has('removePhotos') ? photos : previous?.photos || []),
    };
    if(unsuccessful){if(previous?.communityOwner)throw Error('Published finds cannot be converted to unsuccessful visits.');delete entry.observation.development;}
    if (entry.outcome === 'found') {
      if (!entry.kind) throw new Error(t('journal.needKind'));
      if (entry.count < 1) throw new Error(t('outcome.needCount'));
    }
    if(!validCoordinates([(fields.lat.value===''?NaN:Number(fields.lat.value)),(fields.lon.value===''?NaN:Number(fields.lon.value))]))throw Error(t('ui.app.invalidLocation'));
    const quality=findLocationQuality(entry,entries);if(quality.flags.length&&!await appConfirm(t('ui.app.checkLocationPossibleDuplicateInaccurateGpsHistoricalGp')))return;
    if(entry.date>clock())throw Error(language==='fr'?'Date future invalide':t('ui.app.futureFindDateIsInvalid'));
    entry.environment=previous?.date===entry.date&&previous.lat===entry.lat&&previous.lon===entry.lon?previous.environment:null;
    if(!entry.environment){try{entry.environment=await fetchFindEnvironment(entry);}catch(error){console.warn('Find weather unavailable',error);}}
    if(journal.hidden||revision!==journalRevision||entryId!==editing||(entryId&&!entries.some(e=>e.id===entryId)))return;
    const next = previous ? entries.map(item => item.id === entry.id ? entry : item) : [entry, ...entries];
    const wantsPublic=!unsuccessful&&data.get('publishChoice')==='public';
    if(wantsPublic){if(!communityEnabled||!communitySession)throw Error(t('ui.app.publicReportingIsCurrentlyUnavailableSavePrivately'));if(!speciesForName(entry.kind))throw Error(t('ui.app.thisSpeciesCannotYetBePublished'));}
    if (commitEntries(next, t('journal.saved'))) {resetForm();closeJournalTab();if(wantsPublic)await shareEntry(entry.id,speciesForName(entry.kind));}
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
  if (!file || !journalOwner) return;
  const revision = journalRevision;
  try {
    if (file.size > 8_000_000) throw new Error('Backup exceeds the size limit');
    const backup = JSON.parse(await file.text());
    if (revision !== journalRevision) return;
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
  if(entry.communityOwner||entry.visibility!=='private')return wrapper;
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
  for (const [code,variant] of Object.entries(communitySpecies)) species.add(new Option((variant.label==='Gemeldetes Habitat'?t('ui.app.reportedHabitat'):t(variant.label)),code));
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
    const account = await requireMember();
    if (!account || account.id !== journalOwner) return false;
    await action({userId:account.id,token:account.token});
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
  const revision = journalRevision;
  if (!Object.hasOwn(communitySpecies,code) || !await appConfirm(t('community.confirmShare'))) return;
  if (revision !== journalRevision) return;
  await runCommunityAction('journal-status',async session => {
    if (revision !== journalRevision) return;
    const entry = entries.find(item => item.id === id);
    if (!entry || visitOutcome(entry) !== 'found' || (entry.communityOwner && entry.communityOwner !== session.userId)) return;
    
    const ref = await reportReference(id,session.userId);
    // Preserve the account association before attempting the remote write. A
    // timeout can follow a committed release, so a retry uses the same reference.
    if (revision !== journalRevision) return;
    if (!commitEntries(entries.map(item => item.id === id ? {...item, communityOwner:session.userId} : item),'')) return;
    await publishReport(session.token,ref,code,entry.lat,entry.lon,entry.date);
    refreshVisibleCommunity();
    refreshSeason(true);
    if (revision !== journalRevision) return;
    commitEntries(entries.map(item=>item.id===id?{...item,visibility:'approximate'}:item),'');
    $('journal-status').textContent = t('community.saved');
    await loadOwnedReports();
  });
}

async function deleteEntry(entry) {
  const revision = journalRevision;
  if (entry.communityOwner || entry.visibility !== 'private') return;
  if (!await appConfirm(t('ui.app.thisFindWillBePermanentlyRemovedFromYourJournal'),true)) return;
  if (revision !== journalRevision) return;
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
    const title = [turkishSpeciesLabel(report.german_name,report.species_code),report.scientific_name,t('community.grid',{region:report.region})].join(' · ');
    list.append(node('p',title));
  }
}

async function loadOwnedReports() {
  const revision = journalRevision;
  const session = memberSession();
  if (!session) return;
  const reports = await getReports(session.token);
  if (revision !== journalRevision) return;
  ownedReports = reports;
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
    const other=node('span',t('kind.other'));other.style.setProperty('--dot','#777b76');entries.append(other);
    legend.append(node('p',t('community.markerStyle')),entries);
    if (communityEnabled) legend.append(node('p',t('community.unverified')),button(t('community.refresh'),refreshVisibleCommunity));
  }
  const status = $('community-account-status');
  const habitatStatus=node('p','','habitat-report-status');habitatStatus.setAttribute('role','status');
  const habitatButton=button(t('ui.app.reportHabitatAtSearchPoint'),async()=>{
    habitatButton.disabled=true;
    try{
      const account=await requireMember();
      const session=account?{token:account.token,userId:account.id}:null;
      if(!session){memberPrompt();return;}
      const coords=[...(radarCursor||point)];
      const details=await new Promise(resolve=>{
        const dialog=node('dialog');dialog.className='habitat-report-dialog';dialog.setAttribute('aria-label',t('habitat.report.title'));dialog.style.cssText='position:fixed;inset:0;margin:auto;width:min(94vw,480px);max-width:94vw;max-height:90dvh;box-sizing:border-box;overflow:auto;background:#142a20;color:#e5eee7;border:1px solid #728575;border-radius:20px;padding:18px;z-index:9999;box-shadow:0 20px 70px #0009;';
        const style=node('style');style.textContent='.habitat-report-dialog::backdrop{background:rgba(5,15,10,.78);backdrop-filter:blur(4px)} .habitat-report-dialog input[type=checkbox]{accent-color:#e8bc60;width:20px;height:20px;flex:none} .habitat-report-dialog h3{color:#e8bc60;font-size:1rem;margin:16px 0 8px}';dialog.append(style);
        const form=node('form');form.style.cssText='display:block;margin:0;';const header=node('div');header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;';const title=node('h2',t('habitat.report.title'));title.style.cssText='color:#e8bc60;margin:0;font-size:1.35rem;';const close=button('×',()=>dialog.close());close.setAttribute('aria-label',t('common.close'));close.style.cssText='width:44px;height:44px;padding:0;font-size:26px;border-radius:50%;background:#203b2c;color:#e5eee7;border:1px solid #728575;';header.append(title,close);form.append(header,node('p',t('habitat.report.copy')));
        const makeChoices=(heading,values)=>{form.append(node('h3',heading));const group=node('div');group.style.cssText='display:grid;grid-template-columns:1fr;gap:6px;';form.append(group);return values.map(value=>{const label=node('label');label.style.cssText='display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid #526b58;border-radius:10px;background:#193327;margin:0;';const input=node('input');input.type='checkbox';input.value=value;label.append(input,document.createTextNode(t('habitat.report.value.'+value.replaceAll(' ','_'))));group.append(label);return input;});};
        const types=makeChoices(t('habitat.report.types'),['Streuobstwiese','Eschenbestand','Auwald','Pappelbestand','Birkenwald','Nadelwald-Wiesen-Übergang','Kalkschotterweg','Sonstiges Habitat']);
        const groups=makeChoices(t('habitat.report.groups'),['Speisemorchel-Gruppe','Spitzmorchel-Gruppe','Käppchenmorchel','Unbekannt']);
        const notes=node('textarea');notes.maxLength=500;notes.placeholder=t('habitat.report.notes');notes.style.cssText='width:100%;box-sizing:border-box;min-height:90px;margin-top:16px;background:#10271d;color:#e5eee7;border:1px solid #728575;border-radius:10px;padding:12px;';form.append(notes,node('p',t('habitat.report.visibility')));
        const message=node('p');form.append(message);
        let result=null;const submit=node('button',t('habitat.report.publish'));submit.type='submit';submit.style.cssText='width:100%;min-height:48px;background:#e8bc60;color:#142a20;border:0;border-radius:12px;font-weight:700;margin:8px 0;';const cancel=button(t('common.cancel'),()=>dialog.close());cancel.style.cssText='width:100%;min-height:44px;border-radius:12px;';form.append(submit,cancel);
        form.onsubmit=e=>{e.preventDefault();const selected=types.filter(x=>x.checked).map(x=>x.value);if(!selected.length){message.textContent=t('habitat.report.required');return;}result={types:selected,groups:groups.filter(x=>x.checked).map(x=>x.value),observation:notes.value.trim()};dialog.close();};
        dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();resolve(result);},{once:true});dialog.showModal();
      });if(!details||memberSession()?.userId!==session.userId)return;
      habitatStatus.textContent=t('ui.app.savingHabitat');
      const outcome=await habitatApi('/rest/v1/rpc/submit_habitat_report',{token:session.token,body:{report_ref:crypto.randomUUID(),latitude:Number(coords[0].toFixed(4)),longitude:Number(coords[1].toFixed(4)),find_date:clock(),...details}});
      if(outcome==='pending'||outcome==='duplicate'){
        habitatStatus.textContent=t('habitat.report.'+outcome);
        return;
      }
      if(outcome!=='published')throw Error('Unexpected habitat report status');
      habitatStatus.textContent=t('ui.app.habitatReported');
      const radar=maps.radar?.map;if(radar){radar.setView(coords,Math.max(14,radar.getZoom()));await refreshPublicFindings(radar);}
    }catch(error){console.warn('Habitat report failed',error);habitatStatus.textContent=t('ui.app.reportFailed');}
    finally{habitatButton.disabled=false;}
  });document.querySelector('.radar-map-frame').after(habitatButton,habitatStatus);habitatButton.style.cssText='display:block;width:100%;margin:12px 0 0;padding:12px 16px;min-height:44px;border-radius:12px;background:#e8bc60;color:#142a20;font-size:15px;font-weight:700;white-space:normal;position:static;height:auto;';
  if (!communityEnabled) status.textContent = t('community.disabled');
  renderCommunityAccount();
  $('community-login').onclick = () => openMemberMode(false);
  $('community-logout').onclick = () => logout().catch(() => communityStatus(t('community.failed')));
}

function syncOtherKind(){const show=fields.kind.value==='other';$('other-kind-label').hidden=!show;fields.otherKind.disabled=!show;}
function initObservationForm() {
  const optionLabel = value => ['young','mature','old','dry','moist','wet'].includes(value) ? t('value.'+value) : t('journal.option.'+value);
  const field=(key,label,options)=>{const wrap=node('label');wrap.append(node('span',label));const input=node(options?'select':'input');input.name=key;if(options){input.add(new Option('–',''));for(const value of options)input.add(new Option(optionLabel(value),value));}wrap.append(input);return wrap;};
  const extra=node('div');extra.style.cssText='display:grid;gap:12px';
  extra.append(
  field('soilType',t('ui.app.soilType'),['calcareous','loam','sand','clay','other']),
  field('aspect',t('ui.app.slopeAspect'),['N','NE','E','SE','S','SW','W','NW'].concat(['flat'])),
  field('trees',t('ui.app.associatedTrees')),
  field('development',t('ui.app.developmentStage'),observationFields.development),
  field('moisture',t('ui.app.observedSoilMoisture'),observationFields.moisture),
  field('event',t('ui.app.phenologicalIndicator'),['sloeBloom','stoneBloom','pearBloom','appleStart','appleFull','appleEnd','garlicBloom','ashLeaves']));
  const development=extra.querySelector('[name="development"]').closest('label');
  const habitat=fields.habitat;
  const habitatLabel=habitat.closest('label');
  const choices=node('div');choices.style.cssText='display:flex;flex-wrap:wrap;gap:7px;margin:8px 0';
  const habitatOptions=['orchard','floodplain','deciduous','mixed','coniferous','edge','path','gravel','birch','poplar','ditch','meadow','garden'];
  const syncHabitat=()=>{const values=habitat.value.split(';').map(v=>v.trim());for(const b of choices.querySelectorAll('button')){const active=values.includes(b.dataset.habitat);b.setAttribute('aria-pressed',String(active));b.style.background=active?'#e5c373':'#203d2e';b.style.color=active?'#11291f':'#e5c373';}};
  for(const id of [...habitatOptions].sort((a,b)=>optionLabel(a).localeCompare(optionLabel(b),locale))){const b=node('button',optionLabel(id));b.type='button';b.dataset.habitat=id;b.style.cssText='border:1px solid #71815d;border-radius:20px;padding:8px 12px;font-size:.85rem';b.onclick=()=>{const values=habitat.value.split(';').map(v=>v.trim()).filter(Boolean);habitat.value=(values.includes(id)?values.filter(v=>v!==id):[...values,id]).join('; ');habitat.dispatchEvent(new Event('input',{bubbles:true}));};choices.append(b);}
  habitat.before(choices);habitatLabel.after(development);
  habitat.placeholder=t('ui.app.otherHabitatOptional');
  const habitatPicker=node('details');habitatPicker.style.cssText='border:1px solid #526b55;border-radius:10px;padding:10px';const habitatSummary=node('summary',t('ui.app.selectHabitats'));habitatPicker.append(habitatSummary);choices.before(habitatPicker);habitatPicker.append(choices);habitat.addEventListener('input',()=>{habitatSummary.textContent=habitat.value?habitatOptions.filter(o=>habitat.value.split(';').map(v=>v.trim()).includes(o)).map(optionLabel).join(', ')||t('ui.app.selectHabitats'):t('ui.app.selectHabitats');});habitat.addEventListener('input',syncHabitat);journal.addEventListener('reset',()=>queueMicrotask(syncHabitat));journal.addEventListener('morel-habitat-refresh',syncHabitat);syncHabitat();
  const optional=node('details');optional.style.cssText='border:1px solid #526b55;border-radius:12px;padding:12px;margin:8px 0';optional.append(node('summary',t('ui.app.optionalDetails')));
  optional.append(fields.plants.closest('label'),extra,fields.notes.closest('label'));development.after(optional);
  const coordinateFields=fields.lat.closest('.fields');const manual=coordinateFields;for(const input of [fields.lat,fields.lon]){input.closest('label').hidden=true;input.closest('label').style.display='none';input.type='hidden';}const locationStatus=node('p');locationStatus.id='find-location-quality';locationStatus.setAttribute('role','status');manual.before(locationStatus);showLocationEvidence();
  const mapButton=node('button',t('ui.app.chooseLocationOnMap'),'secondary');mapButton.type='button';mapButton.onclick=()=>$('journal-preview-open').click();manual.before(mapButton);
  fields.count.min='1';

  const formText=(de,en,fr,key)=>language==='tr'?t(key):language==='fr'?fr:language==='en'?en:de;
  const formIcon=(d)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width','22');s.setAttribute('height','22');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.7');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d);s.append(p);return s;};
  const photo=fields.photos.closest('label');journal.querySelector('h2').after(photo);photo.classList.add('journal-photo-tile');
  const photoTitle=node('strong',formText('Fotos hinzufügen','Add photos','Ajouter des photos', 'tr.ui.addPhotos')),photoHint=node('small',formText('Fotos auswählen','Choose photos','Choisir des photos', 'tr.ui.pickPhotos'));
  photo.querySelector('span').hidden=true;photo.prepend(formIcon('M4 7h4l2-3h4l2 3h4v13H4Z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'),photoTitle,photoHint);
  const refreshPhoto=()=>{photoHint.textContent=fields.photos.files.length?fields.photos.files.length+' '+formText('Datei(en) ausgewählt','file(s) selected','fichier(s) sélectionné(s)', 'tr.ui.selectedFiles'):formText('Fotos auswählen','Choose photos','Choisir des photos', 'tr.ui.pickPhotos');};fields.photos.addEventListener('change',refreshPhoto);journal.addEventListener('reset',()=>queueMicrotask(refreshPhoto));
  const mapCopy=node('span');mapCopy.append(node('strong',formText('Fundort','Find location','Lieu de découverte', 'tr.ui.location')),locationStatus);mapButton.replaceChildren(formIcon('M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0'),mapCopy,node('span','›'));mapButton.classList.add('journal-location-tile');
  const dateLabel=fields.date.closest('label');dateLabel.querySelector('span').prepend(formIcon('M3 5h18v16H3Z M3 10h18 M7 2v6 M17 2v6'));
  const countWrap=node('div','','journal-stepper');fields.count.before(countWrap);const step=(delta)=>{const b=node('button',delta<0?'−':'+');b.type='button';b.setAttribute('aria-label',delta<0?formText('Anzahl verringern','Decrease quantity','Diminuer la quantité','tr.form.decrease'):formText('Anzahl erhöhen','Increase quantity','Augmenter la quantité','tr.form.increase'));b.onclick=()=>{fields.count.value=Math.max(1,(Number(fields.count.value)||1)+delta);fields.count.dispatchEvent(new Event('input',{bubbles:true}));};return b;};countWrap.append(step(-1),fields.count,step(1));
  const closeForm=node('button','×','journal-form-close');closeForm.type='button';closeForm.setAttribute('aria-label',formText('Formular schließen','Close form','Fermer le formulaire', 'tr.ui.closeForm'));closeForm.onclick=closeJournalTab;closeForm.style.alignSelf='flex-end';journal.querySelector('h2').after(closeForm);
  const mainPickers=[['kind','M4 13a8 8 0 0 1 16 0H4Z M10 13v7h4v-7'],['habitat','M12 2 5 12h4l-5 7h16l-5-7h4Z M12 19v3'],['development','M4 20Q3 4 20 4Q20 21 4 20 M4 20 15 9']];
  for(const [key,d] of mainPickers){const label=fields[key].closest('label');label.classList.add('journal-main-picker');label.querySelector('span').prepend(formIcon(d));}
  optional.classList.add('journal-optional-tile');optional.querySelector('summary').prepend(formIcon('M4 6h12 M4 12h12 M4 18h8 M19 15v6 M16 18h6'));



  
  for(const [code,variant] of Object.entries(communitySpecies)) if(code!=='habitat') fields.kind.add(new Option(t(variant.label),code));
  fields.kind.add(new Option(t('kind.other'),'other'));
  const chipStyle='border:1px solid #71815d;border-radius:20px;padding:8px 12px;font-size:.85rem';
  // Native select boxes keep single-choice fields compact.
  fields.kind.insertBefore(new Option(t('ui.app.selectSpecies'),''),fields.kind.firstChild);fields.kind.required=true;fields.kind.value='';
  const vegetation=fields.plants, tree=fields.trees;
  vegetation.closest('label').querySelector('span').removeAttribute('data-i18n');
  vegetation.closest('label').querySelector('span').textContent=t('ui.app.associatedVegetation');
  tree.closest('label').hidden=true;tree.closest('label').style.display='none';
  const vegRow=node('div');vegRow.style.cssText='display:flex;flex-wrap:wrap;gap:7px;margin:8px 0';
  const vegOptions=['Esche','Apfelbaum','Pappel','Wildkirsche','Birke','Schlehe','Bärlauch','Schlüsselblume','Scharbockskraut','Buschwindröschen','Knabenkraut','Löwenzahn'];
  const refreshVeg=()=>{const values=vegetation.value.split(';').map(v=>v.trim());for(const b of vegRow.children){const active=values.includes(b.dataset.value);b.setAttribute('aria-pressed',String(active));b.style.background=active?'#e5c373':'#203d2e';b.style.color=active?'#11291f':'#e5c373';}};
  for(const de of [...vegOptions].sort((a,b)=>optionLabel(a).localeCompare(optionLabel(b),locale))){const b=node('button',optionLabel(de));b.type='button';b.dataset.value=de;b.style.cssText=chipStyle;b.onclick=()=>{const values=vegetation.value.split(';').map(v=>v.trim()).filter(Boolean);vegetation.value=(values.includes(de)?values.filter(v=>v!==de):[...values,de]).join('; ');vegetation.dispatchEvent(new Event('input',{bubbles:true}));};vegRow.append(b);}
  vegetation.before(vegRow);const vegPicker=node('details');vegPicker.style.cssText='border:1px solid #526b55;border-radius:10px;padding:10px';vegPicker.append(node('summary',t('ui.app.selectVegetation')));vegRow.before(vegPicker);vegPicker.append(vegRow);vegetation.addEventListener('input',refreshVeg);journal.addEventListener('reset',()=>queueMicrotask(refreshVeg));journal.addEventListener('morel-habitat-refresh',()=>queueMicrotask(refreshVeg));refreshVeg();
  // Uniform expandable selection controls; keep canonical values in the original inputs.
  function unifyPicker(picker,row,input,options,placeholder){
    const summary=picker.querySelector('summary');
    picker.style.cssText='border:1px solid #526b55;border-radius:10px;background:#11291f;padding:0;overflow:hidden';
    summary.style.cssText='padding:13px 12px;min-height:48px;box-sizing:border-box;cursor:pointer;overflow-wrap:anywhere';
    row.style.cssText='display:grid;grid-template-columns:1fr;gap:4px;padding:8px;margin:0';
    for(const b of row.querySelectorAll('button')){b.style.cssText='border:1px solid #526b55;border-radius:7px;padding:10px;text-align:left;font-size:.9rem';}
    const custom=node('input');custom.type='text';custom.placeholder=t('ui.app.otherOptional');custom.style.cssText='margin:8px;width:calc(100% - 16px)';
    input.hidden=true;input.style.display='none';picker.append(custom);
    const refresh=()=>{const values=input.value.split(';').map(v=>v.trim()).filter(Boolean);summary.textContent=values.map(v=>options.find(o=>o[0]===v)?.[1]||v).join(', ')||placeholder;custom.value=values.filter(v=>!options.some(o=>o[0]===v)).join('; ');};
    custom.addEventListener('change',()=>{input.value=[...input.value.split(';').map(v=>v.trim()).filter(v=>options.some(o=>o[0]===v)),...custom.value.split(';').map(v=>v.trim()).filter(Boolean)].join('; ');input.dispatchEvent(new Event('input',{bubbles:true}));});
    input.addEventListener('input',refresh);journal.addEventListener('reset',()=>queueMicrotask(()=>{picker.open=false;refresh();}));journal.addEventListener('morel-habitat-refresh',()=>queueMicrotask(()=>{picker.open=false;refresh();}));refresh();
  }
  unifyPicker(habitatPicker,choices,habitat,habitatOptions.map(value=>[value,optionLabel(value)]),t('ui.app.selectHabitats'));
  const notesLabel=fields.notes.closest('label');habitatLabel.before(notesLabel);notesLabel.className=habitatLabel.className;fields.notes.rows=4;habitatLabel.hidden=true;habitatLabel.style.display='none';
  unifyPicker(vegPicker,vegRow,vegetation,vegOptions.map(value=>[value,optionLabel(value)]),t('ui.app.selectVegetation'));
  for(const key of ['kind','development','soilType','aspect','moisture','event']){const select=fields[key];if(select){select.style.minHeight='48px';select.style.borderRadius='10px';}}
  for(const select of journal.querySelectorAll('select')){
    const multi=['soilType','event'].includes(select.name);if(multi){select.multiple=true;for(const o of select.options)if(!o.value)o.remove();}
    const picker=node('details'),summary=node('summary'),row=node('div');
    picker.style.cssText='border:1px solid #526b55;border-radius:10px;background:#11291f;padding:0;overflow:hidden';
    summary.style.cssText='padding:13px 12px;min-height:48px;box-sizing:border-box;cursor:pointer;overflow-wrap:anywhere';
    row.style.cssText='display:grid;grid-template-columns:1fr;gap:4px;padding:8px;margin:0';
    picker.append(summary,row);select.after(picker);select.style.display='none';
    const refresh=()=>{summary.textContent=[...select.selectedOptions].map(o=>o.textContent).join(', ')||'–';for(const b of row.children){const active=[...select.selectedOptions].some(o=>o.value===b.dataset.value);b.setAttribute('aria-pressed',String(active));b.style.background=active?'#e5c373':'#203d2e';b.style.color=active?'#11291f':'#e5c373';}};
    for(const option of [...select.options].filter(o=>select!==fields.kind||o.value).sort((a,b)=>Number(!!a.value)-Number(!!b.value)||a.textContent.localeCompare(b.textContent,locale))){const b=node('button',option.textContent);b.type='button';b.dataset.value=option.value;b.style.cssText='border:1px solid #526b55;border-radius:7px;padding:10px;text-align:left;font-size:.9rem';b.onclick=()=>{if(multi)option.selected=!option.selected;else select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));select.dispatchEvent(new Event('input',{bubbles:true}));if(!multi)picker.open=false;refresh();};row.append(b);}
    select.addEventListener('change',refresh);journal.addEventListener('reset',()=>queueMicrotask(()=>{picker.open=false;refresh();}));journal.addEventListener('morel-habitat-refresh',()=>queueMicrotask(()=>{picker.open=false;refresh();}));select.addEventListener('invalid',()=>{picker.open=true;summary.focus();});refresh();
  }
  const visibility=field('publishChoice',t('ui.app.findVisibility'));
  visibility.querySelector('input').remove();
  const choicesVisibility=node('div');choicesVisibility.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';
  const hint=node('p');hint.style.fontSize='.85rem';
  for(const [value,label] of [['private',t('ui.app.private')],['public',t('ui.app.public')]]){
    const l=node('label');l.style.cssText='display:flex;align-items:center;gap:8px;border:1px solid #526b55;border-radius:10px;padding:12px';
    const radio=node('input');radio.type='radio';radio.name='publishChoice';radio.value=value;radio.defaultChecked=value==='private';l.append(radio,node('span',label));choicesVisibility.append(l);
  }
  visibility.classList.add('journal-visibility');visibility.append(choicesVisibility,hint);
  choicesVisibility.style.gridTemplateColumns='1fr';
  for(const l of choicesVisibility.children){const radio=l.querySelector('input'),pub=radio.value==='public',caption=l.querySelector('span');const copy=node('span','','journal-visibility-copy');copy.append(node('strong',pub?formText('Öffentlicher Fund','Public find','Trouvaille publique','tr.form.public'):formText('Privater Fund','Private find','Trouvaille privée','tr.form.private')),node('small',pub?formText('Mit der Community teilen','Share with the community','Partager avec la communauté','tr.form.share'):formText('Nur für dich sichtbar','Visible only to you','Visible uniquement par vous','tr.form.onlyYou')));caption.replaceWith(copy);l.prepend(formIcon(pub?'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2q-8 10 0 20q8-10 0-20':'M5 10h14v11H5Z M8 10V6a4 4 0 0 1 8 0v4'));l.append(radio);}
  const infoHeading=node('h3',formText('Fundinformationen','Find information','Informations sur la trouvaille', 'tr.ui.findDetails'),'journal-form-section');fields.date.closest('.fields').before(infoHeading);
  const optionalSummary=optional.querySelector('summary');optionalSummary.replaceChildren(node('strong',formText('Standort & Beobachtungen','Site & observations','Lieu et observations', 'tr.ui.siteObservations')),node('small',formText('Freiwillige Zusatzangaben','Optional details','Informations facultatives', 'tr.ui.optionalDetails')));
  const photoIcon=photo.querySelector('svg'),photoCircle=node('span','','journal-photo-circle');photoIcon.before(photoCircle);photoCircle.append(photoIcon);
  journal.classList.add('journal-refined-form');
  const submit=journal.querySelector('button:not([type]),button[type="submit"]');submit.before(visibility);
  const syncVisibility=()=>{const pub=fields.publishChoice.value==='public';hint.textContent=pub?t('ui.app.publicReportsAreOptionalGriddedAndCannotNormallyBeWithd'):t('ui.app.theFindRemainsPrivate');submit.textContent=pub?t('ui.app.publishFind'):t('ui.app.saveFind');};
  choicesVisibility.addEventListener('change',syncVisibility);journal.addEventListener('reset',()=>queueMicrotask(syncVisibility));syncVisibility();
  const outcomeLabel=node('label');outcomeLabel.append(node('span',t('outcome.label')));
  const outcomeSelect=node('select');outcomeSelect.name='searchOutcome';
  outcomeSelect.add(new Option(language==='tr'?'Başarılı buluntu':language==='fr'?'Trouvaille réussie':language==='en'?'Successful find':'Erfolgreicher Fund','found'));
  outcomeSelect.add(new Option(language==='tr'?'Sonuçsuz arama':language==='fr'?'Sortie sans résultat':language==='en'?'Unsuccessful visit':'Erfolgloser Durchgang','none'));
  outcomeLabel.append(outcomeSelect);outcomeLabel.style.cssText='display:grid;gap:12px;padding:16px;border:1px solid #526b55;border-radius:12px;background:#102d22;color:#e5c373;font-weight:700';outcomeLabel.firstChild.prepend(formIcon('M4 5h16v14H4Z M8 12l3 3 5-6'));outcomeSelect.style.cssText='min-height:48px;border-radius:10px;color:inherit';closeForm.after(outcomeLabel);
  const syncOutcome=()=>{const none=outcomeSelect.value==='none';fields.count.min=none?'0':'1';if(none)fields.count.value='0';else if(Number(fields.count.value)<1)fields.count.value='1';fields.count.readOnly=none;for(const el of [photo,fields.removePhotos.closest('label'),fields.count.closest('label')]){el.hidden=none;el.style.display=none?'none':'';}fields.photos.disabled=none;fields.removePhotos.disabled=none;for(const b of countWrap.querySelectorAll('button'))b.disabled=none;development.hidden=none;development.style.display=none?'none':'';fields.development.disabled=none;fields.kind.required=!none;fields.kind.disabled=none;const kindLabel=fields.kind.closest('label');kindLabel.hidden=none;kindLabel.style.display=none?'none':'';if(none){$('other-kind-label').hidden=true;fields.otherKind.disabled=true;}else syncOtherKind();if(none)fields.publishChoice.value='private';const publicRadio=choicesVisibility.querySelector('input[value="public"]');publicRadio.disabled=none;publicRadio.closest('label').hidden=none;publicRadio.closest('label').style.display=none?'none':'flex';syncVisibility();};
  outcomeSelect.addEventListener('change',syncOutcome);journal.addEventListener('reset',()=>queueMicrotask(syncOutcome));
  fields.kind.addEventListener('change',syncOtherKind);
  syncOtherKind();syncOutcome();
}

function refreshSeason(reloadPublic = false) {
  updateSeason({point,finds:entries.filter(e=>visitOutcome(e)==='found'),radius:searchLocation.radius,visible:activeMap === 'radar',reloadPublic:reloadPublic === true});
}

function renderLocalRadar() {
  refreshSeason();

}

translateDocument(document);
if (language === 'tr') {
  document.querySelectorAll('a[href^="./datenschutz.html"]').forEach(link => {
    link.href = './datenschutz-tr.html' + link.hash;
  });
  document.querySelectorAll('.legal-footer-links a[href^="./rechtliches.html"]').forEach(link => {
    link.href = './rechtliches-tr.html' + link.hash;
  });
}
renderHabitatTargets();
initializeCommunity();
$('radius').value = searchLocation.radius;
initObservationForm();
{
 const page=$('profil'), account=$('member-account'), awards=$('profile-achievements');
 const settings=[...page.querySelectorAll(':scope > article')].filter(a=>a!==account&&a!==awards);
 const wrap=(article,label)=>{const d=node('details');d.className='card';d.style.cssText='margin:10px 0;padding:16px;background:#142e23';const title=node('summary');title.style.cssText='color:#e5c373;font-weight:700;cursor:pointer;padding:4px 0;display:flex;align-items:center;gap:12px;list-style:none';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','24');svg.setAttribute('height','24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',article===awards?'M7 3h10v7a5 5 0 0 1-10 0Z M7 5H3v3a4 4 0 0 0 4 4 M17 5h4v3a4 4 0 0 1-4 4 M12 15v5 M7 21h10':article.querySelector('#language')?'M3 5h12 M9 2v3 M5 5q1 7 9 10 M13 5Q12 12 3 16 M14 21l4-10 4 10 M16 17h4':article.classList.contains('community-panel')?'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M1 21v-3q7-8 14 0v3 M17 4a4 4 0 0 1 0 8 M17 15q6 0 6 6':'M12 2l9 4v6q0 6-9 10Q3 18 3 12V6Z M8 12l3 3 5-6');svg.append(path);const caption=node('span',label);caption.style.flex='1';const arrow=node('span','›');arrow.style.cssText='font-size:1.5rem;line-height:1';d.addEventListener('toggle',()=>arrow.textContent=d.open?'⌄':'›');title.append(svg,caption,arrow);article.before(d);d.append(title,article);article.style.cssText='border:0;background:transparent;padding:14px 0 0;margin:0;box-shadow:none';return d;};
 wrap(awards,t('ui.app.myAchievements'));
 for(const a of settings){const lang=a.querySelector('#language');const d=wrap(a,lang?t('ui.app.language'):a.classList.contains('community-panel')?t('ui.app.communitySettings'):t('ui.app.privacyData'));if(lang){const value=node('span',languages[language].name);value.style.cssText='color:#b4c6b8;font-size:.8rem;font-weight:400';d.firstChild.insertBefore(value,d.firstChild.lastChild);}}

}

const updateTerrain = initializeEnvironmentView(() => point,displayDate);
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
languagePicker.onchange = async () => {
  const code = languagePicker.value;
  if (journalDirty && !await appConfirm(t('profile.unsaved'))) {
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

const standalone = matchMedia('(display-mode: standalone)');
let enteredTextThisVisit = false;
document.addEventListener('input', event => {
  if (event.target.matches?.('textarea, [contenteditable], input:not([type="range"])')) enteredTextThisVisit = true;
});

function refreshStandaloneLanguage() {
  if (document.hidden || !(standalone.matches || navigator.standalone)) return;
  // Defer a language change to the next launch if the user may have a draft open.
  if (!journalDirty && !enteredTextThisVisit && currentLanguage() !== language) location.reload();
}

window.addEventListener('languagechange', refreshStandaloneLanguage);
document.addEventListener('visibilitychange', refreshStandaloneLanguage);
window.addEventListener('pageshow', refreshStandaloneLanguage);

resetForm();
showSearchPoint();
renderEntries();
function seasonBookFigure(path,caption) {
  const figure=node('figure','','habitat-book-figure');
  const img=previewImage(path,caption,undefined,true);
  figure.append(img,node('figcaption',caption));
  return figure;
}

function renderPhenologyPhase({id,paragraphs,cues,photos}) {
  const key = 'knowledge.phenology.'+id;
  const section = node('section','','phenology-phase');
  const title = node('h4',t(key+'.title'));
  title.id = 'phenology-'+id;
  section.setAttribute('aria-labelledby',title.id);
  section.append(title);
  const rows=Math.max(paragraphs,photos?.length||0);
  for (let i=0;i<rows;i++) {
    if (cues && i===1) {
      section.append(node('p',t(key+'.cues')));
      const list=node('ul');
      list.append(...cues.map(cue=>node('li',t(key+'.'+cue))));
      section.append(list);
    }
    const row=node('div','','habitat-book-section');
    if(photos?.[i]) {
      const [caption,path]=photos[i];
      row.append(seasonBookFigure(path,t('knowledge.phenology.photo.'+caption)));
    }
    if(i<paragraphs) row.append(node('p',t(key+'.p'+(i+1))));
    section.append(row);
  }
  return section;
}

function renderChapter([id, count, sources]) {
  const key = 'knowledge.' + id;
  const paragraphs = Array.from({length:count}, (_, index) => node('p', t(key + '.p' + (index + 1))));
  if (id === 'plants') paragraphs.splice(0, paragraphs.length, ...paragraphs.flatMap((p,i) => [node('h4',t(key + '.heading' + (i+1))),p]));
  const chapter = node('article', '', 'card');
  const illustrations = {
    yellowHabitats:['yellowMorel'], floodplain:['ash','wildGarlic'],
    identification:['falseMorel','giantFalseMorel','thimbleCap'],
    halfFreeHabitats:['halfFree','thimbleConica','thimbleCap'], blackHabitats:['blackMorel'], cup:['veinedCup'],
    plants:['wildGarlic','autumnCrocus','lilyIllustration'],
  };
  const groups = illustrations[id] ?? [];
  const compact = ['yellowHabitats','floodplain','halfFreeHabitats','blackHabitats','cup'].includes(id);
  const habitatIllustrations = {
    yellowHabitats:[['orchard','Alte Streuobstwiese',0],['hedge','Lichter Laubwaldrand',1]],
    blackHabitats:[['gravel','Kalkgeschotterter Waldweg',0],['conifer','Nadelwaldrand',1],['mulch','Rindenmulchbeet',2]],
    halfFreeHabitats:[['ditch','Pappelbestand mit Waldgraben',0],['cherry','Blühender Heckenrand',1]],
    cup:[['floodplain','Feuchter Laubwald',0]],
    floodplain:[['floodplain','Auwald mit offenen Bodenstellen',0],['ditch','Erhöhte Uferbereiche',2]]
  };
  if(id==='plants') {
    chapter.classList.add('habitat-book');
    chapter.append(node('h3',t(key+'.title')));
    const garlic=imagesFor('wildGarlic')[0];
    const crocus=imagesFor('autumnCrocus');
    const leaves=crocus.find(photo=>photo.pfad.endsWith('Herbstzeitlose-Blattvergleich.jpg'));
    const bloom=crocus.find(photo=>photo.pfad.endsWith('goranh-autumn-crocus-3712937_1920.jpg'));
    const first=node('div','','habitat-book-section');
    if(garlic) first.append(seasonBookFigure(garlic.pfad,t('species.wildGarlic.name')));
    first.append(...paragraphs.slice(0,2));chapter.append(first);
    const second=node('div','','habitat-book-section');
    second.append(...paragraphs.slice(2));chapter.append(second);
    chapter.append(node('h4',t('species.autumnCrocus.name')));
    const selected=[leaves,bloom].filter(Boolean);
    const pair=node('div','','gallery knowledge-gallery');
    for(const photo of selected) {
      const figure=node('figure');
      figure.append(previewImage(photo.pfad,t('species.autumnCrocus.name'),undefined,true));
      if(photo.author) figure.append(node('figcaption',photo.author+' · '+photo.license));
      pair.append(figure);
    }
    chapter.append(pair,...packageGallery('lilyIllustration'),node('h4',t('filter.companionFungi')));
    const companion=node('div','','habitat-book-section');
    const mayPhoto=seasonBookFigure('bilder/pilzpaket/stGeorgesMushroom/1.jpg',t('species.stGeorgesMushroom.name'));
    mayPhoto.append(node('figcaption','Holger Krisp · CC BY 4.0'));
    const mayIllustration = seasonBookFigure('1796482576524.jpg',t('species.stGeorgesMushroom.name'));
    const illustrationCaption = node('figcaption','','mycology-illustration-caption');
    illustrationCaption.append(node('span','✎ '+t('lexicon.aiIllustrationTitle'),'mycology-illustration-title'),node('span',t('lexicon.aiIllustrationOrigin'),'mycology-illustration-origin'));
    illustrationCaption.title = t('lexicon.aiIllustrationSafety');
    mayIllustration.querySelector('figcaption').replaceWith(illustrationCaption);
    companion.append(mayIllustration,mayPhoto,node('p',t('knowledge.plants.companionText')));
    chapter.append(companion);
    return chapter;
  }
  if(compact) {
    chapter.classList.add('habitat-book');
    chapter.append(node('h3',t(key+'.title')));
    paragraphs.forEach((paragraph,index)=>{
      const section=node('div','','habitat-book-section');
      for(const [name,caption,position] of habitatIllustrations[id] ?? []){
        if(position!==index)continue;
        const figure=node('figure','','habitat-book-figure');
        const img=node('img');img.src='assets/habitat-'+name+'.png';img.alt=language==='de'?caption:'Illustrative habitat';img.loading='lazy';img.decoding='async';
        figure.append(img,node('figcaption',language==='de'?caption:'Habitat illustration'));
        section.append(figure);
      }
      section.append(paragraph);chapter.append(section);
    });
    return chapter;
  }
  chapter.append(node('h3',t(key + '.title')), ...paragraphs,
    ...(compact ? [] : groups).flatMap(group => {
      const illustrations = id === 'yellowHabitats'
        ? [lexiconGallery(lexiconPhotos(group,species.find(([,key]) => key === group)[3]).slice(0,4),t('species.'+group+'.name'))]
        : id === 'floodplain' && group === 'ash'
          ? [lexiconGallery(lexiconPhotos(group).filter(photo => !photo.path.includes('/archiv/knospenzeichnung/')),t('species.'+group+'.name'))]
          : id === 'halfFreeHabitats'
            ? [lexiconGallery(lexiconPhotos(group),t('species.'+group+'.name'))]
            : packageGallery(group);
      if (id === 'cup') {
        const originals = species.find(([,key]) => key === group)[3];
        illustrations.unshift(gallery(originals.slice(0,id === 'cup' ? originals.length : 1).map(photo => 'photos/'+photo+'.jpg'),t('species.'+group+'.name'),true));
      }
      return illustrations.length ? [node('h4',t('species.'+group+'.name')), ...illustrations] : [];
    }),
    ...(id === 'plants' ? [node('h4',t('filter.companionFungi')),node('p',t('knowledge.plants.companionText'))] : []),
    ...(id === 'phenology' ? phenologyPhases.map(renderPhenologyPhase) : []));
  return chapter;
}

function renderKnowledge() {
  const contents = $('knowledge-contents');
  if (contents.childElementCount) return;
  for (const [group,items] of groups) {
    const title = t('knowledge.group.'+group);
    const section = $('wissen-'+group);
    const link = node('a');
    const german=language==='de';
    const label=group==='warmth'?(language==='tr'?t('tr.ui.warmthSun'):german?'Wärme und Sonne':'Warmth and sun'):title;
    const subtitle=group==='warmth'?(language==='tr'?t('tr.ui.warmthExposure'):german?'Sonneneinstrahlung, Hanglage und Windschutz':'Sun exposure, slope and shelter'):t('home.knowledge.'+group);
    const images={warmth:'waerme',conditions:'boden',sites:'lebensraum',season:'saison',field:'suche'};
    const reps={warmth:'blackMorel',conditions:'woodMercury',sites:'ash',season:'anemone',field:'yellowMorel'};
    const img=node('img');img.alt='';img.loading='lazy';
    const rep=species.find(row=>row[1]===reps[group]);const photo=rep&&lexiconPhotos(rep[1],rep[3])[0];
    img.onerror=()=>{img.onerror=null;if(photo)img.src=photo.path;else img.style.visibility='hidden';};
    img.src='assets/morel-guide-'+images[group]+'.webp';
    const caption=node('span','','woodland-species-caption');caption.append(node('strong',label),node('small',subtitle));
    link.classList.add('woodland-species-cover','morel-guide-card');
    link.append(img,caption,node('span','›','lexicon-arrow'));
    link.id = section.id+'-tab';
    link.href = '#' + section.id;
    link.addEventListener('click',event=>{if(location.hash===link.hash){event.preventDefault();location.hash='wissen';}});
    section.setAttribute('aria-labelledby',link.id);
    section.hidden = true;
    contents.append(link);
  }
  const bibliography=node('details','','knowledge-bibliography');
  bibliography.append(node('summary',t('bio.label')));
  for(const [,items] of groups){
    for(const [id,,sources] of items){
      if(!sources.length)continue;
      bibliography.append(node('h4',t('knowledge.'+id+'.title')));
      const list=node('ul');
      for(const source of sources){
        const [author,year,title,url]=references[source];
        const item=node('li');const link=node('a',title);link.href=url;
        item.append(author+' ('+(year ?? t('bio.undated'))+'). ',link);list.append(item);
      }
      bibliography.append(list);
    }
  }
  contents.append(bibliography);
}
refreshExperiences = initExperiences({node,button,card,gallery,displayDate,getSession:memberSession});
function syncJournalAccount() {
  const session = memberSession();
  const next = session?.userId;
  if (next === journalOwner) return;
  journalRevision++;
  journalOwner = next;
  communitySession = session;
  ownedReports = [];
  entries = [];
  journalReadable = false;
  journalShowAll = false;
  resetForm();
  for (const id of ['entries','journal-season-content','journal-achievements','profile-achievements','profile-badge-preview','profile-badge-heading']) {
    $(id)?.replaceChildren();
  }
  for (const id of ['journal-count-finds','journal-count-sites','journal-count-species','journal-count-visits']) $(id).textContent = '0';
  drawJournalSeasonBars([],true);
  for (const id of ['journal-filter-kind','journal-filter-year','journal-filter-month']) $(id).replaceChildren();
  $('journal-status').textContent = '';
  $('season-result').replaceChildren();
  if ($('journal-map-dialog').open) $('journal-map-dialog').close();
  const photo = $('photo-dialog');
  if (photo.open) photo.close();
  const largePhoto = photo.querySelector('img');
  largePhoto.removeAttribute('src');
  largePhoto.alt = '';
  $('photo-caption').textContent = '';
  closeMapInfo();
  for (const {map} of Object.values(maps)) map.closePopup();
  if (next) {
    try {
      entries = readEntries(next);
      journalReadable = true;
      void syncJournalCloud();
    } catch {
      $('journal-status').textContent = t('journal.readFailed');
    }
    if (communityEnabled) loadOwnedReports().catch(() => {});
  }
  renderCommunityAccount();
  renderEntries();
  route();
}

window.addEventListener('morelscout-member-identity',syncJournalAccount);
syncJournalAccount();
window.addEventListener('hashchange',route);
window.addEventListener('morelscout-account-change',()=>{if(['#fundbuch','#community'].includes(location.hash))route();});
window.addEventListener('focus',refreshSeason);
setInterval(() => { if (activeMap === 'radar' && !document.hidden) refreshSeason(); },15*60000);
route();
// Move the same live map and its controls into a top-layer dialog.
{const control=$('radar-fullscreen'),frame=control.closest('.radar-map-frame'),dialog=$('radar-map-modal'),radar=$('radar'),radius=$('radius').closest('.radar-radius-overlay');const nodes=[frame,radius,$('habitat-panel'),$('radar').querySelector('.radar-search-card'),$('habitat-detail')];let slots=[];let previousOverflow='';const resize=(focusSearch=false)=>{requestAnimationFrame(()=>requestAnimationFrame(()=>{const radarMap=maps.radar,map=radarMap?.map;if(!map)return;map.invalidateSize({pan:false});if(focusSearch&&dialog.open)map.setView(point,16,{animate:false});}));};const restore=()=>{if(!slots.length)return;for(const [el,slot] of slots)slot.replaceWith(el);slots=[];document.body.style.overflow=previousOverflow;control.setAttribute('aria-pressed','false');control.setAttribute('aria-label',t('ui.app.expandMap'));control.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg>';resize();};control.onclick=()=>{if(dialog.open){dialog.close();return;}previousOverflow=document.body.style.overflow;slots=nodes.map(el=>{const slot=document.createComment('radar fullscreen slot');el.before(slot);return [el,slot];});dialog.append(frame);frame.append(radius);for(const el of nodes.slice(2))dialog.append(el);dialog.showModal();document.body.style.overflow='hidden';control.setAttribute('aria-pressed','true');control.setAttribute('aria-label',t('ui.app.closeFullscreen'));control.textContent='✕';dialog.scrollTop=0;resize(true);};dialog.addEventListener('close',restore);window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();});}

// Viewport-based habitat browsing; coarse catalog cells avoid nationwide geometry downloads.
var wideTimer,wideAbort,wideLayer,wideMap,wideManifests,wideOverview;
const wideTileCache=new Map();
function scheduleWideHabitats(){clearTimeout(wideTimer);wideAbort?.abort();if(!$('radar-map-modal')?.open){wideLayer?.clearLayers();return;}const map=maps.radar?.map;if(!map)return;if(wideMap!==map){wideMap=map;wideLayer=L.layerGroup().addTo(map);map.on('moveend',scheduleWideHabitats);}maps.radar.sites.clearLayers();maps.radar.habitatLayers.clear();wideLayer.clearLayers();if(!habitatsVisible||map.getZoom()<7){return;}wideTimer=setTimeout(loadWideHabitats,220);}
async function loadWideHabitats(){const map=wideMap;if(!map||!habitatsVisible||map.getZoom()<7||!$('radar-map-modal').open)return;const controller=new AbortController();wideAbort=controller;const signal=controller.signal;try{const urls=['./habitat-data-deutschland/manifest.json','./habitat-data-birken-deutschland/manifest.json'];if(!wideManifests)wideManifests=await Promise.all(urls.map(async url=>{const u=new URL(url,location.href);const response=await fetch(u,{signal});if(!response.ok)throw Error('catalog');return {url:u,data:await response.json()};}));const bounds=map.getBounds(),zoom=map.getZoom();const cells=new Map();for(const {url,data} of wideManifests)for(const key of data.tiles){const [x,y]=key.split('_').map(Number);const box=L.latLngBounds([y*.25,x*.25],[(y+1)*.25,(x+1)*.25]);if(!bounds.intersects(box)||!maps.radar.circle.getBounds().intersects(box))continue;if(!cells.has(key))cells.set(key,{box,tiles:[]});cells.get(key).tiles.push(new URL(data.version+'/'+key+'.json',url));}if(signal.aborted)return;const next=L.layerGroup();const swap=()=>{if(signal.aborted||!habitatsVisible||map.getZoom()!==zoom||!$('radar-map-modal').open)return;wideLayer.clearLayers();next.eachLayer(layer=>wideLayer.addLayer(layer));};if(zoom<15&&(zoom<11||cells.size>24)){let overviewItems=habitatItems;try{if(!wideOverview){const response=await fetch('./habitat-overview.json',{signal});if(response.ok)wideOverview=(await response.json()).map(point=>({point}));}if(wideOverview)overviewItems=wideOverview;}catch(error){if(signal.aborted)return;}if(signal.aborted)return;for(const group of groupHabitatItems(overviewItems.filter(item=>bounds.contains(item.point)&&withinRadarHabitatRadius(item.point)),map,zoom)){const center=[group.reduce((a,x)=>a+x.point[0],0)/group.length,group.reduce((a,x)=>a+x.point[1],0)/group.length];L.marker(center,{icon:L.divIcon({className:'habitat-cluster compact-habitat-cluster',html:'<span>'+group.length+'</span>',iconSize:[30,30],iconAnchor:[15,15]}),bubblingMouseEvents:false}).on('click',()=>map.setView(center,Math.min(15,zoom+2))).addTo(next);}swap();return;}const records=new Map();for(const {tiles} of cells.values()){for(const url of tiles){let data=wideTileCache.get(url.href);if(!data){const response=await fetch(url,{signal,cache:'force-cache'});if(!response.ok)throw Error('tile');data=await response.json();wideTileCache.set(url.href,data);if(wideTileCache.size>48)wideTileCache.delete(wideTileCache.keys().next().value);}const manifest=wideManifests.find(m=>url.href.startsWith(new URL(m.data.version+'/',m.url).href));for(const record of data)records.set(record.id,{...record,source:manifest.data.sources[record.source]});}}if(signal.aborted)return;const items=[];for(const record of records.values()){const item=rateCatalogArea(record,point);if(item&&bounds.contains(item.point)&&withinRadarHabitatRadius(item.point)&&['orchard','floodplain','transition','birch'].includes(habitatCategory(item))&&(!isOtherOrchard(item)||zoom>=11))items.push(item);}for(const group of (zoom<15?groupHabitatItems(items,map,zoom):items.map(item=>[item]))){const item=group[0];if(zoom<15){const center=[group.reduce((a,x)=>a+L.latLng(x.point).lat,0)/group.length,group.reduce((a,x)=>a+L.latLng(x.point).lng,0)/group.length];L.marker(center,{icon:L.divIcon({className:'habitat-cluster',html:'<span>'+group.length+'</span>',iconSize:[30,30],iconAnchor:[15,15]}),bubblingMouseEvents:false}).on('click',()=>map.setView(center,Math.min(15,zoom+2))).addTo(next);continue;}for(const item of group){const category=habitatCategory(item),color=({orchard:'#ff9b43',floodplain:'#25d9ca',transition:'#c19aff',birch:'#b9e65b'})[category]||habitatColors[category];const secondary=isOtherOrchard(item);const layer=zoom>=14&&item.geometry?L.featureGroup([L.geoJSON(item.geometry,{style:{color,weight:secondary?2:3,fillColor:color,fillOpacity:secondary?.48:.65,opacity:1},bubblingMouseEvents:false}),L.marker(item.point,{icon:L.divIcon({className:'habitat-symbol',html:habitatSymbol(category,color),iconSize:[36,42],iconAnchor:[18,40]}),bubblingMouseEvents:false,keyboard:true})]):L.marker(item.point,{icon:L.divIcon({className:'habitat-symbol',html:habitatSymbol(category,color),iconSize:[36,42],iconAnchor:[18,40]}),bubblingMouseEvents:false});layer.bindTooltip(habitatName(item)).on('click',e=>showHabitat(item,e.originalEvent?.target)).addTo(next);}}swap();}catch(error){if(!signal.aborted)console.warn('Viewport habitat load failed',error);}}
$('radar-map-modal').addEventListener('close',()=>{scheduleWideHabitats();renderHabitatMarkers();});
$('radar-fullscreen').addEventListener('click',()=>{if($('radar-map-modal').open)scheduleWideHabitats();});

 document.getElementById('startup-splash')?.classList.add('startup-ready');

const reportedPopupStyle=node('style');reportedPopupStyle.textContent=`.morel-habitat-popup .leaflet-popup-content-wrapper,.morel-habitat-popup .leaflet-popup-tip{background:#142a20!important;color:#e5eee7!important;border:1px solid #728575;box-shadow:0 6px 24px #0008}.morel-habitat-popup .leaflet-popup-content{margin:16px 22px 16px 16px;line-height:1.45;font-size:14px}.morel-habitat-popup .reported-habitat-popup strong{color:#e8bc60!important;font-size:16px}.morel-habitat-popup .reported-habitat-popup p{color:#e5eee7!important;margin:8px 0!important;overflow-wrap:anywhere}.morel-habitat-popup .leaflet-popup-close-button{color:#e8bc60!important;font-size:22px!important}.leaflet-popup-pane:has(.morel-habitat-popup){z-index:1100!important}`;document.head.append(reportedPopupStyle);

/* Temporary beta installation entry; remove this block after beta. */
{
 const media=window.matchMedia('(display-mode: standalone)');
 const installed=()=>media.matches||navigator.standalone===true||window.matchMedia('(display-mode: window-controls-overlay)').matches;
 let pendingInstall=null,installedThisVisit=false;
 const installButton=node('button','MorelScout installieren');installButton.id='beta-install-button';installButton.type='button';
 installButton.style.cssText='display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;margin:12px 0;padding:12px 16px;border:1px solid #e8bc60;border-radius:14px;background:#e8bc60;color:#142a20;font-size:16px;font-weight:700;box-sizing:border-box;';
 const betaLang=document.documentElement.lang.split('-')[0];
 const betaCopy=({tr:[t('tr.install.beta'),t('tr.install.tryBeta')],de:['Beta-Version installieren','Teste MorelScout bereits vor der offiziellen Veröffentlichung.'],fr:['Installer la version bêta','Testez MorelScout avant sa sortie officielle.'],en:['Install beta version','Try MorelScout before its official release.']})[betaLang]||['Install beta version','Try MorelScout before its official release.'];
 const betaPanel=node('div');betaPanel.id='beta-install-panel';betaPanel.style.cssText='margin:10px 0 16px;padding:12px 14px;border:1px solid #e8bc60;border-radius:14px;background:#203d2e;text-align:center;';
 installButton.textContent='↓  '+betaCopy[0];installButton.style.margin='0 0 8px';const betaHint=node('p',betaCopy[1]);betaHint.style.cssText='margin:0;color:#e5eee7;font-size:.85rem;line-height:1.4';betaPanel.append(installButton,betaHint);
 const sync=()=>{betaPanel.hidden=installed()||installedThisVisit;betaPanel.style.display=betaPanel.hidden?'none':'block';};
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pendingInstall=event;sync();});
 window.addEventListener('appinstalled',()=>{pendingInstall=null;installedThisVisit=true;sync();});
 media.addEventListener?.('change',sync);
 installButton.onclick=async()=>{
   if(installed()){const d=node('dialog');d.style.cssText='background:#142a20;color:#e5eee7;border:1px solid #728575;border-radius:16px;padding:20px;max-width:85vw;';d.append(node('p',t('install.alreadyInstalled')),button(t('common.close'),()=>d.close()));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return;}
   if(pendingInstall){const prompt=pendingInstall;pendingInstall=null;try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted'){installedThisVisit=true;sync();}return;}catch(error){console.warn('Install prompt unavailable',error);}}
   const ua=navigator.userAgent;const ios=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);const android=/Android/i.test(ua);const mac=/Macintosh|Mac OS X/i.test(ua);const safari=/Safari/i.test(ua)&&!/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
   const instructions=ios?['iosOpen','iosShare','iosAdd']
     :android?['androidMenu','androidAdd','androidConfirm']
     :mac&&safari?['macMenu','macAdd']:['desktopMenu','desktopAdd','desktopFallback'];
   const dialog=node('dialog');dialog.style.cssText='width:min(90vw,420px);box-sizing:border-box;max-height:85dvh;overflow:auto;background:#142a20;color:#e5eee7;border:1px solid #728575;border-radius:18px;padding:22px;';
   const heading=node('h2',t('install.title'));heading.style.color='#e8bc60';const steps=node('ol');for(const step of instructions){const li=node('li',t('install.'+step));li.style.margin='12px 0';steps.append(li);}
   const close=button(t('common.close'),()=>dialog.close());close.style.cssText='width:100%;min-height:44px;background:#e8bc60;color:#142a20;border-radius:10px;font-weight:700;';dialog.append(heading,steps,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
 };
 document.querySelector('#start .home-hero')?.before(betaPanel);sync();
}

const popupControlStyle=document.createElement('style');popupControlStyle.textContent='#radar .morel-popup-open :is(.radar-map-actions,.radar-radius-overlay,#radar-fullscreen,.radar-compass){visibility:hidden!important}#radar .morel-popup-open #map{position:relative;z-index:1200!important}';document.head.append(popupControlStyle);

async function refreshAboutCounts() {
  const published = habitatApi('/rest/v1/rpc/public_map_counts').catch(() => null);
  const numberFormat = new Intl.NumberFormat(document.documentElement.lang || 'de');
  const fmt = n => numberFormat.format(n >= 100 ? Math.floor(n/100)*100 : n) + (n >= 100 ? '+' : '');
  const habitatCounts = [services.habitatCatalogGermanyUrl,services.habitatCatalogBirchUrl].map(async url => {
    const response = await fetch(url);
    if (!response.ok) throw Error(response.status);
    const {counts} = await response.json();
    return Object.values(counts).reduce((sum,count) => sum + Number(count),0);
  });
  const result = await Promise.allSettled([
    Promise.all(habitatCounts).then(async counts => {
      const publicCounts = await published;
      $('about-habitat-count').textContent = fmt(counts.reduce((sum,count) => sum + count,0) + Number(publicCounts?.habitats ?? 0));
    }),
    loadHistoricalMapCount().then(count => {
      $('about-record-count').textContent = fmt(count);
      fetch('./historical-data/map-count.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json();}).then(({europe})=>{if(Number.isSafeInteger(europe)&&europe>=0&&europe<=count){const el=$('about-europe-count');const lang=document.documentElement.lang;el.textContent=lang==='tr'?t('tr.ui.europeCount',{count:fmt(europe)}):lang==='de'?'Davon '+fmt(europe)+' in Europa':lang==='fr'?'Dont '+fmt(europe)+' en Europe':fmt(europe)+' in Europe';el.hidden=false;}}).catch(()=>{});
    }),
  ]);
  for (const check of result) if (check.status === 'rejected') console.warn('About count unavailable',check.reason);
}

// Contact form: user-controlled email submission, no server-side storage.
$('legal-contact-form')?.addEventListener('submit',event=>{event.preventDefault();const f=new FormData(event.currentTarget);const subject=String(f.get('subject')||'').replace(/[\r\n]/g,' ');const body=['Name: '+String(f.get('name')||''),'E-Mail: '+String(f.get('email')||''),'',String(f.get('message')||'')].join('\n');location.href='mailto:morelscout@gmx.de?subject='+encodeURIComponent('MorelScout: '+subject)+'&body='+encodeURIComponent(body);});


 // One startup location fix, never continuously follow or override manual map interaction.
 {
   let accepted=false;
   try{accepted=localStorage.getItem('morelscout-gps-consent')==='1';}catch{}
   if(accepted && navigator.geolocation){
     const initialPoint=point, initialCenter=searchLocation.center, initialZoom=searchLocation.zoom;
     let interacted=false;
     const cancel=event=>{if(event.target.closest?.('#radar,#radar-map-modal'))interacted=true;};
     document.addEventListener('pointerdown',cancel,true);
     document.addEventListener('keydown',cancel,true);
     const cleanup=()=>{document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('keydown',cancel,true);};
     navigator.geolocation.getCurrentPosition(({coords})=>{
       cleanup();
       if(interacted||point!==initialPoint||searchLocation.center!==initialCenter||searchLocation.zoom!==initialZoom||radarCursor)return;
       const position=[coords.latitude,coords.longitude];
       if(!validCoordinates(position))return;
       currentGps=position;
       setPoint(position,{source:'gps'});
     },cleanup,{timeout:12000,maximumAge:30000,enableHighAccuracy:false});
   }
 }

$('habitat-status').addEventListener('click',()=>{if(habitatItems.length&&!$('habitat-results-dialog').open)$('habitat-results-dialog').showModal();});
