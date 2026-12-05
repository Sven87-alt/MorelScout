import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function removeAccountFiles(db: ReturnType<typeof createClient>, id: string) {
 for (let batch = 0; batch < 250; batch++) {
  const {data, error} = await db.rpc('account_storage_cleanup_batch', {target:id});
  if (error) throw error;
  if (!data?.length) return;
  const buckets = new Map<string, string[]>();
  for (const {bucket_id, object_name} of data) {
   const names = buckets.get(bucket_id) ?? [];
   names.push(object_name);
   buckets.set(bucket_id, names);
  }
  for (const [bucket, names] of buckets) {
   const result = await db.storage.from(bucket).remove(names);
   if (result.error) throw result.error;
   if (!result.data?.length) throw Error('Storage cleanup did not remove objects');
  }
 }
 throw Error('Storage cleanup requires another attempt');
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'Method'},405);
 try{
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply({error:'Unauthorized'},401);
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);if(error||!user)return reply({error:'Unauthorized'},401);
 const caller=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:role,error:roleError}=await caller.from('forum_moderators').select('user_id').eq('user_id',user.id).maybeSingle();if(roleError){console.error('Role lookup',roleError);return reply({error:'Role lookup failed'},500);}if(!role)return reply({error:'Forbidden'},403);
 const body=await req.json();
 if(body.action==='list'){
 const page=Math.max(1,Math.min(10000,Number(body.page)||1));const {data,error}=await db.auth.admin.listUsers({page,perPage:100});if(error)throw error;
 const ids=data.users.map(u=>u.id);const profiles=ids.length?await db.from('member_profiles').select('user_id,username').in('user_id',ids):{data:[],error:null};const mods=ids.length?await db.from('forum_moderators').select('user_id').in('user_id',ids):{data:[],error:null};if(profiles.error||mods.error)throw Error('Lookup failed');
 return reply({users:data.users.map(u=>({id:u.id,name:profiles.data?.find(p=>p.user_id===u.id)?.username||'Profil ausstehend',created:u.created_at,confirmed:!!u.email_confirmed_at,banned:!!u.banned_until&&Date.parse(u.banned_until)>Date.now(),admin:mods.data?.some(m=>m.user_id===u.id)})),total:data.total,next:data.users.length===100});
 }
 const id=body.id;if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)||id===user.id)return reply({error:'Protected account'},400);
 const target=await db.from('forum_moderators').select('user_id').eq('user_id',id).maybeSingle();if(target.error||target.data)return reply({error:'Protected account'},403);
 if(body.action==='ban'||body.action==='unban'){const {error}=await db.auth.admin.updateUserById(id,{ban_duration:body.action==='ban'?'876000h':'none'});if(error)throw error;return reply({ok:true});}
 if(body.action==='delete'&&body.confirm===id){await removeAccountFiles(db,id);const {error}=await db.auth.admin.deleteUser(id);if(error)throw error;return reply({ok:true});}
 return reply({error:'Invalid action'},400);
 }catch(e){console.error(e);return reply({error:'Operation failed'},500);}
});