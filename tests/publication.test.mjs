import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {archivePhotos, publishedKnowledge, publishedSpecies} from '../publication.js';

test('beta excludes unreviewed identification and safety entries', () => {
  assert.deepEqual(publishedSpecies.map(([,id]) => id), [
    'ash','poplar','wildCherry','birch','fir','sloe','apple','pear','stoneFruit','dandelion',
  ]);
  assert.deepEqual(publishedKnowledge.map(([id]) => id), [
    'soil','weather','calendar','fieldHabitats','kraichgau2026','fieldSignals',
  ]);
});

test('all original photographs are retained in the gallery and precached', () => {
  const files = readdirSync(new URL('../photos/', import.meta.url)).filter(name => name.endsWith('.jpg')).sort();
  assert.deepEqual(archivePhotos.map(id => id + '.jpg').sort(), files);
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const photos of archivePhotos) assert.match(worker, new RegExp('\\b'+photos+'\\b'));
  assert.match(worker, /'\.\/publication\.js'/);
});
