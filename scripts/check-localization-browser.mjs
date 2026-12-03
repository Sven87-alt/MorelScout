import assert from 'node:assert/strict';
const [testUrl,debugPort] = process.argv.slice(2);
const url = new URL(testUrl);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Use a disposable local browser origin');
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
  throw Error('Timed out: '+expression);
}
try {
  for(const domain of ['Runtime','Page','Network']) await send(domain+'.enable');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await send('Network.setBlockedURLs',{urls:['https://*']});
  const base=url.href;
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(navigator,'languages',{get:()=>[sessionStorage.getItem('test-device-language')??'pl-PL','en-GB']});
    Object.defineProperty(navigator,'language',{get:()=>'pl-PL'});
  `});
  await send('Page.navigate',{url:base});
  await until("!!navigator.serviceWorker.controller && document.querySelector('#language').options.length > 2");
  const manifest=await evaluate("fetch('./manifest.json').then(r=>r.json())");
  assert.equal(manifest.display,'standalone');
  async function route(name) {
    await evaluate('location.hash='+JSON.stringify(name));
    await until(`!document.getElementById('${name}').hidden && getComputedStyle(document.getElementById('${name}')).display!=='none'`);
  }

  async function pick(code,expected) {
    await evaluate(`{
      const selector=document.getElementById('language');
      selector.value=${JSON.stringify(code)};
      selector.dispatchEvent(new Event('change'));
    }`);
    await until(`document.documentElement.lang===${JSON.stringify(expected)}
      && document.querySelector('#language').value===${JSON.stringify(code)}
      && localStorage.getItem('morelscout.language')===${JSON.stringify(code)}`);
  }
  await pick('auto','pl');
  assert.ok(await evaluate("performance.getEntriesByType('resource').every(entry=>!/locales\\/(?:it|sk)\\.js$/.test(entry.name))"));
  await evaluate(`{
    const point=[47.38,8.55];
    localStorage.setItem('morelscout.search-location.v1',JSON.stringify({point,center:point,radius:5,zoom:11}));
  }`);
  const codes=await evaluate("Array.from(document.querySelector('#language').options).map(option=>option.value).filter(code=>code!=='auto')");
  assert.deepEqual(codes,['de','en','fr','nl','pl','cs','da','it','sk']);
  for(const [width,height] of [[320,720],[1366,900]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    for(const code of codes) {
      await route('profil');
      if(await evaluate("document.getElementById('language').value")!==code) await pick(code,code);
      for(const name of ['start','radar','arten','wissen','fundbuch','community','profil','ueber-morelscout']) {
        await route(name);
        assert.ok(await evaluate('document.documentElement.scrollWidth - innerWidth')<=1,code+' '+width+' '+name);
      }
      const keys=['footer.safety','lexicon.safety'];
      const expected=await evaluate(`import('./i18n.js').then(({t})=>${JSON.stringify(keys)}.map(key=>t(key)))`);
      const rendered=await evaluate(`${JSON.stringify(keys)}.map(key=>document.querySelector('[data-i18n="'+key+'"]').textContent)`);
      assert.deepEqual(rendered,expected);
      console.log(code+' '+width+' px');
    }
  }
  await send('Page.reload');
  await until("document.documentElement.lang==='sk' && document.querySelector('#language').value==='sk'");
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  try {
    await pick('it','it');
    await pick('sk','sk');
  } finally {
    await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  }
  await pick('auto','pl');
  for (const [tag,code] of [['it-CH','it'],['sk-SK','sk']]) {
    await evaluate(`sessionStorage.setItem('test-device-language',${JSON.stringify(tag)})`);
    await send('Page.reload');
    await until(`document.documentElement.lang===${JSON.stringify(code)} && document.querySelector('#language').value==='auto'`);
  }
  assert.deepEqual(errors,[]);
} finally {socket.close();}
