import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [cli='supabase',edgeUrl] = process.argv.slice(2);
const env = Object.fromEntries([...execFileSync(cli,['status','-o','env'],{encoding:'utf8'}).matchAll(/^([A-Z_]+)="([^"]*)"$/gm)].map(([,key,value])=>[key,value]));
const endpoint = new URL(env.API_URL);
const edgeEndpoint = new URL(edgeUrl ?? endpoint);
assert.equal(endpoint.hostname,'127.0.0.1');
assert.equal(edgeEndpoint.hostname,'127.0.0.1');
assert.ok(env.ANON_KEY && env.SERVICE_ROLE_KEY);
async function request(path,{key=env.ANON_KEY,token=key,method='GET',body}={}) {
  const blob=body instanceof Uint8Array;
  return fetch(new URL(path,path.startsWith('/functions/') ? edgeEndpoint : endpoint),{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':blob?'image/jpeg':'application/json'},body:blob?body:body===undefined?undefined:JSON.stringify(body)});
}
const admin = (path,options) => request(path,{...options,key:env.SERVICE_ROLE_KEY});
async function checked(response) {
  assert.ok(response.ok,response.status+' '+await response.clone().text());
  return response;
}
const created = new Set();
const password = 'Synthetic!Trial42a';
async function user(name) {
  const email=name+'-'+crypto.randomUUID()+'@example.invalid';
  const account=await (await checked(await admin('/auth/v1/admin/users',{method:'POST',body:{email,password,email_confirm:true}}))).json();
  created.add(account.id);
  const auth=await (await checked(await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}))).json();
  await checked(await request('/rest/v1/member_profiles',{method:'POST',token:auth.access_token,body:{user_id:account.id,username:name,avatar:'morel'}}));
  return {id:account.id,token:auth.access_token,refresh:auth.refresh_token};
}
try {
  const a=await user('Alice47'), b=await user('Bob47');
  const path = id => '/storage/v1/object/member-avatars/'+id+'/avatar.jpg';
  for(const account of [a,b])await checked(await request(path(account.id),{method:'POST',token:account.token,body:new Uint8Array([255,216,255,217])}));
  const deletion = (body,token=a.token) => request('/functions/v1/member-self-delete',{method:'POST',token,body});
  assert.equal((await deletion({confirm:true,password:'wrong-password'})).status,403);
  const ref = crypto.randomUUID();
  await checked(await request('/rest/v1/rpc/publish_community_report',{method:'POST',token:a.token,body:{report_ref:ref,species_id:'yellow',grid_lat:491,grid_lon:88,find_date:'2025-03-19'}}));
  await checked(await deletion({confirm:true,password,id:b.id}));
  created.delete(a.id);
  assert.equal((await admin('/auth/v1/admin/users/'+a.id)).status,404);
  assert.ok(!(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:a.refresh}})).ok);
  assert.ok(!(await admin(path(a.id))).ok);
  await checked(await admin('/auth/v1/admin/users/'+b.id));
  await checked(await admin(path(b.id)));
  const feed = await (await checked(await request('/rest/v1/rpc/community_feed',{method:'POST',body:{min_lat:490,max_lat:492,min_lon:87,max_lon:89}}))).json();
  assert.ok(feed.some(row=>row.species_code==='yellow'&&row.region==='2025'&&!('owner' in row)));
  console.log('Isolated Supabase Auth, Edge and Storage acceptance passed');
} finally {
  for(const id of created) {
    await checked(await admin('/storage/v1/object/member-avatars',{method:'DELETE',body:{prefixes:[id+'/avatar.jpg']}}));
    await admin('/auth/v1/admin/users/'+id,{method:'DELETE'});
  }
}
