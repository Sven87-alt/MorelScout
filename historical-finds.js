import {morelPin} from './morel-pin.js';
// Independent GBIF observation layer. Only public interpreted coordinates are used.
export function installHistoricalFinds(L,map,button,language,onToggle=()=>{}) {
  const root='./morel-occurrences-deutschland/';
  const layer=L.layerGroup().addTo(map), cache=new Map();
  let manifest, enabled=false, revision=0;
  const de=()=>language()==='de';
  const label=(a,b)=>de()?a:b;
  const status=document.createElement('span');
  status.setAttribute('role','status'); status.style.cssText='display:block;font-size:.8rem;margin:.35rem 0';
  const panel=document.createElement('div'); panel.hidden=true; panel.className='radar-layer-panel'; const heading=document.createElement('h3');heading.className='radar-layer-title';const glyph=document.createElement('i');glyph.innerHTML=button.querySelector('svg').outerHTML;heading.append(glyph,document.createTextNode(label('Historische Fundnachweise','Historical records'))); status.className='radar-layer-count';
  const species=document.createElement('select'), accuracy=document.createElement('select');
  const groups=[['all','Alle Arten','All species'],['yellow','Speisemorcheln','Yellow morels'],['black','Spitzmorcheln','Black morels'],['half','Käppchenmorchel','Half-free morel'],['bohemica','Böhmische Verpel','Wrinkled thimble-cap'],['conica','Fingerhutverpel','Thimble morel'],['cup','Morchelbecherling','Veined cup'],['other','Weitere Morcheln / unbestimmt','Other / unidentified morels']];
  const colors={yellow:'#ef2020',black:'#245ce5',half:'#20c83a',bohemica:'#f4b52e',conica:'#e05ac7',cup:'#875c38',other:'#858d89'};
  for(const [v,a,b] of groups) species.add(new Option(label(a,b),v));
  for(const [v,a,b] of [['all','Alle Genauigkeiten','All accuracies'],['25','Bis 25 m','Up to 25 m'],['500','Bis 500 m','Up to 500 m']]) accuracy.add(new Option(label(a,b),v));
  species.setAttribute('aria-label',label('Pilzart','Species')); accuracy.setAttribute('aria-label',label('Standortgenauigkeit','Location accuracy'));
  const legend=document.createElement('div'); legend.className='history-legend'; for(const [v,a,b] of groups.slice(1)){const item=document.createElement('span');const dot=document.createElement('i');dot.className='history-pin-preview';dot.innerHTML=morelPin(L,colors[v],{dashed:true,kind:v==='other'?'other':'morel'}).options.html;item.append(dot,document.createTextNode(label(a,b)));legend.append(item);} panel.append(heading,species,accuracy,legend,status); document.getElementById('habitat-panel').after(panel);
  const group=r=>{const n=(r.species||r.acceptedScientificName||'').toLowerCase(); if(n.includes('semilibera'))return 'half';if(n.includes('bohemica'))return 'bohemica';if(n.includes('verpa conica'))return 'conica';if(n.includes('disciotis venosa'))return 'cup';if(/morchella (esculenta|vulgaris|rotunda|crassipes)/.test(n))return 'yellow';if(/morchella (elata|conica|importuna|deliciosa|eximia|sextelata|angusticeps|purpurascens)/.test(n))return 'black';return 'other';};
  const get=async path=>{const response=await fetch(root+path);if(!response.ok)throw Error('GBIF catalog '+response.status);return response.json();};
  function popup(r,g,u,limited){
    const box=document.createElement('div');
    const line=(s,tag='div')=>{const e=document.createElement(tag);e.textContent=s;box.append(e);};
    line(r.acceptedScientificName||r.scientificName||r.species||'Morchella','strong');
    line(label('Historischer GBIF-Nachweis','Historical GBIF record'));
    line(label('Funddatum: ','Date: ')+(r.eventDate||r.year||'–'));
    line(label('Standortunsicherheit: ','Location uncertainty: ')+(u===null?label('unbekannt','unknown'):u+' m'));
    if(limited)line(label('Koordinatenqualität eingeschränkt; kein exakter Fundpunkt.','Limited coordinate quality; not an exact find location.'));
    const ds=manifest.datasets[r.datasetKey];line(ds?.citation?.text||ds?.title||r.datasetKey||'GBIF');
    if(r.attribution?.recordedBy)line(label('Gemeldet von: ','Recorded by: ')+r.attribution.recordedBy);
    line(r.license);
    for(const [url,name] of [[r.licenseUrl,label('Lizenz','License')],[r.gbifUrl,label('Originalnachweis','Original record')]]){if(typeof url==='string'&&url.startsWith('https://')){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=name;box.append(a,document.createElement('br'));}}
    return box;
  }
  async function refresh(){
    const token=++revision;layer.clearLayers();if(!enabled)return;
    if(map.getZoom()<8){status.textContent=label('Für Fundnachweise näher heranzoomen.','Zoom in to view records.');return;}
    status.textContent=label('Fundnachweise werden geladen …','Loading records …');
    try{
      manifest ||= await get('manifest.json');
      const b=map.getBounds().pad(.1), entries=Object.entries(manifest.tiles).filter(([key])=>{const [x,y]=key.split('_').map(Number);return x*.25<=b.getEast()&&(x+1)*.25>=b.getWest()&&y*.25<=b.getNorth()&&(y+1)*.25>=b.getSouth();});
      const batches=await Promise.all(entries.map(async ([key,t])=>{if(!cache.has(key))cache.set(key,await get(t.file));return cache.get(key);}));
      if(token!==revision||!enabled)return;
      let count=0;const seen=new Set(), records=[];
      for(const r of batches.flat()){
        if(seen.has(r.gbifId)||!['CC0_1_0','CC_BY_4_0'].includes(r.license)||r.countryCode!=='DE'||(r.gbifIssues||[]).includes('COUNTRY_COORDINATE_MISMATCH')||!['HUMAN_OBSERVATION','OBSERVATION','PRESERVED_SPECIMEN','MATERIAL_SAMPLE'].includes(r.basisOfRecord)||r.basisOfRecord==='MATERIAL_SAMPLE'||/spore sampling|environmental sample/i.test(manifest.datasets[r.datasetKey]?.title||''))continue;
        const lat=Number(r.decimalLatitude),lon=Number(r.decimalLongitude);if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat<47||lat>56||lon<5||lon>16||!b.contains([lat,lon]))continue;
        const g=group(r), raw=r.coordinateUncertaintyInMeters, u=raw==null||raw===''||!Number.isFinite(Number(raw))||Number(raw)<=0?null:Number(raw);
        const limited=u===null||(r.coordinateEvidence||[]).some(x=>/generalisiert|zurückgehalten/i.test(x));
        if(species.value!=='all'&&species.value!==g)continue;
        if(accuracy.value!=='all'&&(limited||u>Number(accuracy.value)))continue;
        seen.add(r.gbifId);count++;
        records.push({r,g,u,limited,p:[lat,lon]});
      }
      function draw(record){
        const {r,g,u,limited,p}=record,color=colors[g];
        const marker=L.marker(p,{icon:morelPin(L,color,{dashed:true,kind:g==='other'?'other':'morel'}),opacity:limited ? .65 : 1,bubblingMouseEvents:false,riseOnHover:true}).bindPopup(()=>popup(r,g,u,limited)).addTo(layer);
        let circle;
        marker.on('popupopen',()=>{if(u!==null)circle=L.circle(p,{radius:u,color,weight:1,fillOpacity:.09,interactive:false}).addTo(layer);});
        marker.on('popupclose',()=>{if(circle){layer.removeLayer(circle);circle=null;}});
      }
      const cells=new Map();
      for(const record of records){const p=map.project(record.p,map.getZoom());const key=Math.floor(p.x/56)+'/'+Math.floor(p.y/56);if(!cells.has(key))cells.set(key,[]);cells.get(key).push(record);}
      for(const items of cells.values()){
        if(items.length===1||map.getZoom()>=17){items.forEach(draw);continue;}
        const center=[items.reduce((a,x)=>a+x.p[0],0)/items.length,items.reduce((a,x)=>a+x.p[1],0)/items.length];
        const icon=L.divIcon({className:'history-cluster',html:'<svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true"><path d="M13 21L12 29H20L19 21M16 2C9 4 5 15 8 19Q16 25 24 19C27 15 23 4 16 2Z" fill="#172a20"/><path d="M12 8L20 13 11 18M20 7L12 13 21 18M9 15H23" stroke="#eee7d4" stroke-width="1.6" fill="none"/></svg><span>'+items.length+'</span>',iconSize:[56,34],iconAnchor:[28,17]});
        L.marker(center,{icon,bubblingMouseEvents:false,title:items.length+' '+label('Fundnachweise','records')}).addTo(layer).on('click',()=>map.setView(center,Math.min(17,map.getZoom()+2)));
      }
      status.textContent=count+' '+label('historische Nachweise im Kartenausschnitt','historical records in map view');
    }catch(e){if(token===revision)status.textContent=label('Funddaten konnten nicht geladen werden.','Could not load records.');}
  }
  button.onclick=()=>{enabled=!enabled;button.setAttribute('aria-pressed',String(enabled));panel.hidden=!enabled;onToggle(enabled);for(const id of ['radar-private-legend','radar-find-legend','radar-find-status']){const el=document.getElementById(id);if(el)el.hidden=!enabled;}refresh();};
  species.onchange=accuracy.onchange=refresh;map.on('moveend',()=>{if(enabled)refresh();});
}
