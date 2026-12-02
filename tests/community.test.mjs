import assert from 'node:assert/strict';
import test from 'node:test';
import {cellCenter, communityBounds, communityCell, reportReference, speciesForName} from '../community.js';

test('publication sends only integer grid cells, including at coordinate limits', () => {
  assert.deepEqual(communityCell(49.123456,8.847321), {grid_lat:491,grid_lon:88});
  assert.deepEqual(communityCell(-12.345,-78.942), {grid_lat:-124,grid_lon:-790});
  assert.deepEqual(communityCell(90,180), {grid_lat:899,grid_lon:1799});
  assert.deepEqual(cellCenter(491,88),[49.15,8.85]);
  assert.throws(() => communityCell(91,8),RangeError);
});

test('viewport requests disclose only coarse cells and handle longitude wrap', () => {
  const bounds = {getSouth:()=>1.12345,getNorth:()=>2.23456,getWest:()=>179.51,getEast:()=>181.29};
  assert.deepEqual(communityBounds(bounds),{min_lat:11,max_lat:22,min_lon:1795,max_lon:-1788});
});

test('the same legacy journal ID has unrelated references in two accounts', async () => {
  const reference = await reportReference('legacy-id','account-a');
  assert.match(reference,/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/);
  assert.equal(await reportReference('legacy-id','account-a'),reference);
  assert.notEqual(await reportReference('legacy-id','account-b'),reference);
  assert.equal(speciesForName(' Morchella semilibera '),'halfFree');
  assert.equal(speciesForName('Some custom entry'),undefined);
});


test('public analytics use only deduplicated coarse morel cells, groups and years', async () => {
  const {summarizePublicFinds} = await import('../community.js');
  const row = {cell_lat:491,cell_lon:88,species_code:'yellow',region:'2026'};
  assert.deepEqual(summarizePublicFinds([
    {...row,owner:'never included',notes:'private',latitude:49.1521},
    row,
    {...row,species_code:'black'},
    {...row,region:'2025'},
    {...row,region:'2026-03-19'},
    {...row,species_code:'habitat'},
    {...row,cell_lat:510},
  ],[49.15,8.85],5), {years:[['2026',2],['2025',1]],limited:false});
  assert.equal(summarizePublicFinds(Array(200).fill(row),[49.15,8.85],5).limited,true);
});
