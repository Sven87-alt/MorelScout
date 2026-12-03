import {readFile,writeFile} from 'node:fs/promises';
import {isUsableLegacyRecord,parseHistoricalCsv} from '../historical-finds.js';

const root=new URL('../',import.meta.url);
const legacy='morel-occurrences-deutschland/';
const gbif='historical-data/gbif-0027699/';
const aggregate='historical-data/map-count.json';
const read=path=>readFile(new URL(path,root),'utf8');
const json=async path=>JSON.parse(await read(path));
const [oldManifest,newManifest,csv]=await Promise.all([
  json(legacy+'manifest.json'),json(gbif+'manifest.json'),read('historical-data/morelscout_historical_occurrences.csv'),
]);
const ids=new Set();
for(const {file} of Object.values(oldManifest.tiles)){
  for(const record of await json(legacy+file)){
    if(isUsableLegacyRecord(record,oldManifest))ids.add(String(record.gbifId));
  }
}
const legacyCount=ids.size;
for(const record of parseHistoricalCsv(csv))ids.add(record.id);
const csvCount=ids.size-legacyCount;
for(const tile of newManifest.tiles){
  for(const record of await json(gbif+'tiles/'+tile+'.json'))ids.add(String(record.gbifId));
}
const result=JSON.stringify({count:ids.size,legacy:legacyCount,csv:csvCount,gbif:ids.size-legacyCount-csvCount})+'\n';
if(process.argv.includes('--check')){
  if(await read(aggregate)!==result)throw Error('Historical map count is stale. Run node scripts/count-historical-map.mjs');
}else await writeFile(new URL(aggregate,root),result);
