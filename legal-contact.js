import {services} from './config.js';
import {t} from './i18n.js';

const endpoint = services.memberUrl+'/functions/v1/contact-delivery';
const options = {headers:{apikey:services.memberKey},cache:'no-store'};
let script;

function loadChallenge() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return script ??= new Promise((resolve,reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    tag.async = true;
    const timeout = setTimeout(fail,10000);
    function fail() {
      clearTimeout(timeout);
      tag.remove();
      reject(Error('Challenge unavailable'));
    }
    tag.onerror = fail;
    tag.onload = () => {
      if (!window.turnstile) { fail(); return; }
      clearTimeout(timeout);
      resolve(window.turnstile);
    };
    document.head.append(tag);
  }).catch(error=>{script=undefined;throw error;});
}

export function initializeContact(form) {
  if (!form) return;
  const panel = form.closest('details');
  const submit = form.querySelector('button[type="submit"]');
  const status = form.querySelector('[role="status"]');
  const setStatus = key => { status.textContent = t('contact.'+key); };
  let widget, challengeLibrary, preparing, lastPayload, requestId;
  async function prepare() {
    if (widget !== undefined) return;
    if (!preparing) {
      preparing = (async () => {
        setStatus('preparing');
        const response = await fetch(endpoint,{...options,signal:AbortSignal.timeout(6000)});
        if (!response.ok) throw Error('Contact unavailable');
        const {siteKey,action} = await response.json();
        if (!siteKey || action!=='morelscout_contact') throw Error('Missing contact configuration');
        challengeLibrary = await loadChallenge();
        widget = challengeLibrary.render(form.querySelector('[data-contact-challenge]'),{
          sitekey:siteKey,action,language:document.documentElement.lang,
          'error-callback':()=>setStatus('challenge'),
          'expired-callback':()=>setStatus('challenge'),
          callback:()=>{ if (status.textContent===t('contact.challenge')) status.textContent = ''; },
        });
        setStatus('challenge');
      })().finally(()=>{preparing=undefined;});
    }
    return preparing;
  }
  panel.addEventListener('toggle',()=>{
    if (panel.open) prepare().catch(()=>setStatus('unavailable'));
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    let usedChallenge = false;
    try {
      await prepare();
      const challenge = challengeLibrary.getResponse(widget);
      if (!challenge) { setStatus('challenge'); return; }
      usedChallenge = true;
      const fields = new FormData(form);
      const values = Object.fromEntries(['name','email','subject','message','website'].map(key=>[key,String(fields.get(key) ?? '')]));
      const fingerprint = JSON.stringify(values);
      if (fingerprint !== lastPayload) {
        requestId = crypto.randomUUID();
        lastPayload = fingerprint;
      }
      setStatus('sending');
      const response = await fetch(endpoint,{
        ...options,method:'POST',
        headers:{...options.headers,'Content-Type':'application/json'},
        body:JSON.stringify({...values,challenge,requestId}),signal:AbortSignal.timeout(24000),
      });
      const result = await response.json().catch(()=>null);
      if (response.ok && result?.accepted === true) {
        form.reset();
        requestId = lastPayload = undefined;
        setStatus('accepted');
      } else {
        setStatus(response.status===429 ? 'limit' : response.status===400 ? 'validation' : response.status===403 ? 'challenge' : 'failed');
      }
    } catch {
      setStatus(usedChallenge ? 'failed' : 'unavailable');
    } finally {
      if (usedChallenge) challengeLibrary.reset(widget);
      submit.disabled = false;
    }
  });
}
