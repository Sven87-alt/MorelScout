import assert from 'node:assert/strict';
const debuggerUrl = process.env.CHROMIUM_CDP ?? 'http://127.0.0.1:9231';
const appUrl = process.env.MORELSCOUT_URL ?? 'http://127.0.0.1:3023/';
const response = await fetch(debuggerUrl+'/json/new?about:blank', {method:'PUT'});
const page = await response.json();
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve, {once:true}));
let id = 0;
const errors = [];
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
});
function send(method, params = {}) {
  const request = ++id;
  return new Promise((resolve, reject) => {
    function receive(event) {
      const msg = JSON.parse(event.data);
      if (msg.id !== request) return;
      socket.removeEventListener('message', receive);
      msg.error ? reject(msg.error) : resolve(msg.result);
    }
    socket.addEventListener('message', receive);
    socket.send(JSON.stringify({id:request, method, params}));
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', {expression, awaitPromise:true, returnByValue:true});
  if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description);
  return response.result.value;
}

const seed = `
  const fixture = new URLSearchParams(location.search).has('fixture');
  localStorage.setItem('morelscout.language','de');
  localStorage.setItem('morelscout.search-location.v1',JSON.stringify({point:fixture ? [50,10] : [51.86,13.96],radius:5}));
  document.addEventListener('load',event => {
    if (event.target.src?.endsWith('/leaflet.js')) {
      L.Map.addInitHook(function () { if (this.getContainer().id === 'map') window.radarMap = this; });
    }
  },true);
  Object.defineProperty(window,'caches',{value:undefined});
  window.gpsGranted = false;
  Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(resolve,reject) {
    queueMicrotask(() => gpsGranted ? resolve({coords:{latitude:51.86,longitude:13.96}}) : reject({code:1}));
  }}});
  const originalFetch = window.fetch;
  window.osmRequests = [];
  window.fetch = (address, options) => {
    const url = new URL(address,location.href);
    if (url.origin === location.origin && fixture && url.pathname.endsWith('manifest.json')) {
      return Promise.resolve(new Response(null,{status:404}));
    }
    if (!url.hostname.startsWith('overpass')) return originalFetch(address,options);
    const query = options.body.get('data');
    osmRequests.push(query);
    if (!fixture) throw Error('Unexpected live Overpass request');
    const geometry = [[10,50],[10.01,50],[10.01,50.01],[10,50.01],[10,50]].map(([lon,lat]) => ({lat,lon}));
    const tags = {landuse:'orchard'};
    const center = {lat:50.005,lon:10.005};
    const id = Number(new URLSearchParams(location.search).get('fixture'));
    let elements = [];
    if (query.includes('relation('+id+');')) {
      elements = [{type:'relation',id,tags,members:[{type:'way',role:'outer',ref:id+1,geometry}]}];
    } else if (query.includes('orchard')) {
      elements = [{type:'relation',id,tags,center},{type:'way',id:id+1,tags,center}];
    }
    return Promise.resolve(Response.json({elements}));
  };
`;

async function wait(expression) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve,50));
  }
  throw Error('Timed out: '+expression);
}

async function load(params, width) {
  await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width < 500});
  await send('Page.navigate',{url:new URL(params,appUrl).href});
  await wait('Boolean(window.radarMap)');
  await evaluate("document.querySelector('#scan').click()");
  await wait("!document.querySelector('#scan').disabled && document.querySelectorAll('#map path[role=button]').length > 1");
  await evaluate(`window.readMarkers = () => [...document.querySelectorAll('#map path[role=button]')];
    window.originalMarkers = readMarkers();
    window.viewState = () => JSON.stringify([radarMap.getCenter(),radarMap.getZoom(),document.querySelector('#radius').value,document.querySelector('#coords').textContent]);
    window.originalView = viewState();
    window.sameMarkers = () => originalMarkers.length === readMarkers().length
      && originalMarkers.every((marker,index) => marker === readMarkers()[index]);
    window.openHabitat = index => readMarkers()[index].dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    window.panel = document.querySelector('#habitat-detail');`);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Network.setBlockedURLs',{urls:['https://tile.openstreetmap.org/*']});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:seed});
  await load('?catalog',390);
  assert.equal(await evaluate('osmRequests.length'),0);
  await evaluate("readMarkers()[0].dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  assert.equal(await evaluate('sameMarkers() && viewState() === originalView && !panel.hidden'),true);
  assert.equal(await evaluate(`panel.textContent.includes('Ungefährer Habitatstandort') &&
    new URL(panel.querySelector('.habitat-navigation-link').href).searchParams.has('destination')`),true);
  await evaluate('panel.querySelectorAll(".actions button")[0].click()');
  await wait("panel.textContent.includes('Standortfreigabe wurde verweigert')");
  assert.equal(await evaluate('sameMarkers() && viewState() === originalView'),true);
  await evaluate('gpsGranted = true; panel.querySelectorAll(".actions button")[0].click()');
  await wait("panel.textContent.includes('Luftlinie vom GPS-Standort')");
  assert.equal(await evaluate(`!new URL(panel.querySelector('.habitat-navigation-link').href).searchParams.has('origin')`),true);
  await evaluate("document.querySelector('#habitats button').click()");
  assert.equal(await evaluate('sameMarkers() && viewState() === originalView && !panel.hidden'),true);
  await evaluate('openHabitat(1); radarMap.panBy([34,18],{animate:false}); radarMap.zoomIn(1,{animate:false}); void 0');
  assert.equal(await evaluate('sameMarkers() && viewState() !== originalView && !panel.hidden'),true);
  await evaluate('window.changedView = viewState(); panel.querySelector(".habitat-detail-close").click()');
  assert.equal(await evaluate('sameMarkers() && panel.hidden && viewState() === changedView && !osmRequests.length'),true);

  const fixtureId = Date.now();
  await load('?fixture='+fixtureId,1280);
  assert.equal(await evaluate('readMarkers().length'),2);
  await evaluate('window.scanRequests = osmRequests.length; openHabitat(0)');
  await wait("Boolean(document.querySelector('#map path[stroke=\"#152f25\"]:not([stroke-dasharray])')?.getAttribute('d')?.includes('L')) && osmRequests.length > scanRequests");
  assert.equal(await evaluate('sameMarkers() && viewState() === originalView && osmRequests.length === scanRequests+1'),true);
  await evaluate('openHabitat(1); panel.querySelector(".habitat-detail-close").click()');
  assert.equal(await evaluate('sameMarkers() && viewState() === originalView && panel.hidden'),true);
  assert.deepEqual(errors,[]);
  console.log('Mobile catalog selection, pan, zoom, GPS denial and acceptance, and desktop outline regression passed.');
} finally {
  socket.close();
  await fetch(debuggerUrl+'/json/close/'+page.id);
}
