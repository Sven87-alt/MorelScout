import assert from 'node:assert/strict';
const [appUrl,debugPort] = process.argv.slice(2);
const local = new URL(appUrl);
assert.ok(['127.0.0.1','localhost'].includes(local.hostname));
const [tab] = await (await fetch('http://127.0.0.1:'+Number(debugPort)+'/json/list')).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
const pending=new Map();
let id=0;
socket.onmessage=({data})=>{
  const msg=JSON.parse(data);
  if (!msg.id) return;
  const {resolve,reject}=pending.get(msg.id);
  pending.delete(msg.id);
  msg.error?reject(msg.error):resolve(msg.result);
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
  for(let i=0;i<1000;i++){
    try { if(await evaluate(expression)) return; } catch {}
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  throw Error('Timed out: '+expression);
}

try {
  await send('Network.enable');
  await send('Page.enable');
  await send('Emulation.clearDeviceMetricsOverride');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await send('Page.navigate',{url:local.href});
  await until("navigator.serviceWorker && !!navigator.serviceWorker.controller");
  const path='./historical-data/europe-forecast.json';
  assert.ok(await evaluate(`fetch('${path}').then(r=>r.ok)`));
  assert.ok(await evaluate(`caches.match('${path}').then(Boolean)`));
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send('Page.navigate',{url:local.href});
  await until("navigator.serviceWorker && !!navigator.serviceWorker.controller && document.querySelector('#language').options.length>2");
  assert.ok(await evaluate(`fetch('${path}',{cache:'reload'}).then(r=>r.ok)`));
  console.log('Offline navigation and cached Europa data verified in Chromium');
} finally {
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  socket.close();
}
