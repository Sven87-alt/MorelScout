import test from 'node:test';
import assert from 'node:assert/strict';
import {createContactHandler} from '../supabase/functions/contact-delivery/handler.mjs';

const origin='https://morel.example';
const body={name:'Änne',email:'anna@example.org',subject:'Frage',message:'Erste Zeile\nZweite Zeile',
  website:'',challenge:'synthetic',requestId:'bff40d66-2e96-4317-94cf-34c99964d472'};
const post=(values=body,site=origin)=>new Request('https://edge.example/',{
  method:'POST',headers:{Origin:site,'Content-Type':'application/json'},body:JSON.stringify(values),
});
function fixture(overrides={}) {
  const calls=[];
  const handler=createContactHandler({
    origins:[origin],siteKey:'site-key',sender:'MorelScout <service@example.org>',
    verifyChallenge:async()=>({success:true,action:'morelscout_contact',hostname:'morel.example'}),
    reserve:async email=>{calls.push(email);return true;},
    sendMail:async (mail,id)=>{calls.push({mail,id});return {id:'accepted'};},
    ...overrides,
  });
  return {handler,calls};
}
test('guest delivery uses a fixed recipient and sender, and a verified reply address',async ()=>{
  const {handler,calls}=fixture();
  const response=await handler(post());
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{accepted:true});
  assert.deepEqual(calls, ['anna@example.org',{id:body.requestId,mail:{
    from:'MorelScout <service@example.org>',to:['mail.sven87@gmx.de'],reply_to:'anna@example.org',
    subject:'MorelScout: Frage',text:'Änne\nanna@example.org\n\nErste Zeile\nZweite Zeile',
  }}]);
});
test('untrusted origins, honeypot, header controls and oversized payloads never reserve or send',async ()=>{
  const {handler,calls}=fixture();
  assert.equal((await handler(post(body,'https://foreign.example'))).status,403);
  for(const values of [{website:'bot'},{subject:'first\r\nBcc: other@example.org'},{message:'é'.repeat(25000)}]){
    assert.equal((await handler(post({...body,...values}))).status,400);
  }
  assert.deepEqual(calls,[]);
});
test('challenge, quota and mail provider failures never return acceptance',async ()=>{
  for(const [overrides,status] of [
    [{verifyChallenge:async()=>({success:true,action:'morelscout_contact',hostname:'foreign.example'})},403],
    [{reserve:async()=>false},429],
    [{sendMail:async()=>({})},503],
    [{sendMail:async()=>{throw Error('offline');}},503],
    [{sender:undefined},503],
  ]){
    const {handler}=fixture(overrides);
    const response=await handler(post());
    assert.equal(response.status,status);
    assert.equal((await response.json()).accepted,undefined);
  }
});
