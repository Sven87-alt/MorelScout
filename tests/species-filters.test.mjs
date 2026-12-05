import assert from 'node:assert/strict';
import test from 'node:test';
import {imagesFor} from '../image-catalog.js';
import {indicatorGroups, species, speciesForFilter} from '../species.js';

const ids = rows => rows.map(([, id]) => id).sort();

test('indicator tabs preserve the intended plant sets and companion trees', () => {
  assert.deepEqual(indicatorGroups,['limeIndicators','wetIndicators','seasonIndicators','blackIndicators','acidIndicators']);
  assert.deepEqual(ids(speciesForFilter('plants')),ids(species.filter(([category])=>category==='plants')));
  assert.deepEqual(ids(speciesForFilter('blackIndicators')),['butterbur','coltsfoot','foxglove']);
  assert.deepEqual(ids(speciesForFilter('acidIndicators')),['bilberry','heather','sheepSorrel','wavyHairGrass']);
  assert.ok(ids(speciesForFilter('wetIndicators')).includes('horsetail'));
  assert.ok(ids(speciesForFilter('limeIndicators')).includes('hepatica'));
  assert.ok(ids(speciesForFilter('trees')).includes('oak'));
  for(const group of indicatorGroups) assert.equal(new Set(ids(speciesForFilter(group))).size,speciesForFilter(group).length);
});

test('existing photos follow their plant profiles into the corresponding indicator tab', () => {
  for (const [group, expected] of [
    ['wetIndicators', ['horsetail']],
    ['blackIndicators', ['coltsfoot']],
    ['seasonIndicators', ['apple', 'dandelion', 'pear', 'sloe']],
  ]) {
    for (const id of expected) {
      const profile = speciesForFilter(group).find(([, name]) => name === id);
      assert.ok(profile && (imagesFor(id).length || profile[3].length), id);
    }
  }
});

test('all supplied photos are assigned to their confirmed plant profiles', () => {
  for (const [id, photoIds] of [
    ['coltsfoot', ['7090479', 'iT587qRNhq8']],
    ['apple', ['38856996', '37042424']],
    ['pear', ['32569114', '39486642']],
    ['sloe', ['9896754', '14042694']],
  ]) {
    const photos = imagesFor(id);
    for (const photoId of photoIds) {
      assert.equal(photos.filter(photo => photo.datei.includes(photoId)).length, 1, id + ': ' + photoId);
    }
  }
});
