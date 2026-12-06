import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const site = 'https://sven87-alt.github.io/MorelScout/';
const report = {};
const out = process.env.MORELSCOUT_PARITY_REPORT || 'online-parity.json';
const readRpcs = new Set(['community_feed', 'morelscout_forum_feed', 'community_habitat_precise_feed',
  'public_map_counts', 'landscape_region_at', 'experience_photos', 'experience_feed']);
const supabase = host => /\.supabase\.co$/.test(host);
const staticPaths = [
  'assets/mycology/black-morel.webp', 'assets/woodland-field.webp', 'photos/1746.jpg',
  'habitat-data/manifest.json', 'habitat-data-deutschland/manifest.json',
  'habitat-data-brandenburg/manifest.json', 'habitat-data-birken-deutschland/manifest.json',
  'historical-data/map-count.json', 'historical-data/gbif-0027699/manifest.json',
  'historical-data/swissfungi_regions.json', 'morel-occurrences-deutschland/manifest.json'
];

async function until(fn, label, timeout = 25000) {
  const end = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await delay(250);
  } while (Date.now() < end);
  throw Error('Timed out: ' + label);
}

async function targets(port) {
  try {
    const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    return list.find(item => item.type === 'page' && item.webSocketDebuggerUrl);
  } catch {
    return null;
  }
}

async function connect(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, reject) => {
    socket.onopen = ok;
    socket.onerror = reject;
  });
  let id = 0;
  let listening = true;
  const pending = new Map(), responses = new Map(), blocked = [];
  function send(method, params = {}) {
    return new Promise((ok, reject) => {
      const current = ++id;
      const timer = setTimeout(() => {
        pending.delete(current);
        reject(Error('DevTools timeout: ' + method));
      }, 20000);
      pending.set(current, {ok, reject, timer});
      socket.send(JSON.stringify({id: current, method, params}));
    });
  }
  socket.onmessage = ({data}) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const {ok, reject, timer} = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      if (msg.error) reject(Error(msg.error.message));
      else ok(msg.result);
    }
    if (msg.method === 'Network.responseReceived') {
      const {response} = msg.params;
      const url = new URL(response.url);
      if (supabase(url.hostname)) responses.set('API ' + url.pathname, response.status);
      if (['tile.openstreetmap.org', 'server.arcgisonline.com'].includes(url.hostname)) {
        const label = 'Tiles ' + url.hostname;
        if (response.status < 400 || !responses.has(label)) responses.set(label, response.status);
      }
    }
    if (msg.method === 'Fetch.requestPaused') {
      const {request, requestId} = msg.params;
      const url = new URL(request.url);
      const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
      const safe = !url.pathname.startsWith('/auth/') &&
        (['GET', 'HEAD', 'OPTIONS'].includes(request.method) ||
          request.method === 'POST' && readRpcs.has(rpc));
      if (!safe) blocked.push(request.method + ' ' + url.pathname);
      if (listening) send(safe ? 'Fetch.continueRequest' : 'Fetch.failRequest',
        safe ? {requestId} : {requestId, errorReason: 'BlockedByClient'}).catch(error => blocked.push(error.message));
    }
  };
  await send('Network.enable');
  await send('Fetch.enable', {patterns: [{urlPattern: 'https://*.supabase.co/*'}]});
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  return {send, evaluate, blocked, responses, close() {listening = false; socket.close();}};
}

async function examine(client, variant, viewport) {
  const {evaluate, send} = client;
  const finding = report[variant] = {checks: {}, failures: []};
  const check = async (label, fn) => {
    try { finding.checks[label] = await fn(); }
    catch (error) { finding.failures.push(label + ': ' + error.message); }
  };
  const wait = (script, label, timeout) => until(() => evaluate(script), label, timeout);
  if (viewport) await send('Emulation.setDeviceMetricsOverride', {
    width: viewport.width, height: viewport.height, deviceScaleFactor: viewport.dpr, mobile: true
  });
  await send('Page.navigate', {url: site});
  await wait("location.origin === 'https://sven87-alt.github.io' && document.querySelector('main')?.hasAttribute('data-routed')",
    variant + ' app start', 60000);
  finding.viewport = await evaluate('({width:innerWidth,height:innerHeight,dpr:devicePixelRatio})');
  finding.shell = await evaluate("document.querySelector('meta[name=morelscout-shell]')?.content");
  await check('anonymous profile', async () => {
    assert.equal(await evaluate("localStorage.getItem('morelscout-member-refresh')"), null);
    return true;
  });
  await check('live assets', async () => {
    const assets = await evaluate(`Promise.all(${JSON.stringify(staticPaths)}.map(async path=>{
      try {
        const res=await fetch(new URL(path,location.href), {cache:'no-cache'});
        if(!res.ok)return {path,status:res.status};
        const blob=await res.blob();
        let image=null, counts=null, versions=null, mapCount=null;
        if(/\\.(webp|jpg)$/.test(path)){
          const bmp=await createImageBitmap(blob);image=[bmp.width,bmp.height];bmp.close();
        }else{
          const data=JSON.parse(await blob.text());
          counts=data.counts??null;versions=data.version??null;
          if(path.endsWith('/map-count.json'))mapCount=data;
        }
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        return {path,status:res.status,digest,bytes:blob.size,image,counts,versions,mapCount};
      }catch(error){return {path,error:error.message};}
    }))`);
    finding.assets = assets;
    assert.equal(assets.filter(asset => asset.bytes > 0).length, staticPaths.length, JSON.stringify(assets.filter(asset => !asset.bytes)));
    return assets.length;
  });
  await evaluate(`(()=>{
    const attach = leaf => leaf?.Map?.addInitHook(function(){
      if(this.getContainer().id==='map') window.__onlineRadar = this;
    });
    if(window.L?.Map) attach(window.L);
    else Object.defineProperty(window,'L',{configurable:true,set(value){
      Object.defineProperty(window,'L',{value,writable:true,configurable:true});
      attach(value);
    }});
    location.hash='radar';
  })()`);
  await wait("!!window.__onlineRadar && !!document.querySelector('#map.leaflet-container')", variant+' Leaflet', 40000);
  await check('base layers', async () => {
    const values=[];
    for (let i=0;i<3;i++) {
      values.push(await evaluate(`Array.from(Object.values(__onlineRadar._layers))
        .filter(l=>l instanceof L.TileLayer).map(l=>({url:l._url,regional:l.options.className==='morel-region-basemap'}))`));
      await evaluate("document.getElementById('radar-basemap').click()");
    }
    assert.equal(values.every(layers=>layers.length===1),true,JSON.stringify(values));
    assert.equal(new Set(values.flat().map(layer=>layer.url+'|'+layer.regional)).size,3);
    return values.flat().map(layer=>layer.url+'|'+layer.regional).sort();
  });
  await check('history and regions', async () => {
    await evaluate("document.getElementById('radar-history').click()");
    await wait("document.getElementById('radar-history').getAttribute('aria-pressed')==='true'", 'history enabled');
    const seen = await wait(`document.querySelectorAll('#map .history-cluster,#map .historical-soft-region,#map .swissfungi-soft-region').length`, 'historical cluster or regional markers', 60000);
    const sample = await evaluate(`__onlineRadar.morelHistoricalSearch([49.12,8.85],50)
      .then(records=>({count:records.length,point:records[0]?.point}))`);
    assert.ok(sample.count>0,'No public historical point in the sample region');
    await evaluate(`void __onlineRadar.setView(${JSON.stringify(sample.point)},15,{animate:false})`);
    const exact = await wait("document.querySelectorAll('#map .morel-map-pin').length", 'individual historical pins at zoom 15', 60000);
    await evaluate("document.getElementById('radar-history').click()");
    await wait("document.getElementById('radar-history').getAttribute('aria-pressed')==='false'", 'history disabled');
    await evaluate("void __onlineRadar.setView([49.12,8.85],11,{animate:false})");
    return {overview:seen,exact,searchRecords:sample.count};
  });
  await check('habitat zoom transition', async () => {
    await evaluate(`(()=>{
      const radius=document.getElementById('radius');radius.value='50';radius.dispatchEvent(new Event('input',{bubbles:true}));
      document.getElementById('radar-fullscreen').click();
    })()`);
    await wait("document.getElementById('radar-map-modal').open && __onlineRadar.getZoom()>=15", 'full-screen radar positioned');
    await evaluate("document.getElementById('scan').click();void __onlineRadar.setView([49.12,8.85],11,{animate:false})");
    const overview = await wait("document.querySelectorAll('#map .habitat-cluster').length", 'live habitat clusters', 65000);
    const clearedDuringZoom = await evaluate(`(()=>{
      __onlineRadar.setZoom(14,{animate:false});
      return !document.querySelector('#map .habitat-cluster,#map .habitat-symbol');
    })()`);
    const detailed = await wait("document.querySelectorAll('#map .habitat-cluster').length", 'clusters at zoom 14', 45000);
    const clicked = await evaluate(`(()=>{
      const cluster=[...document.querySelectorAll('#map .habitat-cluster')].find(el=>{
        const r=el.getBoundingClientRect(), map=document.getElementById('map').getBoundingClientRect();
        return r.x>=map.x && r.right<=map.right && r.y>=map.y && r.bottom<=map.bottom && el.classList.contains('leaflet-interactive');
      });
      if(!cluster)return false;
      cluster.click();return true;
    })()`);
    assert.equal(clicked,true,'No visible clickable cluster');
    await wait('__onlineRadar.getZoom()>=15', 'cluster click zooms in');
    const markers = await wait("document.querySelectorAll('#map .habitat-symbol').length", 'individual habitat markers at zoom 15', 45000);
    const paths = await evaluate("document.querySelectorAll('#map svg path.leaflet-interactive').length");
    await evaluate("void __onlineRadar.setZoom(11,{animate:false})");
    const zoomOut = await wait("document.querySelectorAll('#map .habitat-cluster').length", 'clusters restored after zooming out', 45000);
    return {overview,detailed,markers,paths,zoomOut,clearedDuringZoom};
  });
  await check('anonymous community and account views', async () => {
    await evaluate("document.getElementById('radar-map-modal')?.close();location.hash='community'");
    await wait("!document.getElementById('community').hidden", 'community view');
    await until(()=>[...client.responses].some(([name,status])=>
      name.includes('/rest/v1/rpc/') && /forum_feed|community_feed/.test(name) && status>=200 && status<300), 'public Supabase feed', 30000);
    await evaluate("location.hash='profil'");
    await wait("!document.getElementById('profil').hidden && !!document.querySelector('#member-account input[type=email]')", 'anonymous sign-in form');
    await evaluate("location.hash='fundbuch'");
    await wait("!document.getElementById('fundbuch').hidden", 'journal view');
    assert.equal(await evaluate("localStorage.getItem('morelscout-member-refresh')"),null);
    return true;
  });
  finding.responses = Object.fromEntries([...client.responses].sort());
  finding.blocked = client.blocked;
  if (client.blocked.length) finding.failures.push('Unexpected request blocked by read-only guard');
  return finding;
}

let chrome;
try {
  const target = await until(() => targets(process.env.MORELSCOUT_WEBVIEW_PORT || 9223), 'Android WebView DevTools', 30000);
  const android = await connect(target);
  let browserViewport;
  try { browserViewport = (await examine(android,'androidWebView')).viewport; }
  finally { android.close(); }

  const profile = await mkdtemp(join(tmpdir(),'morelscout-online-chrome-'));
  chrome = spawn(process.env.CHROME_PATH||'google-chrome',[
    '--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run',
    '--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
  ],{stdio:'ignore',windowsHide:true});
  const browserTarget = await until(async ()=>{
    try {return await targets((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);}
    catch {return null;}
  }, 'mobile Chrome reference', 45000);
  const browser = await connect(browserTarget);
  try { await examine(browser,'chromeMobile',browserViewport); }
  finally { browser.close(); }

  const left=report.androidWebView, right=report.chromeMobile;
  report.comparison = {
    sameProductionShell:left.shell===right.shell,
    sameAssetPayloads: JSON.stringify(left.assets??null)===JSON.stringify(right.assets??null),
    sameBaseLayers: JSON.stringify(left.checks['base layers']??null)===JSON.stringify(right.checks['base layers']??null)
  };
  const required = ['anonymous profile','live assets','base layers','history and regions','habitat zoom transition','anonymous community and account views'];
  for (const result of [left,right]) for (const name of required) {
    if (!(name in result.checks) && !result.failures.some(item=>item.startsWith(name+':'))) result.failures.push('Missing check: '+name);
  }
  if (left.failures.length || right.failures.length || Object.values(report.comparison).includes(false)) process.exitCode=1;
} catch(error) {
  report.error=error.stack;
  process.exitCode=1;
} finally {
  chrome?.kill();
  const content=JSON.stringify(report,null,2);
  await writeFile(out,content+'\n');
  console.log(content);
}
