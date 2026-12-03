import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeleteHandler} from '../supabase/functions/member-self-delete/handler.mjs';
import {removeAccountJournal} from '../journal.js';

function setup(overrides = {}) {
  const calls = [];
  const handler = createDeleteHandler({
    getUser: async token => token === 'active' ? {id:'alice',email:'alice@example.invalid'} : null,
    verifyPassword: async (_,password) => password === 'correct' ? {userId:'alice',token:'verified'} : null,
    revokeSessions: async token => calls.push(['revoke',token]),
    removeFiles: async id => calls.push(['files',id]),
    deleteUser: async id => calls.push(['delete',id]),
    ...overrides,
  });
  const post = (body,token='active') => handler(new Request('https://example.invalid/delete',{
    method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body),
  }));
  return {calls,post};
}

test('self-deletion reauthenticates, ignores target IDs and revokes before deleting', async () => {
  const {post,calls} = setup();
  assert.equal((await post({confirm:true,password:'correct',id:'bob'})).status,200);
  assert.deepEqual(calls,[['revoke','verified'],['files','alice'],['delete','alice']]);
});

test('missing confirmation, invalid credentials and a different reauthenticated user do not delete anything', async () => {
  const {post,calls} = setup();
  assert.equal((await post({confirm:true,password:'correct'},'expired')).status,401);
  assert.equal((await post({password:'correct'})).status,400);
  assert.equal((await post({confirm:true,password:'wrong'})).status,403);
  const mismatch = setup({verifyPassword:async () => ({userId:'bob',token:'different'})});
  assert.equal((await mismatch.post({confirm:true,password:'correct'})).status,403);
  assert.deepEqual([...calls,...mismatch.calls],[]);
});

test('Storage failure leaves the Auth account available for another confirmed attempt', async () => {
  const {post,calls} = setup({removeFiles:async () => { throw Error('Storage unavailable'); }});
  const response = await post({confirm:true,password:'correct'});
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:'deletion'});
  assert.deepEqual(calls,[['revoke','verified']]);
});

test('local deletion preserves other accounts and unmapped legacy backups', t => {
  const key = 'morelscout.journal.v1';
  const data = new Map([
    [key+'.account.alice','[]'],[key+'.account.bob','[]'],
    [key,JSON.stringify([{communityOwner:'alice'},{communityOwner:'bob'},{id:'unknown'}])],
  ]);
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    removeItem:key => data.delete(key),getItem:key => data.get(key),setItem:(key,value) => data.set(key,value),
  }});
  t.after(() => previous ? Object.defineProperty(globalThis,'localStorage',previous) : delete globalThis.localStorage);
  removeAccountJournal('alice');
  assert.equal(data.has(key+'.account.alice'),false);
  assert.equal(data.has(key+'.account.bob'),true);
  assert.deepEqual(JSON.parse(data.get(key)),[{communityOwner:'bob'},{id:'unknown'}]);
});
