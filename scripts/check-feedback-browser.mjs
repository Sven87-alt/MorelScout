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
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const originalFetch=window.fetch;
    window.feedbackRequests=[];
    window.fetch=(url,options)=>{
      if(!String(url).endsWith('/rpc/submit_guest_feedback')) return originalFetch(url,options);
      window.feedbackRequests.push({body:JSON.parse(options.body),authorization:options.headers.Authorization});
      return Promise.resolve(new Response(null,{status:window.feedbackRequests.length===1?429:204}));
    };
  `});
  await send('Page.navigate',{url:url.href});
  await until("document.getElementById('language').options.length>2");
  await send('Emulation.setDeviceMetricsOverride',{width:320,height:680,deviceScaleFactor:1,mobile:true});
  await evaluate("document.querySelector('#start [data-open-feedback]').click()");
  await until("!!document.querySelector('.beta-feedback-dialog[open]')");
  assert.equal(await evaluate("document.querySelector('.beta-feedback-dialog input[type=file]')===null"),true);
  assert.equal(await evaluate("document.getElementById('feedback-inbox').hidden"),true);
  assert.ok(await evaluate("document.querySelector('.beta-feedback-dialog').getBoundingClientRect().width <= innerWidth"));
  await evaluate(`{
    const form=document.querySelector('.beta-feedback-dialog form');
    form.querySelector('textarea').value='Synthetic guest feedback';
    form.requestSubmit();
  }`);
  await until("window.feedbackRequests.length===1 && !document.querySelector('.beta-feedback-dialog button[type=submit]').disabled");
  assert.equal(await evaluate("document.querySelector('.beta-feedback-dialog textarea').value"),'Synthetic guest feedback');
  const limit=await evaluate("import('./i18n.js').then(({t})=>t('feedback.limit'))");
  assert.equal(await evaluate("document.querySelector('.beta-feedback-dialog [role=status]').textContent"),limit);
  await evaluate("document.querySelector('.beta-feedback-dialog form').requestSubmit()");
  await until("window.feedbackRequests.length===2 && !document.querySelector('.beta-feedback-dialog form')");
  const sent=await evaluate("import('./i18n.js').then(({t})=>t('feedback.sent'))");
  assert.equal(await evaluate("document.querySelector('.beta-feedback-dialog [role=status]').textContent"),sent);
  const payload=await evaluate("window.feedbackRequests[1]");
  assert.equal(payload.authorization,undefined);
  assert.deepEqual(Object.keys(payload.body).sort(),['area','kind','message','version']);
  assert.deepEqual(errors,[]);
  console.log('Guest feedback works from the home page at 320 px. Quota errors retain the draft.');
} finally {socket.close();}
