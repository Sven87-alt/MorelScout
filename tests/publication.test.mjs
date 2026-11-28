import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {chapters, references, tables} from '../knowledge.js';
import {species} from '../species.js';
import {normalizeLocation} from '../location-state.js';
import de from '../locales/de.js';
import en from '../locales/en.js';

test('0.4 photo assignments and all original images are retained', () => {
  const assignments = Object.fromEntries(species.filter(([, , ,photos]) => photos.length).map(([,id,,photos]) => [id,photos]));
  assert.deepEqual(assignments, {
    yellowMorel:[1771,1773,1778,1753,1754,1926,1822], blackMorel:[1777,2015],
    cupFungi:[1747,1780,1781,2343], wildGarlic:[1746], primrose:[2321], orchid:[1823,1824],
    cherryBlossom:[2148], finds:[1775,2219,2328],
  });
  const files = readdirSync(new URL('../photos/', import.meta.url)).filter(name => name.endsWith('.jpg')).sort();
  assert.deepEqual(Object.values(assignments).flat().map(id => id+'.jpg').sort(),files);
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const photo of Object.values(assignments).flat()) assert.match(worker,new RegExp('\\b'+photo+'\\b'));
});

test('all eleven chapters have both languages and valid source references', () => {
  assert.equal(chapters.length,11);
  for (const [id, count, sources, table] of chapters) {
    for (const messages of [de,en]) {
      assert.ok(messages['knowledge.'+id+'.title']);
      for (let i=1;i<=count;i++) assert.ok(messages['knowledge.'+id+'.p'+i]);
      if (table) for (const row of tables[table]) {
        for (const field of ['key','value']) assert.ok(messages['editor.table.'+table+'.'+row+'.'+field]);
      }
    }
    for (const source of sources) assert.equal(new URL(references[source][3]).protocol,'https:');
  }
});

test('location keeps a selected search point distinct from the viewport and GPS origin', () => {
  const area = {point:[51.86,13.96],center:[51.87,13.97],label:'Lübbenau',radius:18,zoom:14,source:'manual'};
  assert.deepEqual(normalizeLocation(area),area);
  assert.equal(normalizeLocation({...area, source:'gps'}).source,'gps');
  assert.deepEqual(normalizeLocation({...area,center:[Infinity,0]}).center,area.point);
  assert.equal(normalizeLocation({...area,radius:100}).radius,10);
  assert.equal(normalizeLocation({point:[91,0]}).source,'manual');
});
