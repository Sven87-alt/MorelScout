import assert from 'node:assert/strict';
const [testUrl,debugPort] = process.argv.slice(2);
const url = new URL(testUrl);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Use a disposable local browser origin');
const [tab] = await (await fetch('http://127.0.0.1:'+Number(debugPort)+'/json/list')).json();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
const pending=new Map(), errors=[];
let id=0;
const navigation=[];
socket.onmessage=({data})=>{
  const msg=JSON.parse(data);
  if(msg.id) {
    const {resolve,reject}=pending.get(msg.id);
    pending.delete(msg.id);
    msg.error?reject(msg.error):resolve(msg.result);
  }
  if(msg.method==='Page.frameRequestedNavigation') navigation.push(msg.params.url);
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
  await send('Page.navigate',{url:base});
  await until("!!navigator.serviceWorker.controller && document.querySelector('#language').options.length > 2");
  const manifest=await evaluate("fetch('./manifest.json').then(r=>r.json())");
  assert.equal(manifest.display,'standalone');
  async function route(name) {
    await evaluate('location.hash='+JSON.stringify(name));
    await until(`!document.getElementById('${name}').hidden && getComputedStyle(document.getElementById('${name}')).display!=='none'`);
  }
  await evaluate(`{
    localStorage.removeItem('morelscout-member-refresh');
    localStorage.removeItem('morelscout-member-id');
    const base={date:'2025-03-19',kind:'Speisemorchel-Gruppe',lat:49.12,lon:8.85,count:1,photos:[]};
    localStorage.setItem('morelscout.journal.v1',JSON.stringify([{...base,id:'legacy',notes:'UNASSIGNED LEGACY'}]));
    localStorage.setItem('morelscout.journal.v1.account.alice',JSON.stringify([{...base,id:'alice-find',notes:'ALICE PRIVATE'}]));
    localStorage.setItem('morelscout.journal.v1.account.bob',JSON.stringify([{...base,id:'bob-find',notes:'BOB PRIVATE'}]));
  }`);
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const originalFetch = window.fetch;
    window.fetch = async (target, options) => {
      const url = new URL(target instanceof Request ? target.url : target, location.href);
      if (!url.hostname.endsWith('.supabase.co')) return originalFetch(target,options);
      let body=[];
      if (url.pathname.endsWith('/token')) {
        const name = JSON.parse(options.body).email.split('@')[0];
        body={access_token:name,refresh_token:name+'-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:name}};
      } else if (url.pathname.endsWith('/member_profiles') && url.searchParams.has('user_id')) {
        body=[{username:url.searchParams.get('user_id').slice(3),avatar:'morel',created_at:'2025-01-01'}];
      } else if (url.pathname.endsWith('/member-self-delete')) {
        const {password,confirm} = JSON.parse(options.body);
        if (!confirm || password !== 'correct-test-password') return Response.json({error:'password'},{status:403});
        body={ok:true};
      } else if (url.pathname.endsWith('/community_feed')) {
        body=[{cell_lat:491,cell_lon:88,species_code:'yellow',region:'2025',owner:'PUBLIC OWNER MUST NOT RENDER'}];
      }
      return Response.json(body);
    };
  `});
  await send('Page.reload');
  await until("document.readyState==='complete' && document.querySelector('#language').options.length > 2");
  await route('fundbuch');
  await until("!document.querySelector('#journal-member-invite').hidden");
  assert.doesNotMatch(await evaluate('document.body.textContent'), /ALICE PRIVATE|BOB PRIVATE|UNASSIGNED LEGACY/);
  async function login(name) {
    await route('profil');
    await until("!!document.querySelector('#member-account input[type=email]')");
    await evaluate(`{
      const form=document.querySelector('#member-account form');
      form.querySelector('input[type=email]').value='${name}@example.invalid';
      form.querySelector('input[type=password]').value='test-only-password';
      form.requestSubmit();
    }`);
    await until("!!document.querySelector('#profile-account-footer')");
    await route('fundbuch');
  }
  await login('alice');
  await until("document.querySelector('#entries').textContent.includes('ALICE PRIVATE')");
  assert.doesNotMatch(await evaluate('document.body.textContent'),/BOB PRIVATE|UNASSIGNED LEGACY/);
  await route('profil');
  await evaluate("document.querySelector('#profile-account-footer button').click()");
  await until("!!document.querySelector('#member-account input[type=email]')");
  assert.doesNotMatch(await evaluate('document.body.textContent'),/ALICE PRIVATE|UNASSIGNED LEGACY/);
  await login('bob');
  await until("document.querySelector('#entries').textContent.includes('BOB PRIVATE')");
  assert.doesNotMatch(await evaluate('document.body.textContent'),/ALICE PRIVATE|UNASSIGNED LEGACY/);
  await route('profil');
  await evaluate("document.querySelector('#profile-account-footer button:last-child').click()");
  await until("document.getElementById('delete-own-account').open");
  await evaluate(`{const form=document.querySelector('#delete-own-account form');form.querySelector('input').value='wrong-test-password';form.requestSubmit();}`);
  await until("document.querySelector('#delete-own-account [role=status]').textContent.length > 0");
  assert.ok(await evaluate("localStorage.getItem('morelscout.journal.v1.account.bob')"));
  await evaluate(`{const form=document.querySelector('#delete-own-account form');form.querySelector('input').value='correct-test-password';form.requestSubmit();}`);
  await until("!!document.querySelector('#member-account input[type=email]')");
  assert.equal(await evaluate("localStorage.getItem('morelscout.journal.v1.account.bob')"),null);
  assert.ok(await evaluate("localStorage.getItem('morelscout.journal.v1.account.alice')"));
  await route('radar');
  await until("document.querySelector('#season-result').textContent.includes('2025 · 1')");
  assert.doesNotMatch(await evaluate('document.body.textContent'),/ALICE PRIVATE|BOB PRIVATE|PUBLIC OWNER MUST NOT RENDER/);
  for (const [width,height] of [[1366,900],[390,844]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    for (const name of ['start','radar','arten','wissen','fundbuch','community','profil','ueber-morelscout']) {
      await route(name);
      assert.ok(await evaluate('document.documentElement.scrollWidth - innerWidth') <= 1,name+' horizontal overflow');
    }
  }
  await evaluate(`{
    const originalFetch=window.fetch;
    window.fetch=(url,options)=>{
      if(!String(url).endsWith('/contact-delivery')) return originalFetch(url,options);
      if(options.method==='POST') {
        window.deliveredContact=JSON.parse(options.body);
        return Promise.resolve(Response.json({accepted:true}));
      }
      return Promise.resolve(Response.json({siteKey:'browser-mock',action:'morelscout_contact'}));
    };
    window.turnstile={render:()=>'mock',getResponse:()=>'synthetic',reset:()=>{}};
    document.querySelector('#legal-contact').open=true;
    const form=document.querySelector('#legal-contact-form');
    form.elements.email.value='test@example.invalid';
    form.elements.subject.value='Test subject';
    form.elements.message.value='Synthetic message';
    form.requestSubmit();
  }`);
  for(let i=0;i<30 && !await evaluate('Boolean(window.deliveredContact)');i++) await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(await evaluate('window.deliveredContact?.subject'),'Test subject');
  assert.equal(await evaluate("document.querySelector('#legal-contact-form').elements.message.value"),'');
  assert.ok(!navigation.some(url=>url.startsWith('mailto:')));
  console.log('Guest contact submits to the mocked Edge endpoint and clears the form on acceptance');
  assert.deepEqual(errors,[]);
  console.log('Guest → Alice → guest → Bob → guest: journal isolation, password retry, scoped deletion and public analysis verified in Chromium at 390 and 1366 px');
} finally {socket.close();}
