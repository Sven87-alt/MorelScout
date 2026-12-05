import test from 'node:test';
import assert from 'node:assert/strict';
import {readEntries, writeEntries, mergeEntries} from '../journal.js';
import {observationData, rainHistory, seasonPhase, summarizeVisits, terrainFromSamples, visitOutcome} from '../observations.js';
import {availableLanguages, currentLanguage, languages, loadLanguageCatalog, selectLanguage} from '../i18n.js';
import de from '../locales/de.js';

const point = [49, 8];
const record = (event, date, extra = {}) => ({
  date, lat:point[0], lon:point[1], observation:{region:'kraichgau',event}, ...extra,
});

test('season is regional, local, fresh and independent of display language', () => {
  const pear = record('pearBloom','2026-04-10');
  assert.equal(seasonPhase([pear],'kraichgau','2026-04-12',point,2).phase,'late');
  assert.equal(seasonPhase([pear],'other','2026-04-12',point,2).reason,'region');
  assert.equal(seasonPhase([pear],'kraichgau','2026-04-12',[50,8],2).reason,'missing');
  assert.equal(seasonPhase([pear],'kraichgau','2026-04-09',point,2).reason,'missing');
  assert.equal(seasonPhase([pear],'kraichgau','2026-05-02',point,2).reason,'stale');
  const apple = record('appleEnd','2026-04-10');
  assert.equal(seasonPhase([pear,apple],'kraichgau','2026-04-12',point,2).reason,'conflict');
  assert.equal(seasonPhase([record('pearBloom','2026-02-30')],'kraichgau','2026-04-12',point,2).reason,'missing');
});

test('visits distinguish no find, unvisited, uncertain and partial results', () => {
  const entries = ['found','none','partial','uncertain','unvisited'].map(outcome => record('', '2026-04-10', {outcome}));
  entries.push(record('', '2025-04-10', {outcome:'none',lat:50}));
  const {counts, years} = summarizeVisits(entries,point,2);
  assert.deepEqual(counts, {found:1,none:1,partial:1,uncertain:1,unvisited:1});
  assert.deepEqual(years, {'2026':counts});
  assert.equal(visitOutcome({count:0, kind:'Kein Fund'}),'none');
  assert.equal(visitOutcome({count:0}),'uncertain');
});

test('slope has the downhill aspect and marks unresolved terrain', () => {
  assert.deepEqual(terrainFromSamples([150,160,140,150,150],100), {elevation:150,slope:Math.atan(.1)*180/Math.PI,aspect:180});
  assert.equal(terrainFromSamples([150,150,150,160,140],100).aspect,270);
  assert.equal(terrainFromSamples([150,150,150,150,150],100).aspect,null);
  assert.equal(terrainFromSamples([150,null,150,150,150],100),null);
});

test('rain aggregates only complete series', () => {
  assert.deepEqual(rainHistory([1,2,3], [1,3,7]), [
    {days:1,total:3},{days:3,total:6},{days:7,total:null},
  ]);
  assert.equal(rainHistory([1,null,3],[3])[0].total,null);
});

test('local storage and backup preserve legacy data and validate observation fields', () => {
  const stored = new Map([['mr03',JSON.stringify([{id:'legacy',lat:49,lon:8,count:2,kind:'Morchella',notes:'private note',communityOwner:'alice'}])]]);
  const existing = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key => stored.get(key) ?? null,
    setItem:(key,value) => stored.set(key,value),
  }});
  try {
    assert.throws(() => readEntries(), /requires an account/);
    assert.deepEqual(readEntries('bob'), []);
    const [legacy] = readEntries('alice');
    writeEntries('bob', [{...legacy,id:'bobs',communityOwner:undefined,notes:'Bob only'}]);
    assert.equal(readEntries('bob')[0].notes,'Bob only');
    assert.equal(readEntries('alice')[0].notes,'private note');
    writeEntries('alice', []);
    assert.deepEqual(readEntries('alice'), []);
    const [result] = mergeEntries([legacy],{version:1,entries:[{
      ...legacy, outcome:'none', count:0, kind:'', observation:{region:'kraichgau',event:'pearBloom', gpsAccuracy:0, disturbedPercent:101},
    }]});
    assert.equal(result.notes,'private note');
    assert.equal(result.visibility,'private');
    assert.equal(result.outcome,'none');
    assert.deepEqual(result.observation,{region:'kraichgau',event:'pearBloom',gpsAccuracy:0});
    assert.equal(JSON.parse(stored.get('mr03'))[0].kind,'Morchella');
    assert.deepEqual(observationData({time:'27:00',elevation:-4,gpsAccuracy:-1}),{elevation:-4});
  } finally {
    if (existing) Object.defineProperty(globalThis,'localStorage',existing);
    else delete globalThis.localStorage;
  }
});

test('all supported catalogs have the required messages and keep their placeholders', async () => {
  const tokens = value => [...value.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();
  for (const code of Object.keys(languages)) {
    const messages = await loadLanguageCatalog(code);
    for (const [key,original] of Object.entries(de)) {
      assert.ok(messages[key]?.trim(),code+' '+key);
      assert.deepEqual(tokens(messages[key]),tokens(original),code+' '+key);
    }
    for (const [key,value] of Object.entries(messages)) {
      if (code === 'tr' && key.startsWith('tr.')) {
        assert.ok(value.trim(),code+' '+key);
      } else if (!Object.hasOwn(de,key)) {
        const basePlural = key.replace(/\.(few|many)$/,'.other');
        assert.ok(Object.hasOwn(de,basePlural),code+' '+key);
        assert.deepEqual(tokens(value),tokens(de[basePlural]),code+' '+key);
      }
    }
  }
});

test('device language follows browser preference order and manual selection wins', () => {
  assert.deepEqual(availableLanguages,['de','en','fr','nl','pl','cs','da','it','tr','sk']);
  for (const [tag, code] of [
    ['fr-BE','fr'], ['fr-CH','fr'], ['nl-NL','nl'], ['nl-BE','nl'],
    ['pl-PL','pl'], ['cs_CZ','cs'], ['it-CH','it'], ['sk-SK','sk'], ['da-DK','da'], ['de-AT','de'], ['en-US','en'], ['tr','tr'], ['tr-TR','tr']
  ]) {
    assert.equal(selectLanguage('auto',['ja-JP',tag,'en-US']),code,tag);
  }
  assert.equal(selectLanguage('cs',['fr-FR']),'cs');
  assert.equal(selectLanguage('tr',['en-GB']),'tr');
  assert.equal(selectLanguage('en',['tr-TR']),'en');
  assert.equal(selectLanguage('auto',['ja-JP']),'de');
  assert.equal(selectLanguage('invalid',['da-DK']),'da');
});

test('device language can be read again after a standalone app resumes', () => {
  const browser = {languages: ['fr-BE'], language: 'fr-BE'};
  assert.equal(currentLanguage(browser, 'auto'), 'fr');
  browser.languages = ['ja-JP', 'da-DK'];
  browser.language = 'ja-JP';
  assert.equal(currentLanguage(browser, 'auto'), 'da');
  assert.equal(currentLanguage(browser, 'en'), 'en');
  assert.equal(currentLanguage({languages: [], language: 'cs-CZ'}, 'auto'), 'cs');
  assert.equal(currentLanguage({languages: ['ja-JP'], language: 'pl-PL'}, 'auto'), 'pl');
});
