import {mergeMapGroups} from './map-clusters.js';
import {showMushroom,closeMapInfo} from './map-info.js';
import {t as translateUi} from './i18n.js';
import {morelPin} from './morel-pin.js';
const importPath = './historical-data/morelscout_historical_occurrences.csv';
let importedPromise;
const gbifRoot = './historical-data/gbif-0027699/';
const gbifTiles = new Map();
let gbifManifest;

async function loadGbifJson(path) {
  const response = await fetch(gbifRoot + path);
  if (!response.ok) throw Error('GBIF import ' + response.status);
  return response.json();
}

export function loadGbifImportManifest() {
  return gbifManifest ??= loadGbifJson('manifest.json').catch(error => {
    gbifManifest = undefined;
    throw error;
  });
}

async function loadGbifMapRecords(bounds) {
  const {tiles} = await loadGbifImportManifest();
  const visible = tiles.filter(key => {
    const [x,y] = key.split('_').map(Number);
    if (y*5 > bounds.getNorth() || (y+1)*5 < bounds.getSouth()) return false;
    return [-360,0,360].some(offset => x*5+offset <= bounds.getEast() && (x+1)*5+offset >= bounds.getWest());
  });
  const records = [];
  for (let offset=0; offset<visible.length; offset+=16) {
    const batch = await Promise.all(visible.slice(offset,offset+16).map(key => {
      if (!gbifTiles.has(key)) gbifTiles.set(key,loadGbifJson('tiles/'+key+'.json').catch(error => {
        gbifTiles.delete(key);
        throw error;
      }));
      return gbifTiles.get(key);
    }));
    for (const tile of batch) records.push(...tile);
  }
  return records;
}

export function parseHistoricalCsv(csv) {
  const rows = [];
  let fields = [], field = '', quoted = false;
  for (let i = 0; i < csv.length; i++) {
    const char = csv[i];
    if (char === '"') {
      if (quoted && csv[i+1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else if (char === '\n' && !quoted) {
      rows.push([...fields, field.replace(/\r$/, '')]);
      fields = [];
      field = '';
    } else field += char;
  }
  if (!quoted && (field || fields.length)) rows.push([...fields, field]);
  const headers = rows.shift();
  if (!headers) return [];

  const unique = new Map(), ids = new Set();
  for (const row of rows) {
    if (row.length !== headers.length) continue;
    const record = Object.fromEntries(headers.map((name,i) => [name,row[i]]));
    const {source,source_id,license,rights_holder,latitude,longitude,scientific_name,event_date,issues} = record;
    if (!source || !source_id || !scientific_name || !['CC0 1.0','CC BY 4.0'].includes(license)
        || (license === 'CC BY 4.0' && !rights_holder?.trim())
        || issues?.split(';').some(issue => ['STAGING_ONLY','COUNTRY_COORDINATE_MISMATCH'].includes(issue))) continue;
    const lat = Number(latitude), lon = Number(longitude);
    if (!latitude?.trim() || !longitude?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)
        || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const precision = Number(record.uncertainty_m);
    const uncertainty = Number.isFinite(precision) && precision > 0 ? precision : null;
    const id = record.gbif_id || source+':'+source_id;
    const key = [lat.toFixed(5),lon.toFixed(5),event_date?.slice(0,10),scientific_name.toLowerCase()].join('|');
    if (ids.has(id) || unique.has(key)) continue;
    ids.add(id);
    unique.set(key,{...record, id, lat, lon, uncertainty});
  }
  return [...unique.values()];
}

export function loadHistoricalImports() {
  // Candidate feeds require a separate editorial review before publication.
  return importedPromise ??= fetch(importPath).then(response => {
    if (!response.ok) throw Error('Historical CSV '+response.status);
    return response.text();
  }).then(parseHistoricalCsv).catch(error => {
    importedPromise = undefined;
    throw error;
  });
}

const legacyRoot='./morel-occurrences-deutschland/';
export function isUsableLegacyRecord(record,manifest) {
  const lat=Number(record.decimalLatitude),lon=Number(record.decimalLongitude);
  return Boolean(record.gbifId) && ['CC0_1_0','CC_BY_4_0'].includes(record.license)
    && record.countryCode==='DE' && !(record.gbifIssues||[]).includes('COUNTRY_COORDINATE_MISMATCH')
    && ['HUMAN_OBSERVATION','OBSERVATION','PRESERVED_SPECIMEN'].includes(record.basisOfRecord)
    && !/spore sampling|environmental sample/i.test(manifest.datasets[record.datasetKey]?.title||'')
    && lat>=47 && lat<=56 && lon>=5 && lon<=16;
}

export async function loadHistoricalMapCount() {
  const response=await fetch('./historical-data/map-count.json');
  if (!response.ok) throw Error('Historical map count '+response.status);
  const {count}=await response.json();
  if (!Number.isSafeInteger(count) || count<0) throw Error('Invalid historical map count');
  return count;
}

// Independent GBIF observation layer. Only public interpreted coordinates are used.
export function installHistoricalFinds(L,map,button,language,onToggle=()=>{},extraLayers=()=>[], regionsOnly=false) {
  const root=legacyRoot;
  const layer=L.layerGroup().addTo(map), selectionLayer=L.layerGroup().addTo(map), regionLayer=L.layerGroup().addTo(map), cache=new Map(); let selectedId=null;
  let regionalRecords=null, manifestPromise=null, regionalPromise=null; let manifest, enabled=false, revision=0, hiddenMarkers=new Map(), regroupTimer; const restore=()=>{for(const [m,opacity] of hiddenMarkers){m.setOpacity(opacity);if(m._icon)m._icon.style.pointerEvents='';}hiddenMarkers.clear();}; const schedule=()=>{clearTimeout(regroupTimer);if(enabled)regroupTimer=setTimeout(refresh,100);}; map.on('layeradd layerremove',e=>{if(extraLayers().some(g=>g.hasLayer(e.layer)))schedule();});
  const de=()=>language()==='de';
  const label=(a,b,key)=>language()==='tr'?translateUi(key):de()?a:b;
  const status=document.createElement('span');
  status.setAttribute('role','status'); status.style.cssText='display:block;font-size:.8rem;margin:.35rem 0';
  const panel=document.createElement('div'); panel.hidden=true; panel.className='radar-layer-panel'; const heading=document.createElement('h3');heading.className='radar-layer-title';const glyph=document.createElement('i');glyph.innerHTML=button.querySelector('svg').outerHTML;heading.append(glyph,document.createTextNode(translateUi('ui.historical-finds.historicalRecords'))); status.className='radar-layer-count';
  const species=document.createElement('select'), accuracy=document.createElement('select');
  const groups=[['all','Alle Arten','All species', 'tr.history.all'],['yellow','Speisemorcheln','Yellow morels', 'tr.history.yellow'],['black','Spitzmorcheln','Black morels', 'tr.history.black'],['half','Käppchenmorchel','Half-free morel', 'tr.history.half'],['verpa','Verpeln','Thimble-caps', 'tr.history.verpa'],['cup','Morchelbecherling','Veined cup', 'tr.history.cup'],['other','Weitere Morcheln / unbestimmt','Other / unidentified morels', 'tr.history.other']];

  const colors={yellow:'#ef2020',black:'#245ce5',half:'#ef2020',bohemica:'#ef2020',conica:'#ef2020',cup:'#ef2020',verpa:'#ef2020',other:'#7965a5'};
  for(const [v,a,b,key] of groups) species.add(new Option(label(a,b,key),v));
  for(const [v,a,b,key] of [['all','Alle Genauigkeiten','All accuracies', 'tr.history.allAccuracy'],['25','Bis 25 m','Up to 25 m', 'tr.history.upTo25'],['500','Bis 500 m','Up to 500 m', 'tr.history.upTo500']]) accuracy.add(new Option(label(a,b,key),v));
  species.setAttribute('aria-label',translateUi('ui.forum-beta.species')); accuracy.setAttribute('aria-label',translateUi('ui.historical-finds.locationAccuracy'));
  const legend=document.createElement('div'); legend.className='history-legend'; for(const [v,a,b,key] of groups.slice(1)){const item=document.createElement('span');const dot=document.createElement('i');dot.className='history-pin-preview';dot.innerHTML=morelPin(L,colors[v],{dashed:true,kind:v==='other'?'other':'morel',speciesCode:({yellow:'yellow',black:'black',half:'halfFree',bohemica:'thimbleCap',conica:'thimbleConica',verpa:'verpa',cup:'cup'}[v])}).options.html;item.append(dot,document.createTextNode(label(a,b,key)));legend.append(item);} const info=document.createElement('details');info.className='history-accuracy-info';
  const summary=document.createElement('summary');summary.textContent=translateUi('ui.historical-finds.whatDoTheUncertaintyCirclesMean');info.append(summary);
  const illustration=document.createElement('div');illustration.className='history-accuracy-illustration';
  illustration.innerHTML='<svg viewBox="0 0 300 135" role="img" aria-label="'+translateUi('ui.historical-finds.schematicComparisonOfTwoUncertaintyRadii')+'"><rect width="300" height="135" rx="8" fill="#354a30"/><path d="M0 0H90L125 65 40 95 0 65Z M190 0H300V75L230 100Z M0 110L100 80 160 135H0Z" fill="#596b40"/><path d="M0 80Q100 30 180 75T300 45" stroke="#b3ac8d" stroke-width="2" fill="none"/><circle cx="75" cy="58" r="13" fill="#ef2020" fill-opacity=".15" stroke="#ef2020"/><circle cx="220" cy="58" r="49" fill="#ef2020" fill-opacity=".15" stroke="#ef2020"/>'+[75,220].map(x=>'<g transform="translate('+(x-12)+',29) scale(.8)">'+morelPin(L,'#ef2020',{dashed:true}).options.html+'</g>').join('')+'<rect x="24" y="111" width="102" height="19" rx="5" fill="#142a20"/><rect x="169" y="111" width="102" height="19" rx="5" fill="#142a20"/><text x="75" y="124" text-anchor="middle" fill="white" font-size="11">'+ (language()==='tr'?translateUi('tr.history.radius'):'Radius')+': 25 m</text><text x="220" y="124" text-anchor="middle" fill="white" font-size="11">'+ (language()==='tr'?translateUi('tr.history.radius'):'Radius')+': 500 m</text></svg>';
  info.append(illustration);
  for(const value of [translateUi('ui.historical-finds.schematicIllustrationNotToScale'),translateUi('ui.historical-finds.theCirclesShowTheReportedSpatialUncertaintyOfHistorical'),translateUi('ui.historical-finds.circlesAppearWhenARecordIsSelectedIfLocationUncertainty')]){const p=document.createElement('p');p.textContent=value;info.append(p);}
  const sources=document.createElement('details');sources.className='history-accuracy-info';const sourceSummary=document.createElement('summary');sourceSummary.textContent='GBIF · '+translateUi('ui.historical-finds.originalRecord');const sourceContent=document.createElement('div');sources.append(sourceSummary,sourceContent);sourceSummary.textContent=label('Datenquellen und Lizenzen','Data sources and licences', 'tr.history.credits');const regionalLegend=document.createElement('div');regionalLegend.style.cssText='display:grid;gap:6px;margin:12px 0;font-size:.8rem';const regionTitle=document.createElement('strong');regionTitle.textContent=label('Fundgebiete','Occurrence regions', 'tr.history.regions');regionalLegend.append(regionTitle);for(const [color,name] of [['#c65b51',label('Speisemorcheln und weitere Arten','Yellow morels and other identified species', 'tr.history.yellowOther')],['#528bd5',label('Spitzmorcheln','Black morels', 'tr.history.black')],['#a17bc9',label('Unbestimmt / gemischt','Unidentified / mixed', 'tr.history.mixed')]]){const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px';const dot=document.createElement('span');dot.style.cssText='width:12px;height:12px;border-radius:50%;flex:none;background:'+color;row.append(dot,document.createTextNode(name));regionalLegend.append(row);}const regionNote=document.createElement('p');regionNote.textContent=label('Keine Navigation bei über 2 km oder unbekannter Genauigkeit. Regionale Rasterdaten sind keine exakten Fundorte.','No navigation above 2 km or unknown accuracy. Regional grid data are not exact locations.', 'tr.history.noNavigation');info.append(regionNote);const regionalCredit=document.createElement('a');regionalCredit.href='https://doi.org/10.16904/envidat.136';regionalCredit.target='_blank';regionalCredit.rel='noopener noreferrer';regionalCredit.textContent='SwissFungi · CC BY 4.0';const creditNote=document.createElement('p');creditNote.append(regionalCredit,document.createTextNode(label(' – aggregiert im 0,1°-Raster; Fundgenauigkeit unbekannt, nicht in Fundzahlen enthalten.',' – aggregated to 0.1° grid; location accuracy unknown, excluded from record counts.', 'tr.history.aggregated')));sources.append(creditNote);panel.append(heading,species,accuracy,legend,regionalLegend,info,status); if(!regionsOnly)document.getElementById('habitat-panel').after(panel);
  const importCredit=document.createElement('a');
  importCredit.href=gbifRoot+'credits.html';
  importCredit.target='_blank';importCredit.rel='noopener noreferrer';
  importCredit.textContent=label('GBIF/iNaturalist · Fundnachweise und Lizenzen','GBIF/iNaturalist · record credits and licences', 'tr.history.gbif');
  info.append(importCredit);
  const group=r=>{const n=(r.species||r.acceptedScientificName||'').toLowerCase(); if(n.includes('semilibera'))return 'half';if(/\bverpa\b|\bptychoverpa\b|bohemica/.test(n))return 'verpa';if(n.includes('disciotis venosa'))return 'cup';if(/morchella (esculenta|vulgaris|rotunda|crassipes)/.test(n))return 'yellow';if(/morchella (elata|conica|importuna|deliciosa|eximia|sextelata|angusticeps|purpurascens)/.test(n))return 'black';return 'other';};
  const get=async path=>{const response=await fetch(root+path);if(!response.ok)throw Error('GBIF catalog '+response.status);return response.json();};
  function popup(r,g,u,limited){
    const box=document.createElement('div');
    const line=(s,tag='div')=>{const e=document.createElement(tag);e.textContent=s;box.append(e);};
    line(r.acceptedScientificName||r.scientificName||r.species||'Morchella','strong');
    line(translateUi('ui.historical-finds.historicalGbifRecord'));
    line(translateUi('ui.historical-finds.date')+(r.eventDate||r.year||'–'));
    line(translateUi('ui.historical-finds.locationUncertainty')+(u===null?translateUi('ui.historical-finds.unknown'):u+' m'));
    if(limited)line(translateUi('ui.historical-finds.limitedCoordinateQualityNotAnExactFindLocation'));
    const ds=manifest?.datasets?.[r.datasetKey];line(r.citation||ds?.citation?.text||ds?.title||r.datasetKey||'GBIF');
    if(r.attribution?.recordedBy)line(translateUi('ui.historical-finds.recordedBy')+r.attribution.recordedBy);
    if(r.attribution?.rightsHolder && r.attribution.rightsHolder!==r.attribution.recordedBy)line(r.attribution.rightsHolder);
    line(r.license);
    for(const [url,name] of [[r.licenseUrl,translateUi('ui.historical-finds.license')],[r.gbifUrl,translateUi('ui.historical-finds.originalRecord')]]){if(typeof url==='string'&&url.startsWith('https://')){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=name;box.append(a,document.createElement('br'));}}
    if(u!==null&&u<=2000&&!r.generalized){const navigate=document.createElement('a');navigate.className='find-navigation';navigate.textContent=translateUi('ui.app.navigateHere');navigate.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination:Number(r.decimalLatitude)+','+Number(r.decimalLongitude),travelmode:'walking'});navigate.target='_blank';navigate.rel='noopener noreferrer';box.append(navigate);}
    line(translateUi('ui.historical-finds.navigationToTheReportedCoordinateNotNecessarilyTheActua'));
    line(translateUi('ui.app.findRecordsDoNotGuaranteeFutureFindsObserveLocalAccessA'));
    return box;
  }
  let lastRegions=null;
  function drawRegions(regionalCells,zoom,bounds,target){
      // Bound the number of gradient DOM elements at broad map scales.
      const screenRegions=new Map();
      const pixelStep=zoom<9?24:zoom<12?12:4;
      for(const cell of regionalCells.values()){
        if(!bounds.contains([cell.lat,cell.lon]))continue;
        const p=map.project([cell.lat,cell.lon],zoom);
        const key=Math.floor(p.x/pixelStep)+'/'+Math.floor(p.y/pixelStep)+'/'+cell.group;
        const old=screenRegions.get(key);
        if(!old||cell.radius>old.radius)screenRegions.set(key,cell);
      }
      for(const cell of screenRegions.values()){
        const center=L.latLng(cell.lat,cell.lon), delta=cell.radius/111320;
        const width=Math.max(2,Math.abs(map.project([cell.lat,cell.lon+delta/Math.max(.2,Math.cos(cell.lat*Math.PI/180))],zoom).x-map.project(center,zoom).x)*2);
        const height=Math.max(2,Math.abs(map.project([cell.lat+delta,cell.lon],zoom).y-map.project(center,zoom).y)*2);
        L.marker(center,{interactive:false,keyboard:false,zIndexOffset:-1000,icon:L.divIcon({className:'historical-soft-region',iconSize:[Math.min(width,512),Math.min(height,512)],html:'<div style="width:100%;height:100%;pointer-events:none;opacity:.60;background:radial-gradient(ellipse at center,'+({yellow:"#ff2020",black:"#1465ff",other:"#a044e8"}[cell.group]||cell.color)+' 0%,transparent 72%)"></div>'})}).addTo(target);
      }

  }
  function previewRegions(){
    if(!lastRegions||lastRegions.species!==species.value||lastRegions.accuracy!==accuracy.value)return;
    const target=L.layerGroup();
    drawRegions(lastRegions.cells,map.getZoom(),map.getBounds().pad(.1),target);
    regionLayer.clearLayers();
    target.eachLayer(marker=>regionLayer.addLayer(marker));
  }
  async function refresh(complete=false){
    let finishOverview;
    const token=++revision, zoom=map.getZoom();if(!enabled){restore();layer.clearLayers();selectionLayer.clearLayers();selectedId=null;}

    status.textContent=translateUi('ui.historical-finds.loadingRecords');
    const b=map.getBounds().pad(.1);
    // Attach rejection handlers immediately while the legacy tiles load.
    const settled=promise=>promise.then(value=>({value}),error=>({error}));
    const importedRecords=settled(loadHistoricalImports());
    const gbifRecords=settled(loadGbifMapRecords(b));
    const swissRecords=species.value==='all'&&accuracy.value==='all' ? settled(
      regionalRecords ? Promise.resolve(regionalRecords) :
      (regionalPromise ||= fetch('./historical-data/swissfungi_regions.json').then(r=>{
        if(!r.ok)throw Error(r.status);
        return r.json();
      }).then(records=>regionalRecords=records).catch(error=>{regionalPromise=null;throw error;}))
    ) : null;
    try{
      if(!manifest){manifest=await (manifestPromise ||= get('manifest.json').catch(error=>{manifestPromise=null;throw error;}));}
      if(token!==revision)return;
      const entries=Object.entries(manifest.tiles).filter(([key])=>{const [x,y]=key.split('_').map(Number);return x*.25<=b.getEast()&&(x+1)*.25>=b.getWest()&&y*.25<=b.getNorth()&&(y+1)*.25>=b.getSouth();});
      const batches=[];let failed=0;
      const missing=entries.filter(([key])=>!cache.has(key));
      // At overview scales, render available records first, then complete the view.
      const overview=zoom<9 && missing.length>0 && !complete;
      const wanted=overview?entries.filter(([key])=>cache.has(key)):entries;
      if(overview){
        const pending=(async()=>{
          for(let i=0;i<missing.length;i+=32){
            if(token!==revision)return;
            await Promise.allSettled(missing.slice(i,i+32).map(([key,t])=>{
              if(!cache.has(key))cache.set(key,get(t.file).catch(e=>{cache.delete(key);throw e;}));
              return cache.get(key);
            }));
          }
        })();
        finishOverview=()=>pending.then(()=>{if(token===revision&&map.getZoom()===zoom)refresh(true);});
      }
      for(let i=0;i<wanted.length;i+=32){
        if(token!==revision)return;
        const batch=await Promise.allSettled(wanted.slice(i,i+32).map(([key,t])=>{
          if(!cache.has(key))cache.set(key,get(t.file).catch(e=>{cache.delete(key);throw e;}));
          return cache.get(key);
        }));
        for(const result of batch){if(result.status==='fulfilled')batches.push(result.value);else failed++;}
      }
      if(token!==revision||map.getZoom()!==zoom)return;
      let count=0;const seen=new Set(), records=[];
      for(const r of batches.flat()){
        if(seen.has(String(r.gbifId))||!isUsableLegacyRecord(r,manifest))continue;
        const lat=Number(r.decimalLatitude),lon=Number(r.decimalLongitude);
        if(!b.contains([lat,lon]))continue;
        const g=group(r), raw=r.coordinateUncertaintyInMeters, u=raw==null||raw===''||!Number.isFinite(Number(raw))||Number(raw)<=0?null:Number(raw);
        const limited=u===null||(r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x));
        if(species.value!=='all'&&species.value!==g)continue;
        if(accuracy.value!=='all'&&(limited||u>Number(accuracy.value)))continue;
        seen.add(String(r.gbifId));count++;
        records.push({r,g,u,limited,p:[lat,lon]});
      }
      const next=L.layerGroup(), nextRegions=L.layerGroup();
      // Imported GBIF/SwissFungi records use the same markers, filters and accuracy circles.
      // A GBIF record URL is retained as a verifiable source for attribution.
      try {const {value:imported,error}=await importedRecords;if(token!==revision)return;if(error)throw error;for(const x of imported){
        const {lat,lon,uncertainty:u}=x;
        if(!b.contains([lat,lon]))continue;
        const r={citation:x.citation||[x.dataset,x.rights_holder].filter(Boolean).join(' · '),gbifId:x.id,species:x.scientific_name,acceptedScientificName:x.scientific_name,decimalLatitude:lat,decimalLongitude:lon,eventDate:x.event_date,license:x.license,gbifUrl:x.source==='iNaturalist'?'https://www.inaturalist.org/observations/'+encodeURIComponent(x.source_id):(x.gbif_id?'https://www.gbif.org/occurrence/'+encodeURIComponent(x.gbif_id):null),datasetKey:x.dataset,attribution:{recordedBy:x.rights_holder||''},coordinateUncertaintyInMeters:u,generalized:!!x.generalization};
        const g=group(r),limited=u===null||u>500||!!x.generalization;
        if(species.value!=='all'&&species.value!==g)continue;
        if(accuracy.value!=='all'&&(limited||u>Number(accuracy.value)))continue;
        if(seen.has(String(r.gbifId)))continue;seen.add(String(r.gbifId));count++;
        records.push({r,g,u,limited,p:[lat,lon]});
      }}catch(error){failed++;console.warn('Imported historical records unavailable',error);}

      const regionalCells=new Map();
      const addRegion=(lat,lon,radius,g)=>{
        const key=[lat,lon].join('|');
        const regionGroup=g==='black'?'black':g==='other'?'other':'yellow';
        const previous=regionalCells.get(key);
        const combined=previous&&previous.group!==regionGroup?'other':regionGroup;
        regionalCells.set(key,{lat,lon,radius:Math.max(radius,previous?.radius??0),group:combined,color:colors[combined]});
      };
      try {
        const {value:gbif,error}=await gbifRecords;
        if(token!==revision)return;
        if(error)throw error;
        for(const r of gbif){
          const displayGroup=['bohemica','conica','verpa'].includes(r.group)?'verpa':r.group;if(seen.has(String(r.gbifId))||!colors[displayGroup]||(species.value!=='all'&&species.value!==displayGroup))continue;
          const point=r.region?r.region.slice(0,2):[Number(r.decimalLatitude),Number(r.decimalLongitude)];
          point[1]+=360*Math.round((b.getCenter().lng-point[1])/360);
          if(!b.contains(point))continue;
          const u=r.coordinateUncertaintyInMeters;
          if(accuracy.value!=='all'&&(r.region||u>Number(accuracy.value)))continue;
          seen.add(String(r.gbifId));
          count++;
          if(r.region)addRegion(...point,r.region[2],displayGroup);
          else records.push({r,g:displayGroup,u,limited:false,p:point});
        }
      }catch(error){failed++;console.warn('GBIF iNaturalist import unavailable',error);}
      function draw(record){
        const {r,g,u,limited,p}=record,color=colors[g];
        if(u===null||u>2000||(r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x))||r.generalized){
          const radius=Math.max(2000,u||5000);
          const step=Math.max(.1,radius/55000), lat=Math.round(p[0]/step)*step, lon=Math.round(p[1]/step)*step;
          addRegion(lat,lon,Math.max(radius,step*78000),g);
          return;
        }
        if(!enabled)return;
        const marker=L.marker(p,{icon:morelPin(L,color,{dashed:true,kind:g==='other'?'other':'morel',speciesCode:({yellow:'yellow',black:'black',half:'halfFree',bohemica:'thimbleCap',conica:'thimbleConica',verpa:'verpa',cup:'cup'}[g]||(/morchella/i.test(r.species||r.acceptedScientificName||'')?'unknown':undefined))}),opacity:limited ? .65 : 1,bubblingMouseEvents:false,riseOnHover:true}).addTo(next);
        let circle;
        const code={yellow:'yellow',black:'black',half:'halfFree',bohemica:'thimbleCap',conica:'thimbleConica',verpa:'verpa',cup:'cup'}[g]||(/morchella/i.test(r.species||r.acceptedScientificName||'')?'unknown':null);
        const removeCircle=()=>{if(selectedId===r.gbifId){selectionLayer.clearLayers();selectedId=null;}circle=null;};
        if(code)marker.on('click',()=>{sourceContent.replaceChildren(popup(r,g,u,limited));showMushroom(map,code,code==='unknown'?'Morchella sp.':r.acceptedScientificName||r.scientificName||r.species,popup(r,g,u,limited),removeCircle);selectionLayer.clearLayers();selectedId=r.gbifId;if(u!==null&&u>0&&u<=2000)circle=L.circle(p,{radius:u,color,weight:1,fillOpacity:.09,interactive:false}).addTo(selectionLayer);});
        else {marker.bindPopup(()=>popup(r,g,u,limited));marker.on('popupopen',()=>{if(u!==null&&u>0&&u<=2000){selectionLayer.clearLayers();selectedId=r.gbifId;circle=L.circle(p,{radius:u,color,weight:1,fillOpacity:.09,interactive:false}).addTo(selectionLayer);}});marker.on('popupclose',removeCircle);}
      }
      if(token!==revision||map.getZoom()!==zoom)return;
      restore(); if(enabled)for(const group of extraLayers())group.eachLayer(marker=>{if(marker instanceof L.Marker&&map.hasLayer(marker)&&b.contains(marker.getLatLng())){const p=marker.getLatLng();records.push({external:marker,p:[p.lat,p.lng]});}}); const clusterZoom=zoom+1, cells=new Map(), spacing=120*Math.pow(56/120,Math.max(0,Math.min(1,(clusterZoom-9)/5)));
      for(const record of records){if(!record.external&&record.u!==null&&record.u>=0&&record.u<=2000&&!record.r.generalized&&!(record.r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x))){
        const step=.05,lat=Math.round(record.p[0]/step)*step,lon=Math.round(record.p[1]/step)*step;
        addRegion(lat,lon,4000,record.g);
      }if(!enabled){if(!record.external&&(record.u===null||record.u>2000||record.r.generalized||(record.r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x))))draw(record);continue;}if(zoom>=15&&!record.external&&selectedId!==null&&record.r.gbifId===selectedId){draw(record);continue;}if(!record.external&&(record.u===null||record.u>2000||record.r.generalized||(record.r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x)))){draw(record);continue;}const p=map.project(record.p,clusterZoom);const key=Math.floor(p.x/spacing)+'/'+Math.floor(p.y/spacing);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(record);}
      // Merge only visually colliding groups, keeping the underlying geographic records.
      const displayGroups=zoom<15?mergeMapGroups(cells.values(),item=>item.p,p=>map.project(p,zoom)):[...cells.values()];
      for(const items of displayGroups){
        if(zoom>=15){items.forEach(item=>{if(!item.external)draw(item);});continue;}
        for(const item of items){if(item.external){const m=item.external;hiddenMarkers.set(m,m.options.opacity??1);m.setOpacity(0);if(m._icon)m._icon.style.pointerEvents='none';}} const center=[items.reduce((a,x)=>a+x.p[0],0)/items.length,items.reduce((a,x)=>a+x.p[1],0)/items.length];
        const icon=L.divIcon({className:'history-cluster',html:'<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true"><path d="M13 21L12 29H20L19 21M16 2C9 4 5 15 8 19Q16 25 24 19C27 15 23 4 16 2Z" fill="#172a20"/><path d="M12 8L20 13 11 18M20 7L12 13 21 18M9 15H23" stroke="#eee7d4" stroke-width="1.6" fill="none"/></svg><span>'+items.length+'</span>',iconSize:[42,30],iconAnchor:[21,15]});
        L.marker(center,{icon,bubblingMouseEvents:false,title:translateUi('ui.historical-finds.records')}).addTo(next).on('click',()=>{if(map.getZoom()<15)map.setView(center,Math.min(15,map.getZoom()+2));});
      }
      drawRegions(regionalCells,zoom,b,nextRegions);
      // SwissFungi aggregates are regional evidence, not individual finds.
      // Do not add their counts to historical totals: overlap with GBIF is unresolved.
      if(swissRecords){
        try{
          const {value:regions,error}=await swissRecords;
          if(token!==revision)return;
          if(error)throw error;
          for(const cell of regions){
            const lat=Number(cell.latitude),lon=Number(cell.longitude);
            if(!Number.isFinite(lat)||!Number.isFinite(lon)||!b.intersects(L.latLngBounds([lat-.05,lon-.05],[lat+.05,lon+.05]))||cell.count<3)continue;
            // Soft radial shading, with no hard boundary or implied exact location.
            const area=L.marker([lat,lon],{interactive:false,keyboard:false,zIndexOffset:-1000,icon:L.divIcon({className:'swissfungi-soft-region',html:'<div style="width:100%;height:100%;pointer-events:none;background:radial-gradient(ellipse at center,rgba(160,68,232,.60) 0%,rgba(160,68,232,.36) 35%,rgba(160,68,232,.130) 65%,rgba(160,68,232,0) 100%);"></div>',iconSize:[Math.max(1,map.project([lat,lon+.05],zoom).x-map.project([lat,lon-.05],zoom).x),Math.max(1,map.project([lat-.05,lon],zoom).y-map.project([lat+.05,lon],zoom).y)]})}).addTo(nextRegions);
            
            // Attribution remains visible in the layer legend; shading does not intercept map taps.
          }
        }catch(e){console.warn('SwissFungi regions unavailable',e);}
      }
      if(token!==revision||map.getZoom()!==zoom)return;
      lastRegions={cells:regionalCells,species:species.value,accuracy:accuracy.value};
      layer.clearLayers();if(enabled)next.eachLayer(marker=>layer.addLayer(marker));regionLayer.clearLayers();nextRegions.eachLayer(marker=>regionLayer.addLayer(marker));
      if(finishOverview)finishOverview();
      status.textContent=count+' '+translateUi('ui.historical-finds.historicalRecordsInMapView')+(failed?translateUi('ui.historical-finds.omeDataUnavailable'):'')+(finishOverview?' · '+translateUi('ui.historical-finds.loadingRecords'):'');
    }catch(e){if(token===revision){restore();status.textContent=translateUi('ui.historical-finds.couldNotLoadRecords');}}
  }
  map.morelHistoricalSearch=async(center,radiusKm)=>{
    const imported=await loadHistoricalImports();const origin=L.latLng(center),out=new Map();
    for(const x of imported){const lat=Number(x.latitude),lon=Number(x.longitude),u=x.uncertainty;if(x.country!=='DE'||!Number.isFinite(lat)||!Number.isFinite(lon)||u===null||!Number.isFinite(u)||u<0||u>2000||x.generalization)continue;const km=origin.distanceTo([lat,lon])/1000;if(km+u/1000>radiusKm)continue;const g=group({species:x.scientific_name});const key=[lat.toFixed(5),lon.toFixed(5),g].join('|');if(!out.has(key))out.set(key,{point:[lat,lon],km,u,g,name:x.scientific_name});}
    try {
      for(const row of await loadGbifMapRecords(origin.toBounds(radiusKm*2000))){
        if(row.region||!colors[row.group])continue;
        const lat=Number(row.decimalLatitude),lon=Number(row.decimalLongitude),u=row.coordinateUncertaintyInMeters;
        const km=origin.distanceTo([lat,lon])/1000;
        const key=[lat.toFixed(5),lon.toFixed(5),row.group].join('|');
        if(km+u/1000<=radiusKm&&!out.has(key))out.set(key,{point:[lat,lon],km,u,g:row.group,name:row.species});
      }
    }catch(error){console.warn('GBIF import radius search unavailable',error);}
    return [...out.values()].sort((a,b)=>a.km-b.km);
  };
  if(!regionsOnly)button.onclick=()=>{enabled=!enabled;button.setAttribute('aria-pressed',String(enabled));panel.hidden=!enabled;onToggle(enabled);for(const id of ['radar-private-legend','radar-find-legend','radar-find-status']){const el=document.getElementById(id);if(el)el.hidden=!enabled;}refresh();};
  species.onchange=accuracy.onchange=()=>refresh();map.on('zoomstart',()=>{++revision;clearTimeout(regroupTimer);regionLayer.clearLayers();layer.clearLayers();selectionLayer.clearLayers();restore();});map.on('moveend',()=>{clearTimeout(regroupTimer);previewRegions();regroupTimer=setTimeout(refresh,50);});map.on('morelregionsmode',()=>{button.disabled=false;});refresh();
}
