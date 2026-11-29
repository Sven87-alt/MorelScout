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
    'thimbleCap','halfFree','giantFalseMorel','lilyOfValley'];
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

test('the lily illustration and bud drawing belong to plant profiles while all originals remain', () => {
  const lily = species.find(([,id]) => id === 'lilyOfValley');
  assert.deepEqual(lily.slice(0,3),['habitat','lilyOfValley','Convallaria majalis']);
  assert.equal(imagesFor('lilyOfValley')[0].gruppe,'illustrationen/maigloeckchen');
  assert.ok(imagesFor('ash').some(image => image.gruppe === 'archiv/knospenzeichnung'));
  assert.deepEqual(species.filter(([category]) => category === 'gallery').map(([,id]) => id),['finds']);
  assert.equal(species.flatMap(([, , ,photos]) => photos).length,21);
});

test('each plant profile has practical fields in both languages and safety-critical entries have warnings', async () => {
  const [{default:de},{default:en}] = await Promise.all([import('../locales/de.js'),import('../locales/en.js')]);
  const plants = species.filter(([category]) => ['plants','trees','habitat'].includes(category));
  for (const catalog of [de,en]) {
    for (const [,id,scientific] of plants) {
      assert.ok(scientific,id);
      for (const field of ['recognition','habitat','search']) {
        assert.ok(catalog['lexicon.'+id+'.'+field],id+' '+field);
      }
    }
    for (const id of ['wildGarlic','lilyOfValley','autumnCrocus','arum','celandine','ivy','anemone','horsetail']) {
      assert.ok(catalog['lexicon.'+id+'.warning'],id);
    }
  }
});
