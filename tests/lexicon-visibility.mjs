import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname,join,resolve,sep} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import {indicatorGroups,speciesForFilter} from '../species.js';
import {lexiconCategories,lexiconHash} from '../view-history.js';
import {commonsPlantImages} from '../plant-images.js';
import {imagesFor} from '../image-catalog.js';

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
  '--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'
],{stdio:['ignore','ignore','pipe'],windowsHide:true});
let launchError, browserLog='';
chrome.stderr.on('data',chunk=>{browserLog=(browserLog+chunk).slice(-4096);});
chrome.on('error',error=>{launchError=error;});
let socket;
try {
  const waitFor=async (check,message,timeout=15000)=>{
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){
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
  },'Chromium did not start',45000).catch(error=>{throw Error(error.message+'\n'+browserLog);});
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
    const local=location.hostname==='127.0.0.1';
    if(local){
      localStorage.setItem('morelscout-member-refresh','ci-refresh');
      Object.defineProperty(navigator,'onLine',{get:()=>false});
    }
    const nativeFetch=window.fetch;
    window.fetch=(input,options)=>{
      const address=new URL(typeof input==='string'?input:input.url||String(input),location.href);
      if(address.origin!==location.origin){
        if(local&&address.pathname==='/auth/v1/token')return Promise.resolve(Response.json({access_token:'ci-token',refresh_token:'ci-refresh',user:{id:'ci-account'}}));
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
  const traverse=async direction=>{
    const history=await call('Page.getNavigationHistory');
    await call('Page.navigateToHistoryEntry',{entryId:history.entries[history.currentIndex+direction].id});
  };
  await visible('#species .woodland-species-cover','initial morels');
  const checkedPhotos=new Set();
  const checkedCovers=new Set();
  let slowestPhoto=0;
  if(!base){
    const newPaths=commonsPlantImages.map(photo=>new URL(photo.pfad,url).href);
    assert.equal(await evaluate(`performance.getEntriesByType('resource').filter(entry=>${JSON.stringify(newPaths)}.includes(entry.name)).length`),0);
    for(const legalPage of ['rechtliches.html','rechtliches-tr.html']){
      const legal=await (await fetch(url+legalPage)).text();
      const sources=legal.split('id="pflanzen-bildnachweise"')[1]?.split('</details>')[0]||'';
      assert.equal((sources.match(/<li>/g)||[]).length,commonsPlantImages.length);
      for(const {commonsUrl,licenseUrl} of commonsPlantImages){
        assert.ok(sources.includes('href="'+commonsUrl+'"'),commonsUrl);
        assert.ok(sources.includes('href="'+licenseUrl+'"'),licenseUrl);
      }
    }
  }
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
      const supplemental=imagesFor(id).filter(image=>image.commonsUrl);
      if(supplemental.length){
        const covers=supplemental.filter(photo=>photo.cardCover);
        assert.equal(covers.length,1,id+' must have exactly one card photo');
        const cardImage=JSON.stringify(card+' img');
        await evaluate(`document.querySelector(${JSON.stringify(card)}).scrollIntoView({block:'center'})`);
        await waitFor(()=>evaluate(`(()=>{
          const img=document.querySelector(${cardImage});
          return img?.complete && img.naturalWidth>0;
        })()`),'Missing loaded card photo for '+id);
        const preview=await evaluate(`(()=>{
          const img=document.querySelector(${cardImage});
          const {left,right,top,bottom,width,height}=img.getBoundingClientRect();
          return {path:img.getAttribute('src'),closed:document.querySelector('#lexicon-detail-view').hidden,
            visible:img.checkVisibility() && left>=-1 && right<=innerWidth+1 && bottom>0 && top<innerHeight && width>0 && height>0,
            loading:img.loading};
        })()`);
        assert.deepEqual(preview,{path:category==='trees' && id==='maple' ? 'previews/illustrations/480/ahorn.webp' : category==='trees' && id==='willow' ? 'previews/illustrations/480/weide.webp' : covers[0].pfad,closed:true,visible:true,loading:'lazy'},id);
        checkedCovers.add(id);
      }
      await click(card);
      for(const phase of ['initial','forward']){
        if(phase==='forward')await traverse(1);
        await waitFor(()=>evaluate('location.hash==='+JSON.stringify(lexiconHash(category,id))), 'Missing profile URL for '+id);
        if(supplemental.length){
          await evaluate("document.querySelector('#lexicon-detail-view h1').scrollIntoView({block:'center'})");
        }
        await visible('#lexicon-detail-view h1','profile heading for '+id);
        await visible('#lexicon-detail-view .woodland-species-detail','profile content for '+id);
        if(!base && phase==='initial'){
          const gallery='#lexicon-detail-view .lexicon-slider';
          for(const photo of supplemental.filter(image=>!checkedPhotos.has(image.pfad))){
            const imageSelector=gallery+' img[src="'+photo.pfad+'"]';
            const image=JSON.stringify(imageSelector);
            assert.equal(await evaluate(`document.querySelector(${image})?.loading`),'lazy',photo.pfad);
            const steps=await evaluate(`(()=>{
              const figures=Array.from(document.querySelectorAll(${JSON.stringify(gallery+' > figure')}));
              return (figures.indexOf(document.querySelector(${image}).closest('figure'))-figures.findIndex(figure=>!figure.hidden)+figures.length)%figures.length;
            })()`);
            for(let step=0;step<steps;step++) await click(gallery+' .lexicon-photo-controls button:last-child');
            await evaluate(`document.querySelector(${image}).scrollIntoView({block:'center'})`);
            await waitFor(()=>evaluate(`(()=>{
              const img=document.querySelector(${image});
              return img.complete && img.naturalWidth>0 && img.checkVisibility();
            })()`),'Photo did not load in its profile: '+photo.pfad);
            const result=await evaluate(`(()=>{
              const img=document.querySelector(${image});
              const {left,right}=img.getBoundingClientRect();
              const figure=img.closest('figure');
               const credits=figure.closest('.woodland-species-detail').querySelector('details.lexicon-image-credits');
               const rows=Array.from(credits?.querySelectorAll('ol > li')||[]);
               const expectedSource=${JSON.stringify(photo.commonsUrl)};
               const expectedLicense=${JSON.stringify(photo.licenseUrl)};
               const row=rows.find(item=>{
                 const urls=Array.from(item.querySelectorAll('a'),link=>link.href);
                 return urls[0]===expectedSource && urls[1]===expectedLicense;
               });
               const links=Array.from(row?.querySelectorAll('a')||[],link=>link.href);
               if(!credits?.querySelector('summary') || figure.querySelector('figcaption a')) throw Error('Image credits must be separately accessible');
              const resource=performance.getEntriesByName(img.src).at(-1);
              return {fits:left>=-1 && right<=innerWidth+1,links,duration:resource?.duration};
            })()`);
            assert.equal(result.fits,true,photo.pfad);
            assert.deepEqual(result.links,[photo.commonsUrl,photo.licenseUrl]);
            assert.ok(Number.isFinite(result.duration),photo.pfad);
            slowestPhoto=Math.max(slowestPhoto,result.duration);
            checkedPhotos.add(photo.pfad);
          }
        }
        await evaluate('window.scrollTo(0,document.documentElement.scrollHeight)');
        await traverse(-1);
        await verifyList(category,parent);
        checked++;
      }
    }
    if(indicatorGroups.includes(category)){
      await visible('#habitat-group-back h2','indicator group heading');
      await traverse(-1);
      await verifyList('plants','#arten/plants');
    }
    console.log(category+' visibility verified');
  }
  await evaluate("location.hash='#fundbuch'");
  await visible(base?'#journal-member-invite':'#fundbuch h1',base?'guest journal sign-in':'journal heading');
  if(!base){
    await waitFor(()=>evaluate("document.querySelector('#journal-new-entry').checkVisibility()"),'Journal account did not load');
    await evaluate("document.querySelector('#journal-new-entry').scrollIntoView({block:'center'})");
    await visible('#journal-new-entry','new journal entry');
    await click('#journal-new-entry');
    await visible('#entry-form label:has(select[name=searchOutcome])','journal form');
    await traverse(-1);
    await waitFor(()=>evaluate("document.querySelector('#entry-form').hidden"),'Journal archive did not return');
    await traverse(1);
    await visible('#entry-form label:has(select[name=searchOutcome])','journal form after Forward');
    await evaluate(`(()=>{
      const f=document.querySelector('#entry-form'), set=(name,value)=>{f.elements.namedItem(name).value=value;};
      set('searchOutcome','none');
      f.elements.namedItem('searchOutcome').dispatchEvent(new Event('change'));
      set('date','2026-03-16');set('lat','49');set('lon','8');set('notes','CI unsuccessful visit');
      f.requestSubmit();
    })()`);
    await waitFor(()=>evaluate("document.querySelector('#entry-form').hidden && document.querySelector('#entries').textContent.includes('CI unsuccessful visit')"),'Unsuccessful visit missing from archive');
    assert.equal(await evaluate("document.querySelector('#journal-count-finds').textContent"),'0');
  }
  for(const [hash, selector] of [['wissen','#wissen h1'],['community','#forum-beta h2'],['profil','#member-account'],['radar','#radar h2']]){
    await evaluate('location.hash='+JSON.stringify(hash));
    await visible(selector,hash+' section');
  }
  assert.deepEqual(errors,[]);
  assert.equal(checkedCovers.size,15);
  console.log(checkedCovers.size+' closed profile cards show their loaded cover photo at 360 px.');
  if(!base){
    assert.equal(checkedPhotos.size,commonsPlantImages.length);
    console.log(checkedPhotos.size+' supplemental photos checked at 360 px; longest local image request '+Math.round(slowestPhoto)+' ms.');
  }
  console.log(checked+' profile return paths verified with visible destination content.');
} finally {
  socket?.close();
  if(chrome.exitCode===null&&chrome.pid){
    const exited=once(chrome,'exit');chrome.kill();await Promise.race([exited,delay(2500)]);
  }
  if(server.listening)server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(()=>{});
}
