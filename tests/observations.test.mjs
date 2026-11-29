import test from 'node:test';
import assert from 'node:assert/strict';
import {readEntries, mergeEntries} from '../journal.js';
import {observationData, rainHistory, seasonPhase, summarizeVisits, terrainFromSamples, visitOutcome} from '../observations.js';
import {availableLanguages, selectLanguage} from '../i18n.js';
import de from '../locales/de.js';
import en from '../locales/en.js';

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
  const stored = new Map([['mr03',JSON.stringify([{id:'legacy',lat:49,lon:8,count:2,kind:'Morchella',notes:'private note'}])]]);
  const existing = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key => stored.get(key) ?? null,
    setItem:(key,value) => stored.set(key,value),
  }});
  try {
    const [legacy] = readEntries();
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

test('complete catalogs share keys and placeholders; unfinished languages stay hidden', () => {
  assert.deepEqual(Object.keys(de).sort(),Object.keys(en).sort());
  for (const key of Object.keys(de)) {
    assert.ok(de[key].trim() && en[key].trim(),key);
    const tokens = value => [...value.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();
    assert.deepEqual(tokens(de[key]),tokens(en[key]),key);
  }
  assert.deepEqual(availableLanguages,['de','en']);
  assert.equal(selectLanguage('auto',['fr-FR','en-US']),'en');
});
