import test from 'node:test';
import assert from 'node:assert/strict';
import {journalDeletions, mergeJournalSync, readEntries, rememberJournalDeletions, writeEntries} from '../journal.js';

test('a remote tombstone takes precedence over a stale pending edit',()=>{
 const pending={removed:{entry_id:'removed',payload:{id:'removed'},deleted:false},fresh:{entry_id:'fresh',payload:{id:'fresh'},deleted:false}};
 const remote=[{entry_id:'removed',deleted:true,payload:null},{entry_id:'kept',deleted:false,payload:{id:'kept'}}];
 assert.deepEqual(mergeJournalSync(remote,pending,new Set(['removed'])),[{id:'kept'},{id:'fresh'}]);
});

test('a previously observed deletion survives restart and hides a stale local backup',()=>{
 const stored=new Map();
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)}});
 try {
  const item={id:'deleted',kind:'Morchella',lat:49,lon:8,date:'2026-03-20'};
  writeEntries('test-account',[item]);
  rememberJournalDeletions('test-account',['deleted']);
  writeEntries('test-account',[item]);
  assert.deepEqual(readEntries('test-account'),[]);
  assert.deepEqual([...journalDeletions('test-account')],['deleted']);
  assert.deepEqual([...journalDeletions('different-account')],[]);
 } finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else delete globalThis.localStorage;
 }
});
