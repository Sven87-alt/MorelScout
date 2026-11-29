import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {rateCatalogArea} from '../habitat.js';
import {searchHabitatCatalog} from '../habitat-catalog.js';

const folder = resolve(process.argv[2] ?? 'habitat-data-brandenburg');
const url = 'https://local.invalid/brandenburg/manifest.json';
const data = new Map();
globalThis.fetch = async address => {
  const source = new URL(address);
  assert.equal(source.origin,'https://local.invalid');
  const file = source.pathname.slice('/brandenburg/'.length);
  if (!data.has(file)) data.set(file,await readFile(resolve(folder,file),'utf8'));
  return new Response(data.get(file));
};

for (const [name,point] of Object.entries({
  'Lübbenau':[51.86,13.96],
  'Spreewald (Burg)':[51.834,14.148],
  'Schlepzig':[52.0278,13.8976],
  'Spree bei Lübben':[51.9418,13.8996],
  'Oder bei Frankfurt':[52.344,14.557],
  'Oderbruch (Letschin)':[52.645,14.36],
  'Werder (Havel)':[52.38,12.94],
})) {
  for (const radius of [5,10,25]) {
    const result = await searchHabitatCatalog(url,point,radius,{allowPartial:true});
    const counts = {};
    const bySource = {};
    const officialVisible = {allConditional:0,allGood:0,yellowConditional:0,halfFreeConditional:0,blackConditional:0};
    for (const record of result?.records ?? []) {
      counts[record.kind] = (counts[record.kind] ?? 0)+1;
      const source = record.source.attribution;
      bySource[source] ??= {};
      bySource[source][record.kind] = (bySource[source][record.kind] ?? 0)+1;
      if (record.kind !== 'floodplain') continue;
      const {ratings} = rateCatalogArea(record,point);
      const best = Math.max(...Object.values(ratings).map(rating => rating.index));
      officialVisible.allConditional += Number(best >= 1);
      officialVisible.allGood += Number(best >= 3);
      officialVisible.yellowConditional += Number(ratings.yellow.index >= 1);
      officialVisible.halfFreeConditional += Number(ratings.halfFree.index >= 1);
      officialVisible.blackConditional += Number(ratings.black.index >= 1);
    }
    console.log(JSON.stringify({name,radius,coverage:result ? (result.partial ? 'teilweise' : 'voll') : 'keine',
      counts,bySource,officialVisible}));
  }
}
