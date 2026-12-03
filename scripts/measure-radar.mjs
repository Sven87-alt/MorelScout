import assert from 'node:assert/strict';
const [appUrl,debugPort] = process.argv.slice(2);
const local = new URL(appUrl);
assert.ok(['127.0.0.1','localhost'].includes(local.hostname));
const [tab] = await (await fetch('http://127.0.0.1:'+Number(debugPort)+'/json/list')).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
const pending=new Map(), errors=[];
let id=0;
let requests=new Map();
socket.onmessage=({data})=>{
  const msg=JSON.parse(data);
  if(msg.id) {
    const {resolve,reject}=pending.get(msg.id);
    pending.delete(msg.id);
    msg.error?reject(msg.error):resolve(msg.result);
  }
  if(msg.method==='Network.requestWillBeSent' && msg.params.request.url.startsWith(local.origin+'/')) {
    requests.set(msg.params.requestId,{url:msg.params.request.url,bytes:0});
  }
  if(msg.method==='Network.loadingFinished' && requests.has(msg.params.requestId)) {
    requests.get(msg.params.requestId).bytes = msg.params.encodedDataLength;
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
  for(let i=0;i<1000;i++){
    try { if(await evaluate(expression)) return; } catch {}
    await new Promise(resolve=>setTimeout(resolve,25));
  }
  console.log(await evaluate("({status:document.querySelector('.history-legend')?.parentNode.querySelector('[role=status]')?.textContent,pins:window.auditMap?.getContainer().querySelectorAll('.morel-map-pin').length,zoom:window.auditMap?.getZoom(),bounds:window.auditMap?.getBounds().toBBoxString(),center:window.auditMap?.getCenter(),on:document.getElementById('radar-history')?.getAttribute('aria-pressed')})"));
  throw Error('Timed out: '+expression);
}
try {
  for(const domain of ['Runtime','Page','Network','Performance']) await send(domain+'.enable');
  await send('Network.setBlockedURLs',{urls:['https://*']});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    document.addEventListener('load',event=>{
      if(event.target.localName==='script' && /leaflet[.]js$/.test(event.target.src)){
        L.Map.addInitHook(function(){if(this.getContainer().id==='map') window.auditMap=this;});
      }
    },true);
  `});
  for (const [mode,latency,down,width] of [['cold',0,-1,1366],['warm',0,-1,1366],['mobile',75,200000,390]]) {
    if(mode!=='warm') {
      await send('Page.navigate',{url:'about:blank'});
      await send('Network.clearBrowserCache');
      await send('Storage.clearDataForOrigin',{origin:local.origin,storageTypes:'all'});
    }
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:mode==='mobile'});
    await send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:down,uploadThroughput:down});
    requests=new Map();
    const result={mode};
    const measure=async (label,run,condition)=>{
      const start=performance.now();
      await run();
      await until(condition);
      result[label]=Math.round(performance.now()-start);
    };
    await measure('navigation',()=>send('Page.navigate',{url:local.href+'?perf='+Math.random()}),
      "document.readyState!=='loading' && document.querySelector('#language').options.length>2");
    await measure('radar',()=>evaluate("location.hash='radar'"),
      "window.auditMap?.getSize().x>0 && !!document.querySelector('.history-legend')");
    await measure('history',()=>evaluate("document.querySelector('#radar-history').click()"),
      "/^\\d+ /.test(document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent)");
    const moved = "window.auditMoved===true && /^\\d+ /.test(document.querySelector('.history-legend').parentNode.querySelector('[role=status]').textContent)";
    await measure('zoom',()=>evaluate("{window.auditMoved=false;auditMap.once('moveend',()=>window.auditMoved=true);void auditMap.setZoom(15,{animate:false});}"),moved);
    await measure('pan',()=>evaluate("{window.auditMoved=false;auditMap.once('moveend',()=>window.auditMoved=true);void auditMap.panBy([200,80],{animate:false});}"),moved);
    await measure('layer',()=>evaluate("document.querySelector('#radar-basemap').click()"),
      "document.querySelector('#radar-basemap').getAttribute('aria-pressed')==='true'");
    await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))");
    const {metrics}=await send('Performance.getMetrics');
    result.heapMiB=+(metrics.find(item=>item.name==='JSHeapUsedSize').value/1048576).toFixed(2);
    result.requests=requests.size;
    result.bytes=[...requests.values()].reduce((sum,request)=>sum+request.bytes,0);
    console.log(JSON.stringify(result));
  }
  assert.deepEqual(errors,[]);
} finally {socket.close();}
