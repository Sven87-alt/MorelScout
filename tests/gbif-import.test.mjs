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
