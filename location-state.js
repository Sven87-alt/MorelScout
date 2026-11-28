const key = 'morelscout.search-location.v1';
const defaults = {point:[49.12,8.85], center:[49.12,8.85], zoom:11, radius:10, source:'manual', label:''};

export function validCoordinates(value) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)
    && Math.abs(value[0]) <= 90 && Math.abs(value[1]) <= 180;
}

export function normalizeLocation(value) {
  if (!validCoordinates(value?.point)) return {...defaults};
  return {
    point:value.point,
    center:validCoordinates(value.center) ? value.center : value.point,
    zoom:Number.isInteger(value.zoom) && value.zoom >= 0 && value.zoom <= 19 ? value.zoom : defaults.zoom,
    radius:Number.isInteger(value.radius) && value.radius >= 1 && value.radius <= 25 ? value.radius : defaults.radius,
    source:value.source === 'gps' ? 'gps' : 'manual',
    label:typeof value.label === 'string' ? value.label.slice(0,400) : '',
  };
}

export function readLocation() {
  try { return normalizeLocation(JSON.parse(localStorage.getItem(key))); }
  catch { return normalizeLocation(null); }
}

export function saveLocation(value) {
  try { localStorage.setItem(key,JSON.stringify(value)); }
  catch { /* The current view still works without persistent storage. */ }
}
