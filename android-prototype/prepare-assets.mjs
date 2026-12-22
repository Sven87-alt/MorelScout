import {readdir, cp, mkdir, rm, readFile, writeFile, stat} from 'node:fs/promises';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'..'), out=join(here,'www');
const dirs=['assets','bilder','photos','previews','locales','vendor','historical-data','morel-occurrences-deutschland','habitat-data','habitat-data-brandenburg','habitat-data-deutschland','habitat-data-birken-deutschland'];
const allowed=/\.(?:js|html|css|json|geojson|webmanifest|png|jpe?g|webp|svg|gif|woff2?|ttf|avif)$/i;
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
  await mkdir(dirname(dst),{recursive:true}); await cp(src,dst); count++; bytes+=s.size;
 }
}
for(const entry of await readdir(root,{withFileTypes:true})){
 if(entry.name.startsWith('.')||entry.isSymbolicLink()) continue;
 if(entry.isFile()||dirs.includes(entry.name)) await copy(entry.name);
}
const html=await readFile(join(out,'index.html'),'utf8');
if(!html.includes('pwa-bootstrap.js')) throw Error('Expected bootstrap missing');
await writeFile(join(out,'index.html'),html.replace(/<script\s+defer\s+src="pwa-bootstrap\.js"><\/script>/,''));
console.log(JSON.stringify({files:count,sourceBytes:bytes,sourceMiB:Math.round(bytes/1048576*10)/10},null,2));
