const recipient = 'mail.sven87@gmx.de';
const action = 'morelscout_contact';
const maxBytes = 24 * 1024;
const plainEmail = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function readJson(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let bytes = 0, text = '';
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return JSON.parse(text+decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value,{stream:true});
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function validated(body) {
  if (!body || body.website !== '' || typeof body.name !== 'string'
      || typeof body.email !== 'string' || typeof body.subject !== 'string'
      || typeof body.message !== 'string' || typeof body.challenge !== 'string'
      || typeof body.requestId !== 'string') return null;
  const {requestId,challenge} = body;
  const {name,email,subject,message} = Object.fromEntries(
    ['name','email','subject','message'].map(key=>[key,body[key].trim()]));
  const noHeaderControls = value => !/[\x00-\x1f\x7f]/.test(value);
  if (name.length>120 || email.length>254 || !plainEmail.test(email) || !subject || subject.length>150
      || email.split('@')[0].length>64 || !message || message.length>4000 || message.includes('\0')
      || !noHeaderControls(body.subject) || !noHeaderControls(body.email) || !noHeaderControls(body.name)
      || !challenge || challenge.length>2048 || !uuid.test(requestId)) return null;
  return {name,email,subject,message,requestId,challenge};
}

export function createContactHandler({origins,siteKey,sender,verifyChallenge,reserve,sendMail}) {
  const allowed = new Set(origins);
  return async request => {
    const origin = request.headers.get('Origin');
    const headers = {'Cache-Control':'no-store',Vary:'Origin'};
    const reply = (status,body) => Response.json(body,{status,headers});
    if (!origin || !allowed.has(origin)) return reply(403,{error:'origin'});
    Object.assign(headers,{
      'Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Headers':'content-type, apikey, authorization',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
    });
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
    if (!siteKey || !sender) return reply(503,{error:'unavailable'});
    if (request.method==='GET') return reply(200,{siteKey,action});
    if (request.method!=='POST') return reply(405,{error:'method'});
    const values = validated(await readJson(request));
    if (!values) return reply(400,{error:'validation'});
    try {
      const challenge = await verifyChallenge(values.challenge);
      if (challenge?.success!==true || challenge.action!==action
          || challenge.hostname!==new URL(origin).hostname) return reply(403,{error:'challenge'});
      if (!await reserve(values.email)) return reply(429,{error:'limit'});
      const accepted = await sendMail({
        from:sender,to:[recipient],reply_to:values.email,
        subject:'MorelScout: '+values.subject,
        text:[values.name,values.email,'',values.message].join('\n'),
      },values.requestId);
      if (typeof accepted?.id !== 'string' || !accepted.id) return reply(503,{error:'delivery'});
      return reply(200,{accepted:true});
    } catch {
      return reply(503,{error:'unavailable'});
    }
  };
}
