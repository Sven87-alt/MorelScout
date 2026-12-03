// Merge colliding groups using cached geographic sums, preserving all records.
export function mergeMapGroups(cells, pointOf, project, min=28){
 const groups=Array.from(cells,items=>{
  let lat=0,lng=0;for(const item of items){const p=pointOf(item);lat+=p[0];lng+=p[1];}
  return {items:items.slice(),lat,lng,p:project([lat/items.length,lng/items.length])};
 });
 let changed=true;
 while(changed){
  changed=false;const grid=new Map();
  for(let i=0;i<groups.length;i++){
   const g=groups[i];if(!g)continue;
   const x=Math.floor(g.p.x/min),y=Math.floor(g.p.y/min);
   let match=-1,best=min*min;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const j of grid.get((x+dx)+'/'+(y+dy))||[]){
    const h=groups[j];if(!h)continue;const d=(g.p.x-h.p.x)**2+(g.p.y-h.p.y)**2;
    if(d<best){best=d;match=j;}
   }
   if(match>=0){const h=groups[match];for(const item of g.items)h.items.push(item);h.lat+=g.lat;h.lng+=g.lng;h.p=project([h.lat/h.items.length,h.lng/h.items.length]);groups[i]=null;changed=true;}
   else{const key=x+'/'+y;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i);}
  }
 }
 return groups.filter(Boolean).map(g=>g.items);
}
