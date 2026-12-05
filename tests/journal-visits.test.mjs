import test from 'node:test';
import assert from 'node:assert/strict';
import {filterJournalVisits, mergeEntries, readEntries, writeEntries} from '../journal.js';

test('unsuccessful visits without a species survive storage and share the archive filters', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable:true,
    value:{getItem:key=>storage.get(key)??null, setItem:(key,value)=>storage.set(key,value)},
  });
  const point = {lat:49, lon:8, visibility:'private'};
  try {
    const backup = {version:1, entries:[
      {...point,id:'found',kind:'Morchella',count:2,date:'2026-03-01'},
      {...point,id:'miss-new',kind:'',outcome:'none',count:0,date:'2026-03-22',notes:'No specimens'},
      {...point,id:'miss-legacy',kind:'Kein Fund',count:0,date:'2025-03-02'},
      {...point,id:'unknown',kind:'',count:0,date:'2026-04-02'},
    ]};
    writeEntries('journal-test', mergeEntries([], backup));
    const entries = readEntries('journal-test');
    const {finds,unsuccessful} = filterJournalVisits(entries);
    assert.deepEqual(finds.map(({id})=>id), ['found']);
    assert.deepEqual(unsuccessful.map(({id})=>id), ['miss-new','miss-legacy']);
    assert.deepEqual(unsuccessful.map(({count,visibility})=>[count,visibility]), [[0,'private'],[0,'private']]);
    assert.equal(unsuccessful[0].kind, '');
    assert.equal(unsuccessful[0].notes, 'No specimens');
    assert.deepEqual(filterJournalVisits(entries,{year:'2026',month:'03'}), {finds,unsuccessful:unsuccessful.slice(0,1)});
    assert.deepEqual(filterJournalVisits(entries,{kind:'Morchella'}), {finds,unsuccessful:[]});
    assert.deepEqual(filterJournalVisits(entries,{month:'04'}), {finds:[],unsuccessful:[]});
  } finally {
    if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  }
});
