import {readLocation} from './location-state.js';

export const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
// Start the pinned map runtime in parallel with the app module graph.
let leaflet;
let preconnected = false;

export function prepareLeaflet(radar = false) {
  if (radar && !preconnected) {
    const connection = document.createElement('link');
    connection.rel = 'preconnect';
    connection.href = 'https://tile.openstreetmap.org';
    document.head.append(connection);
    preconnected = true;
  }
  if (leaflet) return leaflet;

  const styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = 'vendor/leaflet/leaflet.css';
  const script = document.createElement('script');
  script.src = 'vendor/leaflet/leaflet.js';
  script.fetchPriority = 'high';
  const loaded = element => new Promise((resolve,reject) => {
    element.onload = resolve;
    element.onerror = reject;
    document.head.append(element);
  });
  leaflet = Promise.all([loaded(styles),loaded(script)]).catch(error => {
    styles.remove();
    script.remove();
    leaflet = undefined;
    throw error;
  });
  return leaflet;
}

function preloadCenterTile() {
  const {center:[lat,lon],zoom} = readLocation();
  const scale = 2 ** zoom;
  const radians = Math.max(-85.0511287798,Math.min(85.0511287798,lat)) * Math.PI / 180;
  const x = Math.floor((lon+180)/360*scale) % scale;
  const y = Math.max(0,Math.min(scale-1,Math.floor((1-Math.asinh(Math.tan(radians))/Math.PI)/2*scale)));
  const preload = document.createElement('link');
  preload.rel = 'preload';
  preload.as = 'image';
  preload.fetchPriority = 'high';
  preload.href = tileUrl.replace('{z}',zoom).replace('{x}',x).replace('{y}',y);
  document.head.append(preload);
}

const initialRoute = location.hash;
if (!initialRoute || initialRoute === '#radar') preloadCenterTile();
if (!initialRoute || initialRoute === '#radar' || initialRoute === '#fundbuch') {
  prepareLeaflet(initialRoute !== '#fundbuch').catch(() => {});
}
