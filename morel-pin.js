// Shared map pin artwork; tip marks the actual coordinate.
export function morelPin(L,color,{dashed=false,offset=[0,0]}={}) {
  const safe=/^#[0-9a-f]{6}$/i.test(color)?color:'#858d89';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 44" width="30" height="37" aria-hidden="true"><path d="M18 42C12 33 2 24 2 17A16 16 0 1 1 34 17C34 24 24 33 18 42Z" fill="'+safe+'" stroke="white" stroke-width="2" '+(dashed?'stroke-dasharray="4 2"':'')+'/><path d="M16 23L15 29H21L20 23M18 5C13 6 8 15 11 20Q18 25 25 20C28 15 23 6 18 5Z" fill="white"/><path d="M15 10L21 14 14 19M21 9L16 14 23 19M12 16H24" fill="none" stroke="'+safe+'" stroke-width="1.4"/></svg>';
  return L.divIcon({className:'morel-map-pin',html:svg,iconSize:[30,37],iconAnchor:[15-offset[0],35-offset[1]],popupAnchor:[offset[0],offset[1]-30]});
}
