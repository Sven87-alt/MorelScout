import {readdir, cp, mkdir, rm, readFile, writeFile, stat} from 'node:fs/promises';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'..'), out=join(here,'www');
const dirs=['assets','bilder','photos','previews','locales','vendor','historical-data','morel-occurrences-deutschland','habitat-data','habitat-data-brandenburg','habitat-data-deutschland','habitat-data-birken-deutschland'];
const allowed=/\.(?:js|html|css|json|geojson|csv|webmanifest|png|jpe?g|webp|svg|gif|woff2?|ttf|avif)$/i;
const excluded=new Set(['sw.js']);
await rm(out,{recursive:true,force:true}); await mkdir(out,{recursive:true});
let count=0,bytes=0;
async function copy(rel){
 const src=join(root,rel), dst=join(out,rel);
 const s=await stat(src);
 if(s.isDirectory()){
  for(const entry of await readdir(src,{withFileTypes:true})){
   if(entry.name.startsWith('.')||entry.isSymbolicLink()) continue;
   await copy(join(rel,entry.name));
  }
 }else if(s.isFile()&&allowed.test(rel)&&!excluded.has(rel)){
  await mkdir(dirname(dst),{recursive:true});
  if(/^assets[\\/]habitat-[^/]+\.png$/i.test(rel)){
   const optimized=await sharp(src).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).png({compressionLevel:9,adaptiveFiltering:true,palette:true,quality:95,dither:0.8}).toBuffer();
   if(optimized.length<s.size){await writeFile(dst,optimized);console.log('Optimized '+rel+': '+s.size+' -> '+optimized.length);}
   else await cp(src,dst);
  }else await cp(src,dst);
  count++; bytes+=(await stat(dst)).size;
 }
}
for(const entry of await readdir(root,{withFileTypes:true})){
 if(entry.name.startsWith('.')||entry.isSymbolicLink()) continue;
 if(entry.isFile()||dirs.includes(entry.name)) await copy(entry.name);
}
for(const required of ['historical-data/morelscout_historical_occurrences.csv','historical-data/gbif-0027699/manifest.json','historical-data/map-count.json','historical-data/swissfungi_regions.json']){
 const info=await stat(join(out,required));
 if(!info.isFile()||info.size===0) throw Error('Required radar dataset missing: '+required);
}
const html=await readFile(join(out,'index.html'),'utf8');
if(!html.includes('pwa-bootstrap.js')) throw Error('Expected bootstrap missing');
await writeFile(join(out,'index.html'),html.replace(/<script\s+defer\s+src="pwa-bootstrap\.js"><\/script>/,'<script defer src="android-back.js"></script>'));
console.log(JSON.stringify({files:count,sourceBytes:bytes,sourceMiB:Math.round(bytes/1048576*10)/10},null,2));

await writeFile(join(out,'android-back.js'), "(()=>{\n const app=window.Capacitor?.Plugins?.App;\n if(!app)return;\n app.addListener('backButton',({canGoBack})=>{\n  const dialogs=[...document.querySelectorAll('dialog[open]')];\n  if(dialogs.length){const dialog=dialogs.at(-1);dialog.requestClose?dialog.requestClose():dialog.close();return;}\n  if(canGoBack){history.back();return;}\n  if(location.hash!=='#start'){location.hash='start';return;}\n  app.minimizeApp();\n });\n})();");
