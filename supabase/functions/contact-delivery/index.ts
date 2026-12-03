import {createContactHandler} from './handler.mjs';

const env = (key: string) => Deno.env.get(key) ?? '';
const secret = env('CONTACT_TURNSTILE_SECRET');
const quotaSecret = env('CONTACT_QUOTA_SECRET');
const providerKey = env('CONTACT_RESEND_KEY');
const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
const apiUrl = env('SUPABASE_URL');
const configured = Boolean(secret && quotaSecret.length >= 32 && providerKey && serviceKey && apiUrl);
const origins = env('CONTACT_ORIGINS').split(',').map(origin=>origin.trim()).filter(Boolean);
const encode = new TextEncoder();
const jsonHeaders = {'Content-Type':'application/json'};

async function senderHash(email: string) {
  const key = await crypto.subtle.importKey('raw',encode.encode(quotaSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC',key,encode.encode(email.toLowerCase())));
  return Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
}

Deno.serve(createContactHandler({
  origins,
  siteKey:configured ? env('CONTACT_TURNSTILE_SITE_KEY') : '',
  sender:configured ? env('CONTACT_FROM') : '',
  async verifyChallenge(token: string) {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
      method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(6000),
    });
    if (!response.ok) throw Error('Challenge unavailable');
    return response.json();
  },
  async reserve(email: string) {
    const response = await fetch(apiUrl+'/rest/v1/rpc/reserve_contact_delivery',{
      method:'POST',headers:{...jsonHeaders,apikey:serviceKey,Authorization:'Bearer '+serviceKey},
      body:JSON.stringify({sender_hash:await senderHash(email)}),signal:AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error('Quota unavailable');
    return await response.json() === true;
  },
  async sendMail(mail: Record<string,unknown>,requestId: string) {
    const response = await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{...jsonHeaders,Authorization:'Bearer '+providerKey,'Idempotency-Key':'morelscout-contact/'+requestId},
      body:JSON.stringify(mail),signal:AbortSignal.timeout(7000),
    });
    if (!response.ok) throw Error('Mail service unavailable');
    return response.json();
  },
}));
