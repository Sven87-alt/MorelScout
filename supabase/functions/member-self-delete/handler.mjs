const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const respond = (status, error) => Response.json(error ? {error} : {ok:true}, {status,headers});

export function createDeleteHandler({getUser, verifyPassword, revokeSessions, removeFiles, deleteUser}) {
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
    if (request.method !== 'POST') return respond(405,'method');
    const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return respond(401,'session');
    try {
      const user = await getUser(token);
      if (!user?.id || !user.email) return respond(401,'session');
      const body = await request.json().catch(() => null);
      if (body?.confirm !== true || typeof body.password !== 'string'
          || !body.password.length || body.password.length > 1024) return respond(400,'confirmation');
      const verified = await verifyPassword(user.email,body.password);
      if (verified?.userId !== user.id || !verified.token) return respond(403,'password');

      await revokeSessions(verified.token);
      await removeFiles(user.id);
      await deleteUser(user.id);
      return respond(200);
    } catch {
      return respond(503,'deletion');
    }
  };
}
