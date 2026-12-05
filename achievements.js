import {t as translateUi} from './i18n.js';
import {services} from './config.js';
import {forumAccount, memberSession} from './member-account.js';
// Private, derived achievements. No coordinates or journal data leave the device.
import {speciesForName} from './community.js';
import {visitOutcome} from './observations.js';
export function achievements(entries, now=new Date()){
 const today=now.toLocaleDateString('sv-SE');
 const rows=entries.filter(e=>visitOutcome(e)==='found'&&['yellow','black','halfFree'].includes(speciesForName(e.kind))&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.date<=today);
 const site=e=>Number.isFinite(Number(e.lat))&&Number.isFinite(Number(e.lon))&&e.lat!=null&&e.lon!=null?Math.round(Number(e.lat)*1000)+','+Math.round(Number(e.lon)*1000):null;
 const unique=new Map();for(const e of rows){const key=e.date+'|'+(site(e)||e.id);if(!unique.has(key))unique.set(key,e);}
 const finds=[...unique.values()],sites=new Set(finds.map(site).filter(Boolean)),years=[...new Set(finds.map(e=>e.date.slice(0,4)))].sort().reverse();
 const publicFinds=finds.filter(e=>e.visibility==='approximate'&&e.publicVerified===true); const result=[];const add=(id,icon,names,descs,value,target,year=null,pending=false)=>result.push({id,icon,names,descs,value,target,year,pending,earned:!pending&&value>=target});
 add('first','🌱',['Erster Fund','First find','Première découverte'],['1 Morchelfund','1 morel find','1 découverte de morille'],finds.length,1);
 add('tracker','🔎',['Spurensucher','Tracker','Pisteur'],['5 Fundereignisse','5 find events','5 découvertes'],finds.length,5);
 add('habitat','🧭',['Habitatkundiger','Habitat explorer','Explorateur des habitats'],['10 Fundorte (ca. 100-m-Raster)','10 sites (approx. 100 m grid)','10 sites (grille d’environ 100 m)'],sites.size,10);
 add('expert','🥈',['Morchelkenner','Morel expert','Connaisseur de morilles'],['25 Fundereignisse','25 find events','25 découvertes'],finds.length,25);
 add('master','🏆',['Morchelmeister','Morel master','Maître des morilles'],['100 Fundereignisse','100 find events','100 découvertes'],finds.length,100);
 // Permanent achievements: historical entries count across all seasons, without year duplicates.
 const spans=years.map(year=>{
  const dates=finds.filter(e=>e.date.startsWith(year+'-')).map(e=>e.date).sort();
  return dates.length?Math.round((Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000):0;
 });
 const maxSeasonSpan=Math.max(0,...spans);
 add('early','❄️',['Frühstarter','Early bird','Précoce'],['Vor 15. März; Bestätigung erforderlich','Before March 15; verification required','Avant le 15 mars ; validation requise'],Number(publicFinds.some(e=>e.date.slice(5)<'03-15')),1,null,true);
 add('pioneer','🌅',['Frühlingspionier','Spring pioneer','Pionnier du printemps'],['Erster bestätigter Regionalfund','First verified regional find','Première découverte régionale validée'],0,1,null,true);
 add('late','🌇',['Spätzünder','Late bloomer','Tardif'],['Nach 15. Mai; Bestätigung erforderlich','After May 15; verification required','Après le 15 mai ; validation requise'],Number(publicFinds.some(e=>e.date.slice(5)>'05-15')),1,null,true);
 add('endurance','📅',['Ausdauernder Sammler','Persistent forager','Cueilleur persévérant'],['60 Tage zwischen erstem und letztem Fund einer Saison','60 days between first and last find in one season','60 jours entre la première et la dernière découverte d’une saison'],maxSeasonSpan,60);
 add('veteran','🛡️',['Saisonveteran','Season veteran','Vétéran des saisons'],['3 Fundjahre','3 years with finds','3 années de découvertes'],years.length,3);
 add('legend','👑',['Morchellegende','Morel legend','Légende des morilles'],['5 Fundjahre','5 years with finds','5 années de découvertes'],years.length,5);
 const community=[
 ['community-first','Community-Entdecker','Community explorer','Explorateur communautaire',1],
 ['researcher','Naturforscher','Naturalist','Naturaliste',10],
 ['cartographer','Habitatkartograf','Habitat cartographer','Cartographe des habitats',10],
 ['ambassador','Forschungsbotschafter','Research ambassador','Ambassadeur scientifique',50],
 ['community-pioneer','MorelScout-Pionier','MorelScout pioneer','Pionnier MorelScout',100]];
 for(const [id,de,en,fr,target] of community)add(id,'🌐',[de,en,fr],['Bestätigte öffentliche Funde erforderlich','Verified public finds required','Découvertes publiques validées requises'],0,target,null,true);
 return result;
}
export function badgeSymbol(id,earned=true,size=56){
 const paths={'community-first':'M32 13A19 19 0 1 0 32 51A19 19 0 1 0 32 13 M13 32H51 M32 13Q14 32 32 51 M32 13Q50 32 32 51',researcher:'M25 14L39 28 M22 17L28 11 M33 26L26 33 M26 33Q17 44 38 46 M15 50H49',cartographer:'M13 18L25 13L39 18L51 13V46L39 51L25 46L13 51Z M25 13V46 M39 18V51',ambassador:'M14 25L44 14V42L14 33Z M20 35L25 49H32L28 37 M49 23L55 19 M49 33L55 37','community-pioneer':'M32 12L38 25L52 27L42 37L44 51L32 44L20 51L22 37L12 27L26 25Z',first:'M32 43V23 M32 33Q12 33 16 17Q32 17 32 33 M32 26Q33 12 48 15Q49 29 32 30',tracker:'M39 39L49 49 M41 28A13 13 0 1 1 15 28A13 13 0 1 1 41 28',habitat:'M32 12L45 45L32 39L19 45Z M32 12V39',expert:'M22 14L32 29L42 14 M32 29A11 11 0 1 0 32 51A11 11 0 1 0 32 29',master:'M22 15H42V29Q42 40 32 40Q22 40 22 29Z M22 19H15V25Q15 34 24 34 M42 19H49V25Q49 34 40 34 M32 40V49 M23 49H41',early:'M32 14V50 M16 23L48 41 M16 41L48 23',pioneer:'M13 43H51 M20 39A12 12 0 0 1 44 39 M32 13V22 M15 23L21 29 M49 23L43 29',late:'M13 43H51 M20 39A12 12 0 0 1 44 39 M32 14V26 M26 20L32 26L38 20',endurance:'M17 20H47V48H17Z M17 28H47 M24 15V24 M40 15V24 M24 37L30 43L41 32',veteran:'M32 13L46 19V33Q46 43 32 51Q18 43 18 33V19Z M24 32L30 38L41 25',legend:'M15 22L24 33L32 17L40 33L49 22L44 46H20Z'};
 const color=!earned?'#77857d':['first','tracker'].includes(id)?'#c28b61':['habitat','expert','endurance'].includes(id)?'#c0c9cc':'#e5c373';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');
 for(const [d,fill,w] of [['M32 2L59 17V47L32 62L5 47V17Z','#19372a',2],['M32 7L54 20V44L32 57L10 44V20Z','none',.7],[paths[id]||paths.first,'none',2]]){const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',d);p.setAttribute('fill',fill);p.setAttribute('stroke',color);p.setAttribute('stroke-width',w);p.setAttribute('stroke-linejoin','round');p.setAttribute('stroke-linecap','round');svg.append(p);}return svg;
}
const describeBadge = (badge, language, fallback) => {
  if (language !== 'tr') return fallback(badge.descs);
  const individual = ['first','tracker','habitat','expert','master','early','pioneer','late','endurance','veteran','legend'].includes(badge.id);
  return translateUi(individual ? 'tr.badge.'+badge.id+'Desc' : 'tr.badge.publicDesc');
};
const nameBadge = (badge, language, fallback) => language === 'tr'
  ? translateUi('tr.badge.'+badge.id)
  : fallback(badge.names);

export function renderAchievements(host,entries,language=document.documentElement.lang){
 const l=language==='tr'?3:language.startsWith('fr')?2:language.startsWith('en')?1:0,t=a=>a[l],make=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
 const badges=achievements(entries),earned=badges.filter(b=>b.earned),profile=host.id==='profile-achievements';host.replaceChildren();
 const panel=make('details');panel.open=profile;if(profile){const summary=host.parentElement?.querySelector(':scope > summary');if(summary){let count=summary.querySelector('.profile-count');if(!count){count=make('span');count.className='profile-count';count.style.cssText='color:#b4c6b8;font-size:.8rem;font-weight:400';summary.insertBefore(count,summary.lastChild);}count.textContent=earned.length+' / '+badges.length;}}panel.append(make('summary',t(['Meine Erfolge','My achievements','Mes réussites', translateUi('tr.badge.title')])+' · '+earned.length+'/'+badges.length));
 const grid=make('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0';
 const detail=make('dialog');detail.style.cssText='max-width:min(85vw,360px);background:#10271b;color:#f5f2e7;border:1px solid #e5c373;border-radius:12px;padding:18px';const detailTitle=make('h3'),detailText=make('p'),close=make('button',t(['Schließen','Close','Fermer', translateUi('tr.badge.close')]));close.type='button';close.onclick=()=>detail.close();detail.append(detailTitle,detailText,close);
 for(const b of badges){const tile=make('button');tile.type='button';tile.style.cssText='min-width:0;padding:5px 2px;background:transparent;border:0;display:grid;justify-items:center;gap:4px;color:'+(b.earned?'#e5c373':'#a1afa5');const name=make('span',nameBadge(b,language,t)+(b.year?' '+b.year:''));name.style.cssText='font-size:.72rem;overflow-wrap:anywhere;text-align:center';tile.append(badgeSymbol(b.id,b.earned),name,make('small',Math.min(b.target,b.value)+' / '+b.target));tile.onclick=()=>{detailTitle.textContent=nameBadge(b,language,t);detailText.textContent=describeBadge(b,language,t)+' · '+t(['Fortschritt','Progress','Progression', translateUi('tr.badge.progress')])+': '+Math.min(b.target,b.value)+' / '+b.target+(b.id==='tracker'?t(['. Morchelfunde an unterschiedlichen Tagen oder Standorten zählen; Veröffentlichung nicht erforderlich.','. Morel finds on different days or sites count; publication not required.','. Les découvertes à des dates ou lieux différents comptent ; publication non requise.', translateUi('tr.badge.criteria')]):'')+(b.pending?' · '+t(['Bestätigung ausstehend','Verification pending','Validation en attente', translateUi('tr.badge.pending')]):'');detail.showModal();};grid.append(tile);}
 panel.append(grid,detail);host.append(panel);
 renderShowcase(panel,entries,language,profile).catch(error=>{console.warn(error);if(profile)panel.append(make('small',t(['Abzeichensynchronisierung fehlgeschlagen','Badge sync failed','Échec de synchronisation', translateUi('tr.badge.syncFailed')])));});
}
export async function renderShowcase(host,entries,language,profile){
 const l=language==='tr'?3:language.startsWith('fr')?2:language.startsWith('en')?1:0,t=a=>a[l];const owner=memberSession()?.userId;if(!owner)return;const account=await forumAccount().catch(()=>null);const active=()=>host.isConnected&&account?.id===owner&&memberSession()?.userId===owner;if(!active())return;
 const endpoint=services.memberUrl+'/rest/v1/member_achievement_showcase',headers={apikey:services.memberKey,Authorization:'Bearer '+account?.token||'','Content-Type':'application/json'};
 let previous=[];try{if(!account)throw Error('Offline');const response=await fetch(endpoint+'?select=badges&user_id=eq.'+encodeURIComponent(account.id),{headers});if(!response.ok)throw Error('HTTP '+response.status);
 previous=(await response.json())[0]?.badges||[];}catch(error){console.warn(error);}
 if(!active())return;
 const allowed=achievements(entries).filter(b=>!b.year&&(b.earned||previous.includes(b.id)));
 const ids=allowed.map(b=>b.id),selected=new Set(ids.length<=3?ids:[...previous.filter(id=>ids.includes(id)),...ids.filter(id=>!previous.includes(id))].slice(0,3));
 async function save(){if(!active())return;const next=[...selected];const res=await fetch(endpoint+'?on_conflict=user_id',{method:'POST',headers:{...headers,Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:account.id,badges:next})});if(!res.ok)throw Error('HTTP '+res.status);window.dispatchEvent(new Event('morelscout-achievements-changed'));}
 if(!profile||!host.isConnected){if(JSON.stringify(previous)!==JSON.stringify([...selected]))await save();return;}
 const previewId='profile-badge-preview';document.getElementById(previewId)?.remove();document.getElementById('profile-badge-heading')?.remove();const preview=document.createElement('article');preview.id=previewId;preview.className='card';const heading=document.createElement('h3');heading.textContent=t(['Meine Profilabzeichen','My profile badges','Mes badges de profil', translateUi('tr.badge.myProfile')]);heading.id='profile-badge-heading';heading.textContent='♧  '+heading.textContent;const strip=document.createElement('div');strip.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center';function paint(){strip.replaceChildren();for(let i=0;i<3;i++){const id=[...selected][i],b=allowed.find(x=>x.id===id),tile=document.createElement('div');tile.style.cssText='display:grid;justify-items:center;gap:4px';const label=document.createElement('small');label.textContent=b?nameBadge(b,language,t):t(['Freier Platz','Empty slot','Emplacement libre', translateUi('tr.badge.empty')]);if(b)tile.append(badgeSymbol(b.id,true,52));else{const empty=document.createElement('span');empty.textContent='+';empty.style.cssText='display:grid;place-items:center;width:52px;height:52px;background:#526b55;clip-path:polygon(50% 0,95% 25%,95% 75%,50% 100%,5% 75%,5% 25%);color:#11291f';tile.append(empty);}tile.append(label);strip.append(tile);}}paint();preview.append(strip);document.getElementById('member-account')?.after(heading,preview);

 if(JSON.stringify(previous)!==JSON.stringify([...selected]))try{await save();}catch(error){console.warn(error);}
 if(!active())return;

 const section=document.createElement('section'),title=document.createElement('h3');title.textContent=t(['Profilabzeichen','Profile badges','Badges du profil', translateUi('tr.badge.profile')]);section.append(title);
 const note=document.createElement('p');note.textContent=t(['Bis zu drei Abzeichen werden automatisch angezeigt.','Up to three badges are displayed automatically.','Trois badges au maximum sont affichés automatiquement.', translateUi('tr.badge.limit')]);section.append(note);
 for(const b of allowed){const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:8px';const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(b.id);input.disabled=ids.length<=3;input.onchange=()=>{if(input.checked&&selected.size>=3){input.checked=false;return;}if(input.checked)selected.add(b.id);else selected.delete(b.id);};label.append(input,badgeSymbol(b.id,true,30),document.createTextNode(nameBadge(b,language,t)));section.append(label);}
 if(ids.length>3){const button=document.createElement('button');button.type='button';button.textContent=t(['Profilabzeichen speichern','Save profile badges','Enregistrer les badges', translateUi('tr.badge.save')]);button.onclick=async()=>{if(selected.size!==3)return;button.disabled=true;try{await save();paint();button.textContent=t(['Gespeichert','Saved','Enregistré', translateUi('tr.badge.saved')]);}catch(e){button.textContent=e.message;}finally{button.disabled=false;}};section.append(button);}host.append(section);
}
