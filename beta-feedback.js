import {services} from './config.js';
import {forumAccount,memberSession} from './member-account.js';
import {locale,t} from './i18n.js';

const kinds={bug:'feedback.bug',idea:'feedback.suggestion',other:'feedback.other'};
const areas={radar:'nav.radar',journal:'nav.journal',forum:'feedback.forum',profile:'nav.profile',
  install:'install.title',species:'nav.species',other:'feedback.other'};
const statuses={open:'feedback.open',reviewed:'feedback.reviewed',resolved:'feedback.resolved'};

function el(tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}

async function api(path,{account,method='GET',body}={}) {
  const headers={apikey:services.memberKey,'Content-Type':'application/json',Prefer:'return=minimal'};
  if(account)headers.Authorization='Bearer '+account.token;
  const response=await fetch(services.memberUrl+'/rest/v1/'+path,{
    method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000),
  });
  if(!response.ok)throw Object.assign(Error('Feedback request failed'),{status:response.status});
  if(method==='GET')return response.json();
}

function modal(title) {
  const dialog=el('dialog');
  dialog.className='beta-feedback-dialog';
  const heading=el('h2',title);
  heading.id='beta-feedback-heading';
  dialog.setAttribute('aria-labelledby',heading.id);
  const close=el('button',t('common.close'));
  close.type='button';
  close.className='secondary';
  close.onclick=()=>dialog.close();
  dialog.append(heading,close);
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  return dialog;
}

function select(options) {
  const field=el('select');
  for(const [code,key] of Object.entries(options))field.add(new Option(t(key),code));
  return field;
}

function label(key,field) {
  const node=el('label',t(key));
  node.append(field);
  return node;
}

async function screenshot(file) {
  if(!file)return null;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15000000)
    throw Error(t('ui.member-account.invalidImage'));
  const image=await createImageBitmap(file);
  try {
    const canvas=el('canvas'),scale=Math.min(1,1000/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/jpeg',.65);
    if(data.length>700000)throw Error(t('feedback.imageLarge'));
    return data;
  } finally {image.close();}
}

function openFeedback() {
  const dialog=modal(t('feedback.title'));
  const memberId=memberSession()?.userId;
  const form=el('form');
  const kind=select(kinds), area=select(areas);
  const message=el('textarea');
  message.required=true;
  message.minLength=10;
  message.maxLength=3000;
  message.rows=5;
  message.autofocus=true;
  area.value='other';
  const currentArea={radar:'radar','radar-season':'radar',fundbuch:'journal',community:'forum',profil:'profile',arten:'species'}[location.hash.slice(1)];
  if(currentArea)area.value=currentArea;
  form.append(label('feedback.type',kind),label('feedback.area',area),label('feedback.description',message));
  const file=el('input');
  file.type='file';
  file.accept='image/jpeg,image/png,image/webp';
  if(memberId)form.append(label('feedback.screenshotOptional',file),el('small',t('feedback.screenshotPrivacy')));
  else form.append(el('small',t('feedback.textOnly')));
  form.append(el('small',t('feedback.privateNote')));
  const send=el('button',t('feedback.send'));
  send.type='submit';
  form.append(send);
  const status=el('p');
  status.setAttribute('role','status');
  dialog.append(form,status);
  dialog.showModal();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(send.disabled)return;
    const trimmed=message.value.trim();
    if(trimmed.length<10){
      message.setCustomValidity(t('feedback.messageLength'));
      message.reportValidity();
      return;
    }
    send.disabled=true;
    status.textContent=t('feedback.sending');
    try {
      const body={kind:kind.value,area:area.value,message:trimmed,version:document.title.slice(0,80)};
      if(memberId){
        const account=await forumAccount();
        if(account?.id!==memberId)throw Error('Feedback session changed');
        body.browser=navigator.userAgent.slice(0,500);
        try { body.screenshot=await screenshot(file.files[0]); }
        catch(error) {
          status.textContent=error.message===t('feedback.imageLarge')?error.message:t('ui.member-account.invalidImage');
          return;
        }
        await api('beta_feedback',{account,method:'POST',body});
      }else{
        await api('rpc/submit_guest_feedback',{method:'POST',body});
      }
      form.remove();
      status.textContent=t('feedback.sent');
      dialog.querySelector('button').focus();
    }catch(error){
      status.textContent=t(error.status===429?'feedback.limit':'feedback.failed');
    }finally{send.disabled=false;}
  };
  message.addEventListener('input',()=>message.setCustomValidity(''));
}

async function inbox() {
  const dialog=modal(t('feedback.inbox'));
  dialog.showModal();
  try {
    const account=await forumAccount();
    if(!account)throw Error('No moderator session');
    const rows=await api('beta_feedback?select=*&order=created_at.desc&limit=100',{account});
    if(!rows.length)dialog.append(el('p',t('feedback.empty')));
    for(const row of rows){
      const item=el('article');
      const labels=[t(kinds[row.kind]),t(areas[row.area]),t(statuses[row.status])];
      if(row.owner===null)labels.push(t('feedback.guest'));
      item.append(el('strong',labels.join(' · ')),el('p',row.message),
        el('small',[new Date(row.created_at).toLocaleString(locale),row.version,row.browser].filter(Boolean).join(' · ')));
      if(row.screenshot&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.screenshot)){
        const image=el('img');
        image.src=row.screenshot;
        image.alt=t('feedback.screenshot');
        item.append(image);
      }
      const state=select(statuses);
      state.value=row.status;
      const save=el('button',t('feedback.saveStatus'));
      save.type='button';
      save.onclick=async()=>{
        save.disabled=true;
        try{
          await api('beta_feedback?id=eq.'+encodeURIComponent(row.id),{account,method:'PATCH',body:{status:state.value}});
          save.textContent=t('feedback.saved');
        }catch{save.textContent=t('feedback.failed');}
        finally{save.disabled=false;}
      };
      item.append(state,save);
      dialog.append(item);
    }
  }catch{dialog.append(el('p',t('feedback.failed')));}
}

document.querySelectorAll('[data-open-feedback]').forEach(button=>button.addEventListener('click',openFeedback));
const admin=document.getElementById('feedback-inbox');
admin.addEventListener('click',inbox);
let revision=0;
async function checkModerator(){
  const run=++revision;
  admin.hidden=true;
  try{
    const account=await forumAccount();
    if(!account)return;
    const moderators=await api('forum_moderators?select=user_id&user_id=eq.'+encodeURIComponent(account.id),{account});
    if(run===revision)admin.hidden=!moderators.length;
  }catch{}
}
window.addEventListener('morelscout-account-change',checkModerator);
window.addEventListener('morelscout-member-identity',checkModerator);
void checkModerator();
