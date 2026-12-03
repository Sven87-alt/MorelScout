import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import {createDeleteHandler} from './handler.mjs';

const url = Deno.env.get('SUPABASE_URL')!;
const auth = {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
const admin = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth});
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const morelScoutBuckets = new Set(['member-avatars','forum-photos','finding-evidence']);

async function removeFolder(bucket: ReturnType<typeof admin.storage.from>, prefix: string) {
  // Process the entire listing before deleting objects so offsets cannot skip files.
  const paths: string[] = [];
  for (let offset=0;;offset+=100) {
    const {data,error} = await bucket.list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
    if (error) throw error;
    for (const item of data) {
      const path = prefix+'/'+item.name;
      if (item.id === null) await removeFolder(bucket,path);
      else paths.push(path);
    }
    if (data.length < 100) break;
  }
  for (let offset=0;offset<paths.length;offset+=100) {
    const {error} = await bucket.remove(paths.slice(offset,offset+100));
    if (error) throw error;
  }
}

Deno.serve(createDeleteHandler({
  async getUser(token: string) {
    const {data,error} = await admin.auth.getUser(token);
    return error ? null : data.user;
  },
  async verifyPassword(email: string,password: string) {
    const client = createClient(url,publicKey,{auth});
    const {data,error} = await client.auth.signInWithPassword({email,password});
    return error || !data.session || !data.user ? null : {userId:data.user.id,token:data.session.access_token};
  },
  async revokeSessions(token: string) {
    const {error} = await admin.auth.admin.signOut(token,'global');
    if (error) throw error;
  },
  async removeFiles(userId: string) {
    const {data,error} = await admin.storage.listBuckets();
    if (error) throw error;
    for (const {id} of data) {
      if (morelScoutBuckets.has(id)) await removeFolder(admin.storage.from(id),userId);
    }
  },
  async deleteUser(userId: string) {
    const {error} = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;
  },
}));
