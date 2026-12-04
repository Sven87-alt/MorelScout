import {mushroomIcon,isMorel} from './map-info.js';
// Shared map pin artwork; tip marks the actual coordinate.
export function morelPin(L,color,{dashed=false,offset=[0,0],kind='morel',speciesCode}={}) {
  const safe=/^#[0-9a-f]{6}$/i.test(color)?color:'#858d89';
  if(kind==='morel'||kind==='other'){
    const html='<span style="display:grid;place-items:center;width:36px;height:36px;box-sizing:border-box;border:2px '+(dashed?'dashed':'solid')+' '+safe+';border-radius:50%;position:relative;background:#142a20;box-shadow:0 2px 5px #0006">'+mushroomIcon(kind==='other'?'other':speciesCode||'unknown').replace('width="46" height="55"','width="29" height="29"')+'<i style="position:absolute;top:31px;left:11px;width:10px;height:10px;background:'+safe+';transform:rotate(45deg);z-index:-1"></i></span>';
    return L.divIcon({className:'morel-map-pin',html,iconSize:[36,42],iconAnchor:[18-offset[0],41-offset[1]],popupAnchor:[offset[0],offset[1]-40]});
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 44" width="24" height="30" aria-hidden="true"><path d="M18 42C12 33 2 24 2 17A16 16 0 1 1 34 17C34 24 24 33 18 42Z" fill="'+safe+'" stroke="white" stroke-width="2" '+(dashed?'stroke-dasharray="4 2"':'')+'/><path d="M16 23L15 29H21L20 23M18 5C13 6 8 15 11 20Q18 25 25 20C28 15 23 6 18 5Z" fill="white"/><path d="M15 10L21 14 14 19M21 9L16 14 23 19M12 16H24" fill="none" stroke="'+safe+'" stroke-width="1.4"/></svg>';
  const artwork=kind==='other'?'<path d="M16 19L15 27Q18 29 21 27L20 19Z M7 18C8 4 28 4 29 18Q18 22 7 18Z" fill="white"/><path d="M10 18Q18 15 26 18" fill="none" stroke="'+safe+'" stroke-width="1.2"/>':kind==='none'?'<path d="M12 11L24 23M24 11L12 23" stroke="white" stroke-width="3" stroke-linecap="round"/>':null;
  const html=artwork?svg.replace(/<path d="M16 23[\s\S]*?<\/svg>/,artwork+'</svg>'):svg;
  return L.divIcon({className:'morel-map-pin',html,iconSize:[24,30],iconAnchor:[12-offset[0],28-offset[1]],popupAnchor:[offset[0],offset[1]-25]});
}
