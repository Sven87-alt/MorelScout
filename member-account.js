import {services} from './config.js';
import {language, locale,t as translateUi} from './i18n.js';
const root=document.getElementById('member-account');
let session=null,photoUrl=null,mode='login',editing=false;
const sessionKey='morelscout-member-refresh';
const accountKey = 'morelscout-member-id';
export function memberSession() {
  return session?.user?.id ? {userId:session.user.id,token:session.access_token} : null;
}

function announceIdentity(previous) {
  if (previous !== memberSession()?.userId) window.dispatchEvent(new Event('morelscout-member-identity'));
}

function remember(value) {
  const previous = memberSession()?.userId;
  session = value;
  try {
    if (value?.refresh_token && value.user?.id) {
      localStorage.setItem(sessionKey,value.refresh_token);
      localStorage.setItem(accountKey,value.user.id);
    } else {
      localStorage.removeItem(accountKey);
      localStorage.removeItem(sessionKey);
    }
  } finally {
    announceIdentity(previous);
  }
}

window.addEventListener('storage',event => {
  const previous = memberSession()?.userId;
  if (event.key !== accountKey || !previous || previous === event.newValue) return;
  session = null;
  announceIdentity(previous);
  render().catch(() => {});
});

async function restore() {
  const token = localStorage.getItem(sessionKey);
  if (token) {
    try {
      const result = await json('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:token}});
      if (localStorage.getItem(sessionKey) === token) remember(result);
    } catch (error) {
      if (/HTTP (400|401|403)/.test(error.message) && localStorage.getItem(sessionKey) === token) remember(null);
    }
  }
  await render();
}

let refreshing;
async function refresh() {
  const current = session;
  if (!current?.expires_at || current.expires_at*1000-Date.now() >= 60000) return;
  if (refreshing?.session !== current) {
    const attempt = {session:current};
    refreshing = attempt;
    attempt.result = json('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:current.refresh_token}})
      .then(result => { if (session === current) remember(result); })
      .finally(() => { if (refreshing === attempt) refreshing = undefined; });
  }
  await refreshing.result;
}
const redirect=location.origin+location.pathname;
const avatarImages={default:'./morelscout-icon-192.png',male:'./assets/avatar-male.webp',female:'./assets/avatar-female.webp',morel:'./assets/avatar-morel.webp'};
function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
function btn(text,fn){const n=el('button',text);n.type='button';n.onclick=fn;return n;}
async function req(path,{method='POST',body,token,headers={}}={}){
 const response=await fetch(services.memberUrl+path,{method,headers:{apikey:services.memberKey,...(token?{Authorization:'Bearer '+token}:{}),...(body instanceof Blob?{'Content-Type':body.type}:{'Content-Type':'application/json'}),...headers},body:body===undefined?undefined:body instanceof Blob?body:JSON.stringify(body),cache:'no-store'});
 if(!response.ok){
  let code='';
  try{
   const detail=await response.json();
   const candidate=detail.error_code||detail.code||detail.error;
   if(typeof candidate==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(candidate)) code=' / '+candidate;
  }catch{}
  throw Error('HTTP '+response.status+code);
 }
 return response;
}
async function json(path,options){const res=await req(path,options);return res.json();}
function field(form,label,type,autocomplete){
 const l=el('label',label),n=el('input');n.type=type;n.autocomplete=autocomplete;n.required=true;
 if(type==='password'){
  const wrap=el('span');wrap.style.cssText='position:relative;display:block;width:100%';n.style.paddingRight='48px';n.style.boxSizing='border-box';
  const toggle=btn('',()=>{const show=n.type==='password';n.type=show?'text':'password';paint(show);});
  toggle.style.cssText='position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:40px;min-height:0;padding:8px;background:transparent;border:0;color:inherit;display:grid;place-items:center';
  function paint(show){toggle.setAttribute('aria-label',language==='de'?(show?'Passwort verbergen':'Passwort anzeigen'):(show?'Hide password':'Show password'));toggle.setAttribute('aria-pressed',String(show));toggle.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'+(show?'<path d="M3 3l18 18"/>':'')+'</svg>';}
  paint(false);wrap.append(n,toggle);l.append(wrap);
 }else l.append(n);
 form.append(l);return n;
}
const accountBackStack=[];
function accountBackScope(onBack){
 const marker=crypto.randomUUID();
 history.pushState({...history.state,memberBack:marker},'',location.href);accountBackStack.push(marker);
 let active=true;
 const cleanup=()=>{active=false;const i=accountBackStack.indexOf(marker);if(i>=0)accountBackStack.splice(i,1);window.removeEventListener('popstate',pop);};
 const pop=()=>{if(active&&history.state?.memberBack!==marker&&accountBackStack.at(-1)===marker){cleanup();onBack();}};
 window.addEventListener('popstate',pop);
 return ()=>{if(!active)return;cleanup();if(history.state?.memberBack===marker)history.back();};
}
function openCredentials(){
 if(!session)return;
 const de=language==='de',id=session.user.id;
 const dialog=el('dialog');dialog.style.cssText='width:min(92vw,480px);max-height:85dvh;overflow:auto;box-sizing:border-box;background:#122b20;color:#e8eee8;border:1px solid #405b49;border-radius:20px;padding:20px';
 let verified=null,verifiedAt=0,step='gate',leaveEdit=null;
 const body=el('div');body.style.cssText='display:grid;gap:14px';
 const header=el('div');header.style.cssText='display:flex;align-items:center;gap:12px;margin-bottom:16px';
 const back=btn('←',()=>{if(step==='edit'&&leaveEdit){leaveEdit();leaveEdit=null;menu();}else dialog.close();});back.setAttribute('aria-label',de?'Zurück':'Back');back.style.cssText='background:transparent;color:#e5b957;border:0;padding:8px;font-size:1.4rem';
 const title=el('h2',de?'Zugangsdaten':'Login details');title.style.cssText='margin:0;color:#e5b957';header.append(back,title);dialog.append(header,body);
 const leave=accountBackScope(()=>dialog.close());dialog.addEventListener('cancel',e=>{e.preventDefault();back.click();});dialog.addEventListener('close',()=>{if(leaveEdit){leaveEdit();leaveEdit=null;}else leave();verified=null;dialog.remove();});document.body.append(dialog);dialog.showModal();
 function card(){const box=el('div');box.style.cssText='border:1px solid #405b49;border-radius:14px;padding:14px;display:grid;gap:12px';return box;}
 function valid(){return verified&&session?.user?.id===id&&Date.now()-verifiedAt<300000;}
 function gate(){step='gate';verified=null;body.replaceChildren();const box=card(),form=el('form');form.append(el('strong',de?'Identität bestätigen':'Confirm identity'),el('p',de?'Bestätige dein aktuelles Passwort.':'Confirm your current password.'));
 const secret=field(form,de?'Aktuelles Passwort':'Current password','password','current-password');const submit=el('button',de?'Bestätigen':'Confirm');submit.style.width='100%';const msg=el('p');msg.setAttribute('role','status');form.append(submit,msg);box.append(form);body.append(box);
 form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{const result=await json('/auth/v1/token?grant_type=password',{body:{email:session.user.email,password:secret.value}});if(result.user?.id!==id||session?.user?.id!==id||!dialog.open)throw Error('Account changed');verified=result;verifiedAt=Date.now();remember(result);form.reset();menu();}catch{msg.textContent=de?'Bestätigung fehlgeschlagen.':'Verification failed.';}finally{submit.disabled=false;}};
 }
 function menu(){step='menu';if(!valid()){gate();return;}body.replaceChildren();const box=card();
 for(const [symbol,label,description,kind] of [['✉',de?'E-Mail-Adresse ändern':'Change email address',de?'Hinterlegte Adresse aktualisieren':'Update email address','email'],['♙',de?'Passwort ändern':'Change password',de?'Neues Passwort festlegen':'Set new password','password']]){
 const row=btn('',()=>edit(kind));row.style.cssText='display:flex;align-items:center;gap:12px;text-align:left;background:transparent;color:#e8eee8;border:0;padding:10px 0;width:100%';const icon=el('span',symbol);icon.style.cssText='color:#e5b957;font-size:1.5rem';const copy=el('span');copy.style.cssText='display:grid;gap:4px;flex:1';copy.append(el('strong',label),el('small',description));const arrow=el('span','›');arrow.style.color='#e5b957';row.append(icon,copy,arrow);box.append(row);
 if(kind==='email'){const line=el('hr');line.style.cssText='border:0;border-top:1px solid #405b49;width:100%;margin:0';box.append(line);}
 }body.append(box);}
 function edit(kind){if(!valid()){gate();return;}step='edit';leaveEdit=accountBackScope(()=>{leaveEdit=null;if(dialog.open){if(step==='done')dialog.close();else menu();}});body.replaceChildren();const box=card(),form=el('form');const emailMode=kind==='email';form.append(el('h3',emailMode?(de?'E-Mail-Adresse ändern':'Change email address'):(de?'Passwort ändern':'Change password')));
 if(emailMode)form.append(el('p',session.user.email||''));
 const value=field(form,emailMode?(de?'Neue E-Mail-Adresse':'New email address'):(de?'Neues Passwort':'New password'),emailMode?'email':'password',emailMode?'email':'new-password');let repeat;if(!emailMode){repeat=field(form,de?'Passwort bestätigen':'Confirm password','password','new-password');value.minLength=repeat.minLength=8;}
 const save=el('button',de?'Speichern':'Save');save.style.width='100%';const msg=el('p');msg.setAttribute('role','status');form.append(save,btn(de?'Zurück':'Back',()=>back.click()),msg);box.append(form);body.append(box);
 form.onsubmit=async e=>{e.preventDefault();if(!valid()){gate();return;}if(repeat&&value.value!==repeat.value){msg.textContent=de?'Passwörter stimmen nicht überein.':'Passwords do not match.';return;}save.disabled=true;
 try{const updated=await json('/auth/v1/user'+(emailMode?'?redirect_to='+encodeURIComponent('https://sven87-alt.github.io/MorelScout/'):''),{method:'PUT',token:verified.access_token,body:emailMode?{email:value.value.trim()}:{password:value.value}});if(session?.user?.id===id)remember({...verified,user:updated});verified=null;step='done';form.reset();body.replaceChildren(el('p',emailMode?(de?'Bitte prüfe beide E-Mail-Postfächer auf Bestätigungsnachrichten.':'Check both email inboxes for confirmation messages.'):(de?'Passwort geändert.':'Password changed.')),btn(de?'Schließen':'Close',()=>{if(leaveEdit){const finish=()=>{window.removeEventListener('popstate',finish);dialog.close();};window.addEventListener('popstate',finish);leaveEdit();leaveEdit=null;}else dialog.close();}));}
 catch{msg.textContent=de?'Änderung fehlgeschlagen. Prüfe deine Angaben.':'Change failed. Check your details.';}finally{save.disabled=false;}
 };
 }
 gate();
}
function privacyLink() {
  const link = el('a', translateUi('ui.app.privacyData'));
  link.href = language === 'tr' ? './datenschutz-tr.html' : './datenschutz.html';
  return link;
}
function status(msg){root.querySelector('[role=status]').textContent=msg;}
function run(button,fn){return async()=>{button.disabled=true;try{await fn();}catch(e){status(translateUi('ui.member-account.requestFailedCheckYourDetailsAndConnection')+' ('+e.message+')');}finally{button.disabled=false;}};}
async function profile(){await refresh();const token=session.access_token;const rows=await json('/rest/v1/member_profiles?select=username,avatar,created_at&user_id=eq.'+encodeURIComponent(session.user.id),{method:'GET',token});return rows[0];}
async function saveProfile(username,avatar){await req('/rest/v1/member_profiles?on_conflict=user_id',{token:session.access_token,headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:{user_id:session.user.id,username,avatar}});}
async function resize(file){if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)throw Error(translateUi('ui.member-account.invalidImage'));const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const size=Math.min(img.width,img.height);canvas.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,256,256);return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error(language==='tr'?translateUi('tr.member.imageFailed'):'Image')),'image/jpeg',.85));}finally{URL.revokeObjectURL(url);}}
export async function logout(){const token=session?.access_token;remember(null);editing=false;mode='login';try{if(token)await req('/auth/v1/logout',{token});}finally{await render();}}
async function adminRequest(body){await refresh();return json('/functions/v1/member-admin',{token:session.access_token,body});}
async function adminRpc(name,body={}){await refresh();return json('/rest/v1/rpc/'+name,{token:session.access_token,body});}
function openAdmin(){const d=el('dialog');d.style.cssText='width:min(94vw,560px);max-height:85vh;overflow:auto;padding:16px;border:1px solid #cba65b;border-radius:16px;background:#11291f;color:#eee';const heading=el('h2',(language==='tr'?translateUi('tr.admin.title'):'Benutzerverwaltung')),summary=el('p'),message=el('p'),search=el('input'),filter=el('select'),list=el('div');search.placeholder=(language==='tr'?translateUi('tr.admin.search'):'Benutzer suchen');search.type='search';search.style.width='100%';for(const [v,label] of [['all',(language==='tr'?translateUi('tr.admin.all'):'Alle Konten')],['active',(language==='tr'?translateUi('tr.admin.active'):'Aktiv')],['banned',(language==='tr'?translateUi('tr.admin.banned'):'Gesperrt')],['unconfirmed',(language==='tr'?translateUi('tr.admin.unconfirmed'):'Unbestätigt')]]){const o=el('option',label);o.value=v;filter.append(o);}let offset=0,revision=0,timer;const prev=btn((language==='tr'?translateUi('tr.admin.previous'):'Zurück'),()=>{offset=Math.max(0,offset-25);load();}),next=btn((language==='tr'?translateUi('tr.admin.next'):'Weiter'),()=>{offset+=25;load();}),close=btn((language==='tr'?translateUi('tr.admin.close'):'Schließen'),()=>d.close());close.autofocus=true;const nav=el('div');nav.style.cssText='display:flex;gap:8px;flex-wrap:wrap';nav.append(prev,next,close);d.append(heading,summary,search,filter,message,list,nav);document.body.append(d);d.addEventListener('close',()=>{clearTimeout(timer);revision++;d.remove();});d.showModal();async function stats(){try{const x=await adminRpc('admin_member_stats');summary.textContent=language==='tr'?translateUi('tr.admin.stats',x):x.total+' registrierte Nutzer · +'+x.week+' (7 Tage) · +'+x.month+' (30 Tage)';}catch(e){summary.textContent=(language==='tr'?translateUi('tr.admin.statsUnavailable'):'Statistik nicht verfügbar: ')+e.message;}}async function load(){const token=++revision;prev.disabled=next.disabled=true;message.textContent=(language==='tr'?translateUi('tr.admin.loading'):'Lade Benutzer …');try{const users=await adminRpc('admin_member_page',{search_text:search.value.trim(),status_filter:filter.value,page_offset:offset});if(token!==revision)return;list.replaceChildren();message.textContent=users.length?(language==='tr'?translateUi('tr.admin.page'):'Seite ')+(offset/25+1):(language==='tr'?translateUi('tr.admin.empty'):'Keine Nutzer gefunden');prev.disabled=offset===0;next.disabled=users.length<=25;for(const u of users.slice(0,25)){const row=el('div');row.style.cssText='border-bottom:1px solid #52695a;padding:12px 0;display:grid;gap:6px';row.append(el('strong',u.name),el('small',new Date(u.created).toLocaleDateString(locale)+' · '+(u.admin?(language==='tr'?translateUi('tr.admin.admin'):'Administrator'):u.banned?(language==='tr'?translateUi('tr.admin.banned'):'Gesperrt'):u.confirmed?(language==='tr'?translateUi('tr.admin.active'):'Aktiv'):(language==='tr'?translateUi('tr.admin.unconfirmed'):'Unbestätigt'))));if(!u.admin){const actions=el('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';for(const [action,label] of [[u.banned?'unban':'ban',u.banned?(language==='tr'?translateUi('tr.admin.unban'):'Freigeben'):(language==='tr'?translateUi('tr.admin.ban'):'Sperren')],['delete',(language==='tr'?translateUi('tr.admin.delete'):'Konto löschen')]]){const b=btn(label,async()=>{if(!confirm(language==='tr'?translateUi('tr.admin.'+action+'Confirm',{name:u.name}):action==='delete'?'Konto '+u.name+' dauerhaft löschen?':'Konto '+u.name+' '+label.toLowerCase()+'?'))return;b.disabled=true;try{await adminRequest({action,id:u.id,confirm:action==='delete'?u.id:undefined});await Promise.all([load(),stats()]);}catch(e){message.textContent=(language==='tr'?translateUi('tr.admin.failed'):'Aktion fehlgeschlagen: ')+e.message;}finally{b.disabled=false;}});actions.append(b);}row.append(actions);}list.append(row);}}catch(e){if(token===revision)message.textContent=(language==='tr'?translateUi('tr.admin.unavailable'):'Benutzerverwaltung nicht verfügbar: ')+e.message;}}search.oninput=()=>{clearTimeout(timer);revision++;offset=0;timer=setTimeout(load,300);};filter.onchange=()=>{offset=0;load();};stats();load();}
async function render(){document.getElementById('profile-account-footer')?.remove();document.getElementById('profile-edit-menu')?.remove();const intro=root.closest('#profil')?.querySelector(':scope > header.intro');if(intro){intro.hidden=false;intro.style.display='';}root.classList.remove('profile-hero-active');root.style.background='';root.style.padding='';window.dispatchEvent(new Event('morelscout-account-change'));if(photoUrl){URL.revokeObjectURL(photoUrl);photoUrl=null;}root.replaceChildren(el('h2',translateUi('ui.member-account.myMorelscoutAccount')));const msg=el('p');msg.setAttribute('role','status');root.append(msg);
 if(session){const p=await profile();let admin=false;try{admin=(await json('/rest/v1/forum_moderators?select=user_id&user_id=eq.'+encodeURIComponent(session.user.id),{method:'GET',token:session.access_token})).some(row=>row.user_id===session.user.id);}catch(error){console.warn('Moderator lookup unavailable',error);}const fallback=admin?'default':'morel';const form=el('form');const avatar=el('img');avatar.className='member-avatar';avatar.alt=translateUi('ui.member-account.profilePicture');avatar.src=avatarImages[p?.avatar==='default'&&!admin?'morel':p?.avatar]||avatarImages[fallback];if(admin){avatar.style.cssText='outline:2px solid #cba65b;outline-offset:3px;border-radius:50%';const badge=el('strong','⛨ '+(document.documentElement.lang.startsWith('fr')?'Administrateur':translateUi('ui.member-account.administrator')));badge.style.cssText='display:block;width:fit-content;color:#946b20;border:1px solid #cba65b;border-radius:12px;padding:3px 10px;background:#fff4d8';root.append(avatar,badge);}else root.append(avatar);if(p?.avatar==='photo'){try{const res=await req('/storage/v1/object/authenticated/member-avatars/'+session.user.id+'/avatar.jpg',{method:'GET',token:session.access_token});photoUrl=URL.createObjectURL(await res.blob());avatar.src=photoUrl;}catch{}}
 if(p&&!editing){
 const page=root.closest('#profil');const intro=page.querySelector(':scope > header.intro');intro.hidden=true;intro.style.display='none';
 const hero=el('div');hero.style.cssText='display:flex;align-items:center;gap:16px;padding:0 0 6px;text-align:left';
 hero.className='profile-hero-content';const toolbar=el('div');toolbar.className='profile-hero-toolbar';toolbar.style.cssText='display:flex;justify-content:space-between;align-items:center';
 const back=el('a','←');back.href='#start';back.setAttribute('aria-label',translateUi('ui.member-account.home'));back.style.cssText='color:#e5c373;font-size:1.5rem;text-decoration:none';
 const edit=btn('✎ '+translateUi('ui.member-account.editProfile'),()=>{editing=true;render().catch(e=>status(e.message));});edit.setAttribute('aria-label',translateUi('ui.member-account.editProfile'));edit.style.cssText='background:transparent;color:#e5c373;border:0;padding:6px 12px;font-size:.9rem;min-height:44px';toolbar.append(back,edit);
 avatar.style.width='82px';avatar.style.height='82px';avatar.style.flexShrink='0';avatar.style.objectFit='cover';avatar.style.borderRadius='50%';
 const info=el('div');info.style.cssText='flex:1;min-width:0;text-align:left';const name=el('h1',p.username);name.style.cssText='font-size:1.65rem;color:#e5c373;margin:0;text-align:left;overflow-wrap:anywhere';
 const badges=el('div');badges.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:6px 0';const adminBadge=root.querySelector('strong');if(adminBadge){adminBadge.style.cssText='color:#e5c373;border:1px solid #cba65b;border-radius:20px;padding:3px 8px;font-size:.7rem';badges.append(adminBadge);}
 const pro=session.user.app_metadata?.morelscout_plan==='pro';const membership=el('span',pro?'PRO':language==='tr'?translateUi('tr.member.free'):'FREE');membership.style.cssText='border-radius:20px;padding:3px 9px;font-size:.7rem;font-weight:700;'+(pro?'background:#e5c373;color:#11291f':'color:#b4c6b8;border:1px solid #77857d');badges.append(membership);
 info.append(name,badges,el('small',(translateUi('ui.member-account.memberSince'))+new Date(p.created_at).toLocaleDateString(locale,{month:'long',year:'numeric'})));hero.append(avatar,info);
 root.querySelector('h2')?.remove();const line=el('div');line.className='profile-hero-line';line.style.cssText='width:65px;height:3px;background:#e5c373';root.append(toolbar,hero,line);root.classList.add('profile-hero-active');root.style.background='linear-gradient(135deg,#11291f,#203d2e)';root.style.padding='16px';msg.style.margin='0';msg.style.padding='0';if(!msg.textContent)msg.style.display='none';
 const footer=el('div');footer.id='profile-account-footer';footer.style.cssText='display:grid;gap:8px;margin:16px 0';const signout=btn(translateUi('ui.member-account.signOut'),logout);signout.className='secondary';signout.style.cssText='background:transparent;border:0;color:#b4c6b8;font-weight:400;padding:10px';if(admin){const manage=btn((language==='tr'?translateUi('tr.admin.title'):'Benutzerverwaltung'),openAdmin);manage.style.cssText='background:#203d2e;color:#e5c373;border:1px solid #cba65b;border-radius:12px;padding:12px';footer.append(manage);adminRpc('admin_member_stats').then(result=>{manage.textContent=language==='tr'?translateUi('tr.admin.manageCount',{count:result.total}):'Benutzerverwaltung · '+result.total+' Nutzer';}).catch(()=>{});}footer.append(btn(language==='de'?'Zugangsdaten ändern':'Change login details',openCredentials),signout);page.append(footer);return;}

 const name=field(form,translateUi('ui.member-account.username'),'text','nickname');name.minLength=2;name.maxLength=40;name.value=p?.username||session.user.user_metadata?.username||'';const select=el('input');select.type='hidden';select.value=p?.avatar==='default'&&!admin?'morel':p?.avatar||fallback;const file=el('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.hidden=select.value!=='photo';file.style.display=file.hidden?'none':'block';const choices=el('div');choices.className='member-avatar-choices';choices.setAttribute('role','group');choices.setAttribute('aria-label',translateUi('ui.member-account.chooseAvatar'));const labels={default:translateUi('ui.member-account.morelscoutLogo'),male:translateUi('ui.member-account.maleForager'),female:translateUi('ui.member-account.femaleForager'),morel:translateUi('ui.member-account.morel'),photo:translateUi('ui.member-account.ownPhoto')};const tiles=[];for(const [v,label] of Object.entries(labels)){if(v==='default'&&!admin)continue;const tile=btn('',()=>{select.value=v;file.hidden=v!=='photo';file.style.display=v==='photo'?'block':'none';if(v==='photo')file.click();for(const [key,item] of tiles)item.setAttribute('aria-pressed',String(key===v));if(v!=='photo')avatar.src=avatarImages[v];else avatar.src=photoUrl||avatarImages[fallback];sync();});tile.className='member-avatar-choice';tile.setAttribute('aria-pressed',String(v===select.value));if(v!=='photo'||photoUrl){const img=el('img');img.src=avatarImages[v]||photoUrl;img.alt='';tile.append(img);}else{const icon=el('span','+');icon.className='member-avatar-placeholder';tile.append(icon);}tile.append(el('span',label));tiles.push([v,tile]);choices.append(tile);}form.append(choices,select,file);const save=el('button',translateUi('ui.member-account.saveProfile'));const dirty=()=>!p||name.value.trim()!==p.username||select.value!==p.avatar||Boolean(file.files[0]&&select.value==='photo');const sync=()=>save.disabled=!dirty();form.addEventListener('input',sync);form.addEventListener('change',sync);form.append(save);sync();form.onsubmit=e=>{e.preventDefault();run(save,async()=>{await refresh();if(select.value==='photo'&&file.files[0]){const blob=await resize(file.files[0]);await req('/storage/v1/object/member-avatars/'+session.user.id+'/avatar.jpg',{token:session.access_token,body:blob,headers:{'x-upsert':'true'}});}else if(select.value==='photo'&&p?.avatar!=='photo')throw Error(translateUi('ui.member-account.chooseAnImage'));await saveProfile(name.value.trim(),select.value);editing=false;await render();status(translateUi('ui.member-account.profileSaved'));})()};root.append(form);if(p)root.append(btn(translateUi('common.cancel'),()=>{editing=false;render();}));root.append(btn(translateUi('ui.member-account.signOut'),logout));return;}
 const form=el('form');let name;if(mode==='signup'){
   const terms=el('a',translateUi('legal.signupDraft'));
   terms.href=language==='tr'?'./rechtliches-tr.html#nutzungsbedingungen':'./rechtliches.html#nutzungsbedingungen';
   terms.target='_blank';
   terms.rel='noopener';
   form.append(terms);
   name=field(form,translateUi('ui.member-account.username'),'text','nickname');
 }if(name){name.minLength=2;name.maxLength=40;}const email=field(form,translateUi('ui.member-account.email'),'email','email');const password=field(form,translateUi('ui.member-account.password'),'password',mode==='signup'?'new-password':'current-password');password.minLength=8;let repeat;if(mode==='signup'){repeat=field(form,translateUi('ui.member-account.repeatPassword'),'password','new-password');repeat.minLength=8;}const submit=el('button',mode==='signup'?translateUi('ui.member-account.register'):translateUi('ui.member-account.signIn'));form.append(submit);form.onsubmit=e=>{e.preventDefault();run(submit,async()=>{if(mode==='signup'){if(password.value!==repeat.value)throw Error(translateUi('ui.member-account.passwordsDoNotMatch'));await json('/auth/v1/signup?redirect_to='+encodeURIComponent(redirect),{body:{email:email.value,password:password.value,data:{username:name.value.trim()}}});mode='login';await render();status(translateUi('ui.member-account.confirmYourEmailAndThenSignIn'));}else{remember(await json('/auth/v1/token?grant_type=password',{body:{email:email.value,password:password.value}}));await render();}})()};root.append(form);
 if(mode==='login'){
  const forgot=btn(language==='de'?'Passwort vergessen?':'Forgot password?',()=>{
   const leave=accountBackScope(()=>render());const de=language==='de';const recovery=el('form');recovery.append(el('h3',de?'Passwort zurücksetzen':'Reset password'));
   const address=field(recovery,de?'E-Mail-Adresse':'Email address','email','email');address.value=email.value;
   const send=el('button',de?'Wiederherstellungslink senden':'Send recovery link');const feedback=el('p');feedback.setAttribute('role','status');
   recovery.append(send,btn(de?'Zurück zur Anmeldung':'Back to sign in',()=>{leave();render();}),feedback);
   recovery.onsubmit=async e=>{e.preventDefault();send.disabled=true;try{await json('/auth/v1/recover?redirect_to='+encodeURIComponent('https://sven87-alt.github.io/MorelScout/reset-password.html'),{body:{email:address.value.trim()}});feedback.textContent=de?'Falls ein Konto besteht, erhältst du eine E-Mail.':'If an account exists, you will receive an email.';}catch{feedback.textContent=de?'Anfrage fehlgeschlagen. Bitte später erneut versuchen.':'Request failed. Please try again later.';}finally{send.disabled=false;}};
   root.replaceChildren(recovery);address.focus();
  });
  forgot.className='secondary';forgot.style.cssText='display:block;align-self:flex-end;background:transparent;border:0;color:#e5b957;font-size:.85rem;font-weight:400;padding:8px 0;min-height:44px;width:auto;text-align:right';form.insertBefore(forgot,submit);
 }
 const de=language==='de';const heading=root.querySelector('h2');if(heading){heading.style.color='#e5b957';heading.style.marginBottom='4px';const hint=el('p',mode==='signup'?(de?'Erstelle dein MorelScout-Konto.':'Create your MorelScout account.'):(de?'Melde dich mit deinen Zugangsdaten an.':'Sign in with your login details.'));hint.style.cssText='color:#b4c6b8;font-size:.9rem;margin:0 0 16px';heading.after(hint);}
 form.style.cssText='display:flex;flex-direction:column;gap:12px;width:100%';submit.style.cssText='width:100%;margin:0;min-height:48px';email.placeholder=de?'E-Mail-Adresse eingeben':'Enter email address';password.placeholder=de?'Passwort eingeben':'Enter password';
 const separator=el('div');separator.style.cssText='display:flex;align-items:center;gap:12px;margin:20px 0 12px;color:#b4c6b8;font-size:.85rem';for(const part of [0,1,2]){if(part===1)separator.append(el('span',mode==='signup'?(de?'Bereits registriert?':'Already registered?'):(de?'Noch kein Konto?':'No account yet?')));else{const line=el('span');line.style.cssText='flex:1;height:1px;background:#405b49';separator.append(line);}}
 const switchMode=btn(mode==='signup'?translateUi('ui.member-account.alreadyRegisteredSignIn'):translateUi('ui.member-account.createAccount'),()=>{mode=mode==='signup'?'login':'signup';render();});switchMode.style.cssText='display:block;width:100%;background:transparent;color:#e5b957;border:1px solid #e5b957;border-radius:12px;min-height:48px;margin:0';
 const privacy=privacyLink();privacy.style.cssText='display:block;text-align:center;color:#b4c6b8;font-size:.8rem;margin:16px 0 0';
 root.append(separator,switchMode,privacy);}
const accountReady=restore().catch(()=>status(translateUi('ui.member-account.accountUnavailable')));
export async function requireMember(){await accountReady;try{return await forumAccount();}catch{return null;}}
export function openMemberMode(signup=false){mode=signup?'signup':'login';location.hash='profil';render();}

export async function forumAccount(){const userId=memberSession()?.userId;if(!userId)return null;await refresh();if(memberSession()?.userId!==userId)return null;const p=await profile();const current=memberSession();return p&&current?.userId===userId?{id:userId,name:p.username,avatar:p.avatar,createdAt:p.created_at,token:current.token}:null;}
