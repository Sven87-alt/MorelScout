import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {imagesFor} from '../image-catalog.js';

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
