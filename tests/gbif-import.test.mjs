import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {gbifForecastCounts} from '../historical-data/gbif-0027699/forecast.js';

const root = new URL('../historical-data/gbif-0027699/',import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path,root),'utf8'));

test('shipped GBIF tiles preserve provenance, protect imprecise sites and separate lorchels',async () => {
  const {tiles,lorchels,count,lorchelCount} = await read('manifest.json');
  const ids = new Set(), originals = new Set();
  for (const [directory,keys,expected] of [['tiles',tiles,count],['lorchels',lorchels,lorchelCount]]) {
    let total = 0;
    for (const key of keys) {
      for (const row of await read(directory+'/'+key+'.json')) {
        assert.equal(row.group==='lorchel',directory==='lorchels');
        assert.match(row.gbifId,/^\d+$/);
        assert.match(row.originalId,/^https?:\/\/(?:www\.)?inaturalist\.org\/observations\/\d+\/?$/);
        assert.match(row.sourceUrl,/^https:\/\/www\.inaturalist\.org\/observations\/\d+$/);
        assert.match(row.eventDate,/^\d{4}-\d{2}-\d{2}/);
        assert.match(row.countryCode,/^[A-Z]{2}$/);
        assert.ok(row.species && row.datasetKey && row.citation);
        assert.ok(!ids.has(row.gbifId) && !originals.has(row.originalId));
        ids.add(row.gbifId);
        originals.add(row.originalId);
        assert.ok(['CC0_1_0','CC_BY_4_0'].includes(row.license));
        if (row.license==='CC_BY_4_0') assert.ok(row.attribution.rightsHolder || row.attribution.recordedBy);
        const u = row.coordinateUncertaintyInMeters;
        if (row.region) {
          assert.ok(!('decimalLatitude' in row) && !('decimalLongitude' in row));
          assert.ok(u===null || u>2000);
          assert.ok(row.region[2]>=40000 && row.region[2]>=(u??0));
        } else {
          assert.ok(u>0 && u<=2000 && u>=row.originalUncertaintyInMeters);
          assert.ok(Math.abs(Number(row.decimalLatitude))<=90 && Math.abs(Number(row.decimalLongitude))<=180);
        }
        const [lat,lon] = row.region || [row.decimalLatitude,row.decimalLongitude];
        assert.equal(key,Math.floor(lon/5)+'_'+Math.floor(lat/5));
        total++;
      }
    }
    assert.equal(total,expected);
  }
});

test('the imported forecast evidence has only the existing regional bins and target groups',() => {
  assert.equal(Object.keys(gbifForecastCounts).length,6);
  for (const region of Object.values(gbifForecastCounts)) {
    assert.deepEqual(Object.keys(region).sort(),['black','yellow']);
    for (const counts of Object.values(region)) {
      assert.equal(counts.length,17);
      assert.ok(counts.every(count => Number.isInteger(count) && count>=0));
    }
  }
});

test('the published import reconciles exclusions and regional versus point records', async () => {
  const report = JSON.parse(await readFile(new URL('../docs/gbif-import/Pruefbericht.json',import.meta.url),'utf8'));
  const {counts} = report;
  const excluded = Object.entries(counts).filter(([name]) => name.startsWith('excluded'))
    .reduce((sum,[,count]) => sum+count,0);
  assert.equal(excluded,34912);
  assert.equal(counts.targetRecords,excluded+counts.duplicateArchive+counts.duplicateExisting+counts.newMorels+counts.newLorchels);
  const manifest = await read('manifest.json');
  const morels = (await Promise.all(manifest.tiles.map(key => read('tiles/'+key+'.json')))).flat();
  assert.equal(morels.filter(row=>row.region).length,621);
  assert.equal(morels.filter(row=>!row.region).length,1304);
});

test('new GBIF and original observation IDs are absent from existing public catalogs', async () => {
  const {readdir} = await import('node:fs/promises');
  const {parseHistoricalCsv} = await import('../historical-finds.js');
  const oldTiles = new URL('../morel-occurrences-deutschland/tiles/',import.meta.url);
  const oldRows = (await Promise.all((await readdir(oldTiles)).filter(file=>file.endsWith('.json'))
    .map(async file=>JSON.parse(await readFile(new URL(file,oldTiles),'utf8'))))).flat();
  const csv = await readFile(new URL('../historical-data/morelscout_historical_occurrences.csv',import.meta.url),'utf8');
  const csvRows = parseHistoricalCsv(csv);
  const ids = new Set([...oldRows.map(row=>String(row.gbifId)),...csvRows.map(row=>String(row.id))]);
  const observations = new Set([...oldRows.map(row=>row.occurrenceID ?? row.occurrenceId),...csvRows.map(row=>row.source_id)]
    .flatMap(id=>String(id).match(/inaturalist\.org\/observations\/(\d+)/)?.[1] ?? []));
  const manifest = await read('manifest.json');
  for (const [directory,keys] of [['tiles',manifest.tiles],['lorchels',manifest.lorchels]]) {
    for (const key of keys) {
      for (const row of await read(directory+'/'+key+'.json')) {
        assert.ok(!ids.has(row.gbifId));
        assert.ok(!observations.has(row.sourceUrl.split('/').at(-1)));
      }
    }
  }
});
