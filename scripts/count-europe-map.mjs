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
const european=new Set('AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM SJ UA VA XK'.split(' '));
function inEurope(country,lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon))return false;
  if(european.has(country))return lat>=34&&lat<=83&&lon>=-32&&lon<=42;
  if(country==='RU')return lat>=44&&lat<=83&&lon<=59&&lon>=19;
  if(country==='TR')return lat>=40.5&&lat<=42.2&&lon>=26&&lon<=29;
  return false;
}
const ids=new Set();
for(const {file} of Object.values(oldManifest.tiles)){
  for(const record of await json(legacy+file)){
    if(isUsableLegacyRecord(record,oldManifest))ids.add(String(record.gbifId));
  }
}
const legacyCount=ids.size;
for(const record of parseHistoricalCsv(csv))if(inEurope(record.country,record.lat,record.lon))ids.add(record.id);
const csvCount=ids.size-legacyCount;
for(const tile of newManifest.tiles){
  for(const record of await json(gbif+'tiles/'+tile+'.json'))if(inEurope(record.countryCode,Number(record.region?.[0]??record.decimalLatitude),Number(record.region?.[1]??record.decimalLongitude)))ids.add(String(record.gbifId));
}
const result=JSON.stringify({count:ids.size,legacy:legacyCount,csv:csvCount,gbif:ids.size-legacyCount-csvCount})+'\n';
if(process.argv.includes('--check')){
  if(await read(aggregate)!==result)throw Error('Historical map count is stale. Run node scripts/count-historical-map.mjs');
}else await writeFile(new URL(aggregate,root),result);
