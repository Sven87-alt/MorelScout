import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const [appUrl,debugPort] = process.argv.slice(2);
const local = new URL(appUrl);
assert.ok(['127.0.0.1','localhost'].includes(local.hostname));
const [tab] = await (await fetch('http://127.0.0.1:'+Number(debugPort)+'/json/list')).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
const pending=new Map(), errors=[];
let id=0;
socket.onmessage=({data})=>{
  const msg=JSON.parse(data);
  if(msg.id) {
    const {resolve,reject}=pending.get(msg.id);
    pending.delete(msg.id);
    msg.error?reject(msg.error):resolve(msg.result);
  }
  if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);
};
function send(method,params={}) {
  const requestId=++id;
  return new Promise((resolve,reject)=>{pending.set(requestId,{resolve,reject});socket.send(JSON.stringify({id:requestId,method,params}));});
}
async function evaluate(expression) {
  const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description??exceptionDetails.text);
  return result.value;
}
async function until(expression) {
  for(let i=0;i<80;i++){
    try { if(await evaluate(expression)) return; } catch {}
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  console.log(await evaluate("({status:document.querySelector('.history-legend')?.parentNode.querySelector('[role=status]')?.textContent,pins:window.auditMap?.getContainer().querySelectorAll('.morel-map-pin').length,zoom:window.auditMap?.getZoom(),bounds:window.auditMap?.getBounds().toBBoxString(),center:window.auditMap?.getCenter(),on:document.getElementById('radar-history')?.getAttribute('aria-pressed')})"));
  throw Error('Timed out: '+expression);
}
try {
  for(const domain of ['Runtime','Page','Network']) await send(domain+'.enable');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await send('Network.setBlockedURLs',{urls:['https://*']});
  const base=local.href;
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    document.addEventListener('load',event=>{
      if(event.target.localName==='script' && /leaflet[.]js$/.test(event.target.src)){
        L.Map.addInitHook(function(){if(this.getContainer().id==='map') window.auditMap=this;});
      }
    },true);
  `});
  await send('Page.navigate',{url:base+'?browser-audit='+Date.now()+'#radar'});
  await until("!!window.auditMap && !!document.querySelector('.history-legend')");
  const manifest=await evaluate("fetch('./historical-data/gbif-0027699/manifest.json').then(r=>r.json())");
  const root=new URL('../historical-data/gbif-0027699/',import.meta.url);
  const rows=(await Promise.all(manifest.tiles.map(async key=>JSON.parse(await readFile(new URL('tiles/'+key+'.json',root),'utf8'))))).flat();
  const names=['yellow','black','half','bohemica','conica','cup','verpa','other'];
  const sample=Object.fromEntries(names.map(group=>[group,rows.find(r=>r.group===group&&!r.region)]));
  sample.region=rows.find(r=>r.region&&r.countryCode==='US');
  const colors={yellow:'#ef2020',black:'#245ce5',half:'#ef2020',bohemica:'#ef2020',conica:'#ef2020',cup:'#ef2020',verpa:'#ef2020',other:'#7965a5'};
  let measurements=[];
  await evaluate("if(document.getElementById('radar-history').getAttribute('aria-pressed')!=='true') document.getElementById('radar-history').click()");
  for(const [group,observation] of Object.entries(sample)) {
    if(group==='region') continue;
    const point=[+observation.decimalLatitude,+observation.decimalLongitude];
    const start=performance.now();

    await evaluate(`{const select=document.querySelector('.history-legend').parentNode.querySelector('select');select.value='${group}';select.dispatchEvent(new Event('change'));void window.auditMap.setView(${JSON.stringify(point)},16,{animate:false});}`);
    const status = "document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent";
    await until(`/^[1-9]\\d* /.test(${status}) && [...auditMap.getContainer().querySelectorAll('.morel-map-pin')].some(pin=>pin.innerHTML.includes('${colors[group]}'))`);
    measurements.push(Math.round(performance.now()-start));
    const marker=await evaluate(`[...auditMap.getContainer().querySelectorAll('.morel-map-pin')].findIndex(pin=>pin.innerHTML.includes('${colors[group]}'))`);
    await evaluate(`auditMap.getContainer().querySelectorAll('.morel-map-pin')[${marker}].click()`);
    if(group==='yellow') await until("!!document.querySelector('.compact-map-info') && !!auditMap.getContainer().querySelector('path.leaflet-interactive, path[stroke]')");
    console.log(group,colors[group],measurements.at(-1)+' ms');
  }
  await evaluate(`{const select=document.querySelector('.history-legend').parentNode.querySelector('select');select.value='${sample.region.group}';select.dispatchEvent(new Event('change'));void auditMap.setView(${JSON.stringify(sample.region.region.slice(0,2))},16,{animate:false});}`);
  await until("auditMap.getContainer().querySelector('.historical-soft-region') && /^[1-9]/.test(document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent)");
  const regional = await evaluate("auditMap.getContainer().querySelector('.historical-soft-region').classList.contains('leaflet-interactive')");
  assert.equal(regional,false);
  await evaluate(`{const panel=document.querySelector('.history-legend').parentNode;const [species,accuracy]=panel.querySelectorAll('select');species.value='all';accuracy.value='all';species.dispatchEvent(new Event('change'));void auditMap.setView([40.5,-74],14,{animate:false});}`);
  await until("[...auditMap.getContainer().querySelectorAll('.historical-soft-region')].some(marker=>marker.innerHTML.includes('#7965a5'))");
  const allCount = await evaluate("parseInt(document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent,10)");
  await evaluate("const accuracy=document.querySelector('.history-legend').parentNode.querySelectorAll('select')[1];accuracy.value='25';accuracy.dispatchEvent(new Event('change'))");
  await until(`parseInt(document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent,10) < ${allCount}`);
  await evaluate("{const accuracy=document.querySelector('.history-legend').parentNode.querySelectorAll('select')[1];accuracy.value='all';accuracy.dispatchEvent(new Event('change'));}");
  const known=[+sample.yellow.decimalLatitude,+sample.yellow.decimalLongitude];
  await evaluate(`{const select=document.querySelector('.history-legend').parentNode.querySelector('select');select.value='yellow';select.dispatchEvent(new Event('change'));void auditMap.setView(${JSON.stringify(known)},12,{animate:false});}`);
  await until("!!auditMap.getContainer().querySelector('.history-cluster')");
  await evaluate("auditMap.getContainer().querySelector('.history-cluster').click()");
  await until("auditMap.getZoom()===14 && !auditMap._animatingZoom");
  await until("!!auditMap.getContainer().querySelector('.history-cluster')");
  await evaluate("auditMap.getContainer().querySelector('.history-cluster').click()");
  await until("auditMap.getZoom()===15 && !!auditMap.getContainer().querySelector('.morel-map-pin')");
  await evaluate("location.hash='ueber-morelscout'");
  await until("document.getElementById('about-record-count').textContent!=='–'");
  const shown=await evaluate("document.getElementById('about-record-count').textContent");
  const expected=await evaluate("import('./historical-finds.js').then(m=>m.loadHistoricalImports()).then(rows=>rows.length)");
  const rounded=new Intl.NumberFormat(await evaluate("document.documentElement.lang")).format(Math.floor((expected+manifest.count)/100)*100)+'+';
  assert.equal(shown,rounded);
  assert.deepEqual(errors,[]);
  console.log('Zoom 12 → 14 → 15, regional interaction disabled, public historical counter '+shown);
} finally {socket.close();}
