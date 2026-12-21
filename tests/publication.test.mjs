import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {chapters, phenologyPhases, references} from '../knowledge.js';
import {species} from '../species.js';
import {normalizeLocation} from '../location-state.js';
import de from '../locales/de.js';
import en from '../locales/en.js';

test('published photo assignments and all original images are retained', () => {
  const assignments = Object.fromEntries(species.filter(([, , ,photos]) => photos.length).map(([,id,,photos]) => [id,photos]));
  assert.deepEqual(assignments, {
    yellowMorel:[1771,1778,1753,1926], blackMorel:[1777],
    veinedCup:[1780,2343], wildGarlic:[1746], primrose:[2321], orchid:[1823,1824],
    wildCherry:[2148],
  });
  const files = readdirSync(new URL('../photos/', import.meta.url)).filter(name => name.endsWith('.jpg')).sort();
  // Editorially removed gallery photos remain archived as original files.
  const removed = [1773,1822,2015,1747,1781];
  for (const id of removed) assert.ok(!Object.values(assignments).flat().includes(id));
  const originals = [...Object.values(assignments).flat(),...removed,1754,1775,2219,2328];
  assert.deepEqual(originals.map(id => id+'.jpg').sort(),files);
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const photo of originals) assert.match(worker,new RegExp('\\b'+photo+'\\b'));
});

test('all chapters have both languages and valid source references', () => {
  assert.equal(chapters.length,12);
  for (const [id, count, sources] of chapters) {
    for (const messages of [de,en]) {
      assert.ok(messages['knowledge.'+id+'.title']);
      for (let i=1;i<=count;i++) assert.ok(messages['knowledge.'+id+'.p'+i]);
    }
    for (const source of sources) assert.equal(new URL(references[source][3]).protocol,'https:');
  }
});

test('the chronological phenology guide has localized phases and unique existing images', () => {
  assert.deepEqual(phenologyPhases.map(phase => phase.id),['hazel','springFlowers','stoneFruit','peak','late','regional']);
  const images = new Set();
  for (const {id,paragraphs,cues,photos = []} of phenologyPhases) {
    const key = 'knowledge.phenology.'+id;
    const fields = ['title',...Array.from({length:paragraphs},(_,i) => 'p'+(i+1)),...(cues ? ['cues',...cues] : [])];
    for (const messages of [de,en]) {
      for (const field of fields) assert.ok(messages[key+'.'+field],key+'.'+field);
      for (const [caption] of photos) assert.ok(messages['knowledge.phenology.photo.'+caption],caption);
    }
    for (const [,path] of photos) {
      assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
      assert.ok(!images.has(path),path);
      images.add(path);
    }
  }
});

test('location keeps a selected search point distinct from the viewport and GPS origin', () => {
  const area = {point:[51.86,13.96],center:[51.87,13.97],label:'Lübbenau',radius:50,zoom:14,source:'manual'};
  assert.deepEqual(normalizeLocation(area),area);
  assert.equal(normalizeLocation({...area, source:'gps'}).source,'gps');
  assert.deepEqual(normalizeLocation({...area,center:[Infinity,0]}).center,area.point);
  assert.equal(normalizeLocation({...area,radius:100}).radius,5);
  assert.equal(normalizeLocation({point:[91,0]}).source,'manual');
});

test('the 0.8.2 beta uses consistent version labels and a distinct offline cache', () => {
  const name = 'MorelScout 0.8.2 Beta';
  const file = path => readFileSync(new URL('../'+path,import.meta.url), 'utf8');
  assert.ok(file('index.html').includes('<title>'+name+'</title>'));
  assert.ok(file('index.html').includes('<small>0.8.2 Beta</small>'));
  for (const path of ['manifest.json','manifest.webmanifest']) {
    const manifest = JSON.parse(file(path));
    assert.equal(manifest.name,name);
    assert.equal(manifest.short_name,'MorelScout');
    assert.equal(manifest.start_url,'./');
  }
  for (const language of ['de','en','fr','nl','pl','cs','da','it','sk','tr']) {
    assert.ok(file('locales/'+language+'.js').includes('"footer.notice": "'+name+'"'));
  }
  const shell = file('sw.js').match(/const cacheName = '(morelscout-shell-\d+\.\d+\.\d+-beta\.\d+)'/);
  assert.ok(shell, 'Service worker must declare a versioned shell cache');
  assert.ok(file('index.html').includes('<meta name="morelscout-shell" content="'+shell[1]+'">'), 'HTML and service worker shell versions must match');
});
