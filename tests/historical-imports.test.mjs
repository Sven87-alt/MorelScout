import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHistoricalCsv} from '../historical-finds.js';

test('historical imports retain attribution and deduplicate, while staged and invalid records stay off the map', () => {
  const csv = [
    'source,source_id,gbif_id,scientific_name,latitude,longitude,uncertainty_m,event_date,license,rights_holder,issues',
    'GBIF,valid,1,Morchella esculenta,49,8,50,2026-04-04,CC BY 4.0,"Author, Example",',
    'GBIF,mirror,1,Morchella esculenta,49.01,8,50,2026-04-04,CC0 1.0,,',
    'GBIF,duplicate,2,Morchella esculenta,49,8,50,2026-04-04,CC0 1.0,,',
    'GBIF,unknown,3,Morchella esculenta,49.02,8,-1,2026-04-04,CC0 1.0,,',
    'GBIF,missing,4,Morchella esculenta,,8,50,2026-04-04,CC0 1.0,,',
    'GBIF,invalid,5,Morchella esculenta,91,8,50,2026-04-04,CC0 1.0,,',
    'GBIF,country,6,Morchella esculenta,49,9,50,2026-04-04,CC0 1.0,,COUNTRY_COORDINATE_MISMATCH',
    'iNaturalist,staged,,Morchella esculenta,49,9,50,2026-04-04,CC0 1.0,,STAGING_ONLY',
    'GBIF,unattributed,7,Morchella esculenta,49,9,50,2026-04-04,CC BY 4.0,,',
  ].join('\r\n');
  const records = parseHistoricalCsv(csv);
  assert.deepEqual(records.map(record => [record.source_id,record.uncertainty]),[['valid',50],['unknown',null]]);
  assert.equal(records[0].rights_holder,'Author, Example');
});
