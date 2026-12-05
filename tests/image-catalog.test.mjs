import {existsSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {imagesFor} from '../image-catalog.js';
import {packageImages} from '../package-images.js';
import {species} from '../species.js';
import {illustratedProfilePhotos} from '../fungi-images.js';

test('all assignments have an album and the selected half-free morel comes first', () => {
  const data = JSON.parse(readFileSync(new URL('../bildzuordnung.json',import.meta.url),'utf8'));
  const ids = ['conifers','wildCherry','pear','apple','dandelion','poplar','birch','autumnCrocus',
    'anemone','celandine','ash','arum','ivy','wildGarlic','horsetail','falseMorel','blackMorel',
    'thimbleCap','halfFree','giantFalseMorel','lilyOfValley','sloe','coltsfoot'];
  const linked = ids.flatMap(id => imagesFor(id,data));
  assert.equal(new Set(linked.map(image => image.pfad)).size,data.length);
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

test('the lily illustration remains and the obsolete ash bud drawing is removed', () => {
  const lily = species.find(([,id]) => id === 'lilyOfValley');
  assert.deepEqual(lily.slice(0,3),['plants','lilyOfValley','Convallaria majalis']);
  assert.equal(imagesFor('lilyOfValley')[0].gruppe,'illustrationen/maigloeckchen');
  assert.ok(!imagesFor('ash').some(image => image.gruppe === 'archiv/knospenzeichnung'));
  assert.ok(!existsSync(new URL('../bilder/archiv/knospenzeichnung/leyahoeni-bud-5866633_1920.png',import.meta.url)));
});

test('each plant profile has practical fields in both languages and safety-critical entries have warnings', async () => {
  const [{default:de},{default:en}] = await Promise.all([import('../locales/de.js'),import('../locales/en.js')]);
  const plants = species.filter(([category]) => ['plants','trees','habitat'].includes(category));
  for (const catalog of [de,en]) {
    for (const [,id,scientific] of plants) {
      assert.ok(scientific,id);
      if (['alder','elm','oak'].includes(id)) {
        assert.ok(catalog['species.'+id+'.description'],id);
        continue;
      }
      for (const field of ['recognition','habitat','search']) {
        assert.ok(catalog['lexicon.'+id+'.'+field],id+' '+field);
      }
    }
    for (const id of ['wildGarlic','lilyOfValley','autumnCrocus','arum','celandine','ivy','anemone','horsetail']) {
      assert.ok(catalog['lexicon.'+id+'.warning'],id);
    }
  }
});

test('all eight mycological plates precede the existing, unchanged profile photographs', () => {
  const assignments = {
    giantFalseMorel:'giant-false-morel',falseMorel:'false-morel',veinedCup:'veined-cup',
    halfFree:'half-free-morel',thimbleConica:'verpa-conica',thimbleCap:'verpa-bohemica',
    yellowMorel:'yellow-morel',blackMorel:'black-morel',
  };
  for (const [id,name] of Object.entries(assignments)) {
    assert.ok(species.some(([,key])=>key===id));
    const previous = [{path:'first.jpg'},{path:'second.jpg'}];
    const [illustration,...rest] = illustratedProfilePhotos(id,previous);
    assert.deepEqual(rest,previous);
    assert.equal(illustration.illustration,true);
    assert.equal(illustration.path,'assets/mycology/'+name+'.webp');
    for (const path of [illustration.path,illustration.mobile]) {
      const file = readFileSync(new URL('../'+path,import.meta.url));
      assert.equal(file.toString('ascii',8,12),'WEBP',path);
    }
  }
  const previous = [{path:'unrelated.jpg'}];
  assert.strictEqual(illustratedProfilePhotos('stGeorgesMushroom',previous),previous);
});
