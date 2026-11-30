// Local-only forum prototype. No network or authentication.
const root=document.getElementById('forum-beta');
const key='morelscout-forum-beta-v1';
const en=document.documentElement.lang.startsWith('en');
const tr=(de,enText)=>en?enText:de;
const cats=[tr('Aktuelle Morchelsaison','Morel season'),tr('Fundberichte','Find reports'),tr('Bestimmungshilfe','Identification help'),tr('Lebensräume und Zeigerpflanzen','Habitats and indicator plants'),tr('Allgemeines','General')];
let topics=[],category=0,selected=null;
try{const data=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(data))topics=data;}catch{}
function el(tag,txt){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;}
function button(txt,fn){const b=el('button',txt);b.type='button';b.onclick=fn;return b;}
function save(next){try{localStorage.setItem(key,JSON.stringify(next));topics=next;render();return true;}catch{alert(tr('Speichern fehlgeschlagen.','Saving failed.'));return false;}}
function field(form,label,tag,max){const l=el('label',label),f=el(tag);f.required=true;f.maxLength=max;l.append(f);form.append(l);return f;}
function editor(parent,initial,onSave){const f=el('form');const body=field(f,tr('Beitrag','Post'),'textarea',4000);body.value=initial;f.append(el('button',tr('Speichern','Save')));f.onsubmit=e=>{e.preventDefault();if(body.value.trim())onSave(body.value.trim());};parent.append(f);}
function render(){root.replaceChildren();const h=el('h2',tr('Forum – Beta','Forum – Beta'));root.append(h,el('p',tr('Lokaler Testbetrieb: Beiträge sind nur in diesem Browser sichtbar. Keine echten Benutzerkonten.','Local test: posts are visible only in this browser. No real accounts.')));
const nav=el('div');nav.className='forum-categories';cats.forEach((name,i)=>{const b=button(name,()=>{category=i;selected=null;render();});b.setAttribute('aria-pressed',String(category===i));nav.append(b);});root.append(nav);
const topic=topics.find(t=>t.id===selected);
if(topic){root.append(button(tr('Zur Themenübersicht','Back to topics'),()=>{selected=null;render();}),el('h3',topic.title));
for(const p of topic.posts){const card=el('article');card.className='card forum-post';card.append(el('strong',p.author),el('small',new Date(p.time).toLocaleString()),el('p',p.body));card.append(button(tr('Bearbeiten','Edit'),()=>editor(card,p.body,body=>save(topics.map(t=>t.id===topic.id?{...t,posts:t.posts.map(x=>x.id===p.id?{...x,body}:x)}:t)))),button(tr('Löschen','Delete'),()=>{if(!confirm(tr('Beitrag löschen?','Delete post?')))return;if(p.id===topic.posts[0].id){selected=null;save(topics.filter(t=>t.id!==topic.id));}else save(topics.map(t=>t.id===topic.id?{...t,posts:t.posts.filter(x=>x.id!==p.id)}:t));}));root.append(card);}
const f=el('form');const a=field(f,tr('Testname','Test name'),'input',40),b=field(f,tr('Antwort','Reply'),'textarea',4000);f.append(el('button',tr('Antwort veröffentlichen','Post reply')));f.onsubmit=e=>{e.preventDefault();if(a.value.trim()&&b.value.trim())save(topics.map(t=>t.id===topic.id?{...t,posts:[...t.posts,{id:crypto.randomUUID(),author:a.value.trim(),body:b.value.trim(),time:Date.now()}]}:t));};root.append(f);return;}
const list=topics.filter(t=>t.category===category);root.append(el('h3',cats[category]));if(!list.length)root.append(el('p',tr('Noch keine Themen.','No topics yet.')));for(const t of list){const b=button(t.title+' · '+(t.posts.length-1)+' '+tr('Antworten','replies'),()=>{selected=t.id;render();});b.className='forum-topic';root.append(b);}
const f=el('form');f.append(el('h3',tr('Neues Thema','New topic')));const a=field(f,tr('Testname','Test name'),'input',40),title=field(f,tr('Titel','Title'),'input',120),body=field(f,tr('Beitrag','Post'),'textarea',4000);f.append(el('button',tr('Thema erstellen','Create topic')));f.onsubmit=e=>{e.preventDefault();if(!a.value.trim()||!title.value.trim()||!body.value.trim())return;const id=crypto.randomUUID();selected=id;save([{id,category,title:title.value.trim(),posts:[{id:crypto.randomUUID(),author:a.value.trim(),body:body.value.trim(),time:Date.now()}]},...topics]);};root.append(f);if(category===2)root.append(el('p',tr('Keine Verzehrfreigabe durch Forumsbeiträge.','Forum posts cannot establish edibility.')));}
if(root)render();
