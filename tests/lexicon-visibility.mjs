import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {indicatorGroups,speciesForFilter} from '../species.js';
import {lexiconCategories,lexiconHash} from '../view-history.js';

const root=resolve(import.meta.dirname,'..');
const base=process.env.MORELSCOUT_TEST_URL;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=createServer(async (req,res)=>{
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  try {
    assert.ok(path===root||path.startsWith(root+sep));
    const file=path===root?join(root,'index.html'):path;
    const body=await readFile(file);
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'}).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
if(!base) await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=base||('http://127.0.0.1:'+server.address().port+'/');
const profile=await mkdtemp(join(tmpdir(),'morelscout-browser-'));
const chrome=spawn(process.env.CHROME_PATH||'google-chrome',[
  '--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{stdio:'ignore',windowsHide:true});
let launchError;
chrome.on('error',error=>{launchError=error;});
let socket;
try {
  const waitFor=async (check,message)=>{
    for(let i=0;i<100;i++){
      if(launchError) throw launchError;
      const result=await check();
      if(result)return result;
      await delay(50);
    }
    throw Error(message);
  };
  const page=await waitFor(async()=>{
    try {
      const [port]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n');
      return (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page');
    } catch {return null;}
  },'Chromium did not start');
  socket=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let id=0;
  const calls=new Map(), errors=[];
  socket.onmessage=({data})=>{
    const msg=JSON.parse(data);
    if(msg.id){
      const {ok,fail}=calls.get(msg.id);
      calls.delete(msg.id);
      if(msg.error)fail(Error(msg.error.message));else ok(msg.result);
    }else if(msg.method==='Runtime.exceptionThrown'){
      errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);
    }
  };
  const call=(method,params={})=>new Promise((ok,fail)=>{
    calls.set(++id,{ok,fail});
    socket.send(JSON.stringify({id,method,params}));
  });
  const evaluate=async expression=>{
    const value=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(value.exceptionDetails)throw Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);
    return value.result.value;
  };
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:360,height:640,deviceScaleFactor:1,mobile:true});
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(navigator,'languages',{get:()=>['de-DE']});
    const nativeFetch=window.fetch;
    window.fetch=(input,options)=>{
      const address=new URL(typeof input==='string'?input:input.url||String(input),location.href);
      if(address.origin!==location.origin){
        const body=address.pathname.endsWith('/morelscout_forum_feed')?{moderator:false,topics:[],replies:[]}:[];
        return Promise.resolve(Response.json(body));
      }
      return nativeFetch(input,options);
    };
    window.lexiconVisible = element => {
      if(!element || !element.textContent.trim() || !element.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return false;
      const {top,bottom,left,right}=element.getBoundingClientRect();
      return bottom>0 && top<innerHeight && right>0 && left<innerWidth;
    };
  `});
  await call('Page.navigate',{url:url+'#arten'});
  const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const visible=(selector,description)=>waitFor(
    ()=>evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).some(lexiconVisible)`),
    `No visible ${description} (${selector})`
  );
  const filterButton=category=>'[data-species-filter="'+category+'"]';
  const verifyList=async(category,expected)=>{
    await waitFor(()=>evaluate(`location.hash===${JSON.stringify(expected)}&&document.querySelector('#lexicon-detail-view').hidden`),`Wrong destination for ${category}`);
    const region=category==='plants'?'#indicator-filters button':'#species .woodland-species-cover';
    try {
      await visible(region,category+' list item');
    } catch (error) {
      console.error(await evaluate(`JSON.stringify({scrollY,innerHeight,hash:location.hash,section:document.querySelector('#arten').hidden,css:['#arten','#species','#lexicon-count','#lexicon-detail-view','#species article','#species button'].map(k=>{const e=document.querySelector(k);return [k,e?.hidden,e&&getComputedStyle(e).display,e?.getBoundingClientRect().toJSON()]}),entry:Array.from(document.querySelectorAll(${JSON.stringify(region)})).slice(0,2).map(e=>[e.textContent,e.getBoundingClientRect().toJSON()])})`));
      console.error(errors);throw error;
    }
    assert.equal(await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(region)})).filter(e=>e.getClientRects().length).length`),
      category==='plants'?indicatorGroups.length:speciesForFilter(category).length,category+' rendered list length');
  };
  const historyBack=async()=>{
    const history=await call('Page.getNavigationHistory');
    await call('Page.navigateToHistoryEntry',{entryId:history.entries[history.currentIndex-1].id});
  };
  await visible('#species .woodland-species-cover','initial morels');
  let checked=0;
  for(const category of [...lexiconCategories,...indicatorGroups]){
    const parent=category==='morels'?'#arten':lexiconHash(category);
    if(category!=='morels'){
      if(indicatorGroups.includes(category)){
        await click(filterButton('plants'));
        await verifyList('plants','#arten/plants');
      }
      await click(filterButton(category));
    }
    await verifyList(category,parent);
    if(category==='plants')continue;
    for(const [index,[,id]] of speciesForFilter(category).entries()){
      const card='#species article:nth-child('+(index+1)+') button';
      for(const back of [historyBack,()=>click('#lexicon-detail-view .lexicon-back')]){
        await click(card);
        assert.equal(await evaluate('location.hash'),lexiconHash(category,id));
        await visible('#lexicon-detail-view .lexicon-back','profile Back button for '+id);
        await visible('#lexicon-detail-view .woodland-species-detail, #lexicon-detail-view h1','profile content for '+id);
        await evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');
        await back();
        await verifyList(category,parent);
        checked++;
      }
    }
    if(indicatorGroups.includes(category)){
      await visible('#habitat-group-back h2','indicator group heading');
      await click('#habitat-group-back button');
      await verifyList('plants','#arten/plants');
    }
    console.log(category+' visibility verified');
  }
  assert.deepEqual(errors,[]);
  console.log(checked+' profile return paths verified with visible destination content.');
} finally {
  socket?.close();
  chrome.kill();
  if(server.listening)server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
}
