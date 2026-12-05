import {createClient} from 'npm:@supabase/supabase-js@2.95.0';

Deno.serve(async request => {
  const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null,{status:405,headers});
  const params = new URL(request.url).searchParams;
  const id = params.get('id') ?? '';
  const kind = params.get('kind');
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) || (kind !== 'topic' && kind !== 'reply')) {
    return new Response(null,{status:404,headers});
  }
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth:{persistSession:false,autoRefreshToken:false},
    });
    const {data:post,error} = await db.from(kind === 'topic' ? 'forum_topics' : 'forum_replies')
      .select('photo_path,photo').eq('id',id).maybeSingle();
    if (error) throw error;
    if (!post) return new Response(null,{status:404,headers});
    let image: Blob | Uint8Array;
    if (post.photo_path) {
      const result = await db.storage.from('forum-photos').download(post.photo_path);
      if (result.error || !result.data) return new Response(null,{status:404,headers});
      image = result.data;
    } else if (typeof post.photo === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(post.photo)) {
      image = Uint8Array.from(atob(post.photo.split(',')[1]), c => c.charCodeAt(0));
    } else {
      return new Response(null,{status:404,headers});
    }
    return new Response(request.method === 'HEAD' ? null : image,{
      headers:{...headers,'Content-Type':'image/jpeg','Cross-Origin-Resource-Policy':'cross-origin'},
    });
  } catch {
    return new Response(null,{status:503,headers});
  }
});

