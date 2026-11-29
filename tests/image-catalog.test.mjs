import {existsSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {imagesFor} from '../image-catalog.js';
import {packageImages} from '../package-images.js';
import {species} from '../species.js';

test('all 40 assignments have an album and the selected half-free morel comes first', () => {
  const data = JSON.parse(readFileSync(new URL('../bildzuordnung.json',import.meta.url),'utf8'));
  const ids = ['conifers','wildCherry','pear','apple','dandelion','poplar','birch','autumnCrocus',
    'anemone','celandine','ash','arum','ivy','wildGarlic','horsetail','falseMorel','blackMorel',
    'thimbleCap','halfFree','giantFalseMorel','lilyIllustration','budArchive'];
  const linked = ids.flatMap(id => imagesFor(id,data));
  assert.equal(data.length,40);
  assert.equal(new Set(linked.map(image => image.pfad)).size,40);
  assert.deepEqual(linked.map(image => image.pfad).sort(),data.map(image => image.pfad).sort());
  assert.equal(imagesFor('halfFree',data)[0].datei,'pexels-chris-f-38966-31937698.jpg');
});

test('the published package contains every assigned web copy', () => {
  const assignments = JSON.parse(readFileSync(new URL('../bildzuordnung.json',import.meta.url),'utf8'));
  assert.deepEqual(packageImages,assignments);
  for (const image of packageImages) assert.ok(existsSync(new URL('../'+image.pfad,import.meta.url)),image.pfad);
});

test('every gallery source has both responsive preview variants', () => {
  const originals = [...species.flatMap(([, , ,photos]) => photos.map(id => 'photos/'+id+'.jpg')),
    ...packageImages.map(image => image.pfad)];
  for (const source of originals) {
    const preview = source.replace(/\.(jpg|png)$/,'.webp');
    for (const width of [210,420]) {
      const file = readFileSync(new URL('../previews/v1/'+width+'/'+preview,import.meta.url));
      assert.equal(file.toString('ascii',8,12),'WEBP',preview);
    }
  }
});
