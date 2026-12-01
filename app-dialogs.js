import {language} from './i18n.js';
const tr=(de,en,fr)=>language==='fr'?fr:language==='en'?en:de;
let queue=Promise.resolve();
function dialog(message,{mode='alert',destructive=false}={}){
 const run=()=>new Promise(resolve=>{
 const d=document.createElement('dialog');d.setAttribute('aria-label',message);d.style.cssText='position:fixed;inset:0;margin:auto;width:min(90vw,420px);max-width:90vw;box-sizing:border-box;background:#17382a;color:#eee8d8;border:1px solid #536e54;border-radius:20px;padding:24px;box-shadow:0 12px 50px #0009';
 const h=document.createElement('h2');h.textContent=destructive?tr('Löschen bestätigen','Confirm deletion','Confirmer la suppression'):mode==='alert'?tr('Hinweis','Notice','Information'):tr('Bitte bestätigen','Please confirm','Veuillez confirmer');h.style.cssText='color:#e5c373;margin:0 0 14px;font-size:1.25rem';
 const p=document.createElement('p');p.textContent=message;p.style.cssText='line-height:1.5;margin:0 0 20px;overflow-wrap:anywhere';
 const row=document.createElement('div');row.style.cssText='display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap';
 let input;if(mode==='prompt'){input=document.createElement('textarea');input.maxLength=500;input.rows=4;input.setAttribute('aria-label',message);input.style.cssText='width:100%;box-sizing:border-box;margin-bottom:16px;background:#11291f;color:#eee8d8;border:1px solid #536e54;border-radius:8px;padding:10px';}
 const finish=value=>{d.close();d.remove();resolve(value);};
 const buttons=mode==='alert'?[[tr('OK','OK','OK'),true]]:[[tr('Abbrechen','Cancel','Annuler'),false],[destructive?tr('Löschen','Delete','Supprimer'):tr('Bestätigen','Confirm','Confirmer'),true]];
 for(const [label,value] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='flex:1;padding:12px;border-radius:10px;border:1px solid #536e54;background:'+(value?(destructive?'#923e36':'#e5c373'):'#203d2e')+';color:'+(value&&!destructive?'#11291f':'#fff');b.onclick=()=>finish(mode==='prompt'?(value?input.value:null):value);row.append(b);}
 d.append(h,p);if(input)d.append(input);d.append(row);document.body.append(d);d.addEventListener('cancel',e=>{e.preventDefault();finish(mode==='prompt'?null:false);});d.showModal();(input||row.firstChild).focus();
 });const result=queue.then(run);queue=result.catch(()=>{});return result;
}
export const appConfirm=(message,destructive=false)=>dialog(message,{mode:'confirm',destructive});
export const appAlert=message=>dialog(message);
export const appPrompt=message=>dialog(message,{mode:'prompt'});
