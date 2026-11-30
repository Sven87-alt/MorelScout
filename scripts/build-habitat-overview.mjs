import fs from 'node:fs';
import {rateCatalogArea,habitatCategory} from '../habitat.js';
const seen=new Set(),points=[];
for(const root of ['habitat-data-deutschland','habitat-data-birken-deutschland']){
 const m=JSON.parse(fs.readFileSync(root+'/manifest.json','utf8'));
 for(const key of m.tiles)for(const r of JSON.parse(fs.readFileSync(root+'/'+m.version+'/'+key+'.json','utf8'))){
 if(seen.has(r.id))continue;seen.add(r.id);
 const item=rateCatalogArea({...r,source:m.sources[r.source]},[51,10]);
 if(!['orchard','floodplain','transition','birch'].includes(habitatCategory(item)))continue;
 if(item.point?.every(Number.isFinite))points.push(item.point.map(x=>Math.round(x*100000)/100000));
 }
}
if(!points.length)throw Error('Empty overview');
fs.writeFileSync('habitat-overview.json',JSON.stringify(points));
console.log(points.length+' unique habitat points');
