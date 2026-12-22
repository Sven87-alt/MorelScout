import {services} from './config.js';
const params=new URLSearchParams(location.hash.slice(1));
let token=params.get('type')==='recovery'?params.get('access_token'):null;
history.replaceState(null,'',location.pathname);
const form=document.getElementById('recovery-form'), status=document.getElementById('recovery-status');
async function request(path,method,body){
 const res=await fetch(services.memberUrl+path,{method,headers:{apikey:services.memberKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
 if(!res.ok)throw Error('Recovery request failed');
 return res;
}
async function init(){
 if(!token)throw Error('Invalid recovery link');
 await request('/auth/v1/user','GET');
 status.textContent='Vergib ein neues Passwort.';form.hidden=false;
}
init().catch(()=>{token=null;status.textContent='Der Wiederherstellungslink ist ungültig oder abgelaufen.';});
form.onsubmit=async e=>{
 e.preventDefault();if(!token)return;
 const password=document.getElementById('new-password'),repeat=document.getElementById('repeat-password'),button=form.querySelector('button');
 if(password.value!==repeat.value){status.textContent='Die Passwörter stimmen nicht überein.';return;}
 button.disabled=true;
 try{await request('/auth/v1/user','PUT',{password:password.value});token=null;form.reset();form.hidden=true;status.textContent='Passwort geändert. Du kannst dich jetzt mit dem neuen Passwort anmelden.';}
 catch{status.textContent='Passwort konnte nicht geändert werden. Bitte prüfe den Link und die Passwortanforderungen.';}
 finally{button.disabled=false;}
};
