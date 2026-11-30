// Private, derived achievements. No coordinates or journal data leave the device.
import {speciesForName} from './community.js';
import {visitOutcome} from './observations.js';
export function achievements(entries, now=new Date()){
 const today=now.toLocaleDateString('sv-SE');
 const rows=entries.filter(e=>visitOutcome(e)==='found'&&['yellow','black','half'].includes(speciesForName(e.kind))&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.date<=today);
 const site=e=>Number.isFinite(Number(e.lat))&&Number.isFinite(Number(e.lon))&&e.lat!=null&&e.lon!=null?Math.round(Number(e.lat)*1000)+','+Math.round(Number(e.lon)*1000):null;
 const unique=new Map();for(const e of rows){const key=e.date+'|'+(site(e)||e.id);if(!unique.has(key))unique.set(key,e);}
 const finds=[...unique.values()],sites=new Set(finds.map(site).filter(Boolean)),years=[...new Set(finds.map(e=>e.date.slice(0,4)))].sort().reverse();
 const result=[];const add=(id,icon,names,descs,value,target,year=null,pending=false)=>result.push({id,icon,names,descs,value,target,year,pending,earned:!pending&&value>=target});
 add('first','🌱',['Erster Fund','First find','Première découverte'],['1 Morchelfund','1 morel find','1 découverte de morille'],finds.length,1);
 add('tracker','🔎',['Spurensucher','Tracker','Pisteur'],['5 Fundereignisse','5 find events','5 découvertes'],finds.length,5);
 add('habitat','🧭',['Habitatkundiger','Habitat explorer','Explorateur des habitats'],['10 Fundorte (ca. 100-m-Raster)','10 sites (approx. 100 m grid)','10 sites (grille d’environ 100 m)'],sites.size,10);
 add('expert','🥈',['Morchelkenner','Morel expert','Connaisseur de morilles'],['25 Fundereignisse','25 find events','25 découvertes'],finds.length,25);
 add('master','🏆',['Morchelmeister','Morel master','Maître des morilles'],['100 Fundereignisse','100 find events','100 découvertes'],finds.length,100);
 for(const year of [...new Set([String(now.getFullYear()),...years])]){
 const dates=finds.filter(e=>e.date.startsWith(year+'-')).map(e=>e.date).sort();
 const span=dates.length?Math.round((Date.parse(dates.at(-1))-Date.parse(dates[0]))/86400000):0;
 add('early','❄️',['Frühstarter','Early bird','Précoce'],['Vor 15. März; Bestätigung erforderlich','Before March 15; verification required','Avant le 15 mars ; validation requise'],Number(dates.some(d=>d.slice(5)<'03-15')),1,year,true);
 add('pioneer','🌅',['Frühlingspionier','Spring pioneer','Pionnier du printemps'],['Erster bestätigter Regionalfund','First verified regional find','Première découverte régionale validée'],0,1,year,true);
 add('late','🌇',['Spätzünder','Late bloomer','Tardif'],['Nach 15. Mai; Bestätigung erforderlich','After May 15; verification required','Après le 15 mai ; validation requise'],Number(dates.some(d=>d.slice(5)>'05-15')),1,year,true);
 add('endurance','📅',['Ausdauernder Sammler','Persistent forager','Cueilleur persévérant'],['60 Tage zwischen erstem und letztem Fund','60 days between first and last find','60 jours entre la première et la dernière découverte'],span,60,year);
 }
 add('veteran','🛡️',['Saisonveteran','Season veteran','Vétéran des saisons'],['3 Fundjahre','3 years with finds','3 années de découvertes'],years.length,3);
 add('legend','👑',['Morchellegende','Morel legend','Légende des morilles'],['5 Fundjahre','5 years with finds','5 années de découvertes'],years.length,5);
 return result;
}
export function renderAchievements(host,entries,language=document.documentElement.lang){
 const l=language.startsWith('fr')?2:language.startsWith('en')?1:0;
 const t=(a)=>a[l];const make=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
 const badges=achievements(entries);host.replaceChildren();
 host.append(make('h2',t(['Meine Erfolge','My achievements','Mes réussites'])),make('p',t(['Private Fundbuch-Abzeichen · selbst dokumentiert','Private journal badges · self-recorded','Badges privés du carnet · autodéclarés'])));
 const grid=make('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px';
 for(const b of badges){const tile=make('div');tile.style.cssText='border:1px solid '+(b.earned?'#b99b52':'#a0a49b')+';border-radius:12px;padding:12px;display:grid;gap:6px;'+(b.earned?'':'filter:grayscale(1);opacity:.75');const icon=make('span',b.icon);icon.style.fontSize='28px';const progress=make('progress');progress.max=b.target;progress.value=Math.min(b.target,b.value);progress.style.width='100%';tile.append(icon,make('strong',t(b.names)+(b.year?' '+b.year:'')),make('small',t(b.descs)),progress,make('small',b.pending?t(['Bestätigung noch nicht verfügbar','Verification not yet available','Validation pas encore disponible']):b.earned?t(['Freigeschaltet','Unlocked','Débloqué']):Math.min(b.target,b.value)+' / '+b.target));grid.append(tile);}
 host.append(grid);
}
