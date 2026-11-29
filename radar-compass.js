import {t} from './i18n.js';

export function compassHeading(event, screenAngle = 0) {
  const safariHeading = event.webkitCompassHeading;
  let heading;
  if (Number.isFinite(safariHeading) && safariHeading >= 0 && safariHeading <= 360
      && !(event.webkitCompassAccuracy < 0)) {
    heading = safariHeading;
  } else if ((event.absolute === true || event.type === 'deviceorientationabsolute') && Number.isFinite(event.alpha)) {
    heading = -event.alpha;
  } else {
    return null;
  }
  return ((heading + screenAngle) % 360 + 360) % 360;
}

export function installRadarCompass(leaflet, map) {
  const control = leaflet.control({position:'topright'});
  const container = document.createElement('div');
  container.className = 'radar-compass';
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label',t('compass.toggle'));
  button.setAttribute('aria-pressed','false');
  const north = document.createElement('span');
  const needle = document.createElement('span');
  north.textContent = 'N';
  north.setAttribute('aria-hidden','true');
  needle.className = 'radar-compass-needle';
  needle.setAttribute('aria-hidden','true');
  button.append(north,needle);
  const status = document.createElement('span');
  status.className = 'radar-compass-status';
  status.setAttribute('role','status');
  container.append(button,status);
  leaflet.DomEvent.disableClickPropagation(container);
  leaflet.DomEvent.disableScrollPropagation(container);

  let activation;
  let timeout;
  let lastReading;
  const showStatus = key => {
    const message = t('compass.'+key);
    status.textContent = message;
    button.title = message;
  };
  function draw() {
    if (!lastReading) return;
    const rawAngle = window.screen.orientation?.angle ?? window.orientation;
    const heading = compassHeading(lastReading,Number.isFinite(rawAngle) ? rawAngle : 0);
    if (heading === null) return;
    needle.style.transform = 'rotate('+Math.round(heading)+'deg)';
  }
  function onOrientation(event) {
    if (compassHeading(event) === null) return;
    if (!lastReading) {
      clearTimeout(timeout);
      showStatus('active');
    }
    lastReading = event;
    draw();
  }
  const screenOrientation = window.screen.orientation;
  function disable() {
    activation = undefined;
    clearTimeout(timeout);
    window.removeEventListener('deviceorientationabsolute',onOrientation);
    window.removeEventListener('deviceorientation',onOrientation);
    window.removeEventListener('orientationchange',draw);
    screenOrientation?.removeEventListener?.('change',draw);
    lastReading = undefined;
    button.setAttribute('aria-pressed','false');
    needle.style.transform = '';
    showStatus('north');
  }
  button.onclick = async () => {
    if (activation) {
      disable();
      return;
    }
    const current = activation = {};
    button.setAttribute('aria-pressed','true');
    const Orientation = window.DeviceOrientationEvent;
    if (!window.isSecureContext || !Orientation) {
      showStatus('unavailable');
      return;
    }
    showStatus('waiting');
    try {
      if (typeof Orientation.requestPermission === 'function') {
        const permission = await Orientation.requestPermission(true);
        if (activation !== current) return;
        if (permission !== 'granted') {
          showStatus('denied');
          return;
        }
      }
    } catch {
      if (activation === current) showStatus('unavailable');
      return;
    }
    window.addEventListener('deviceorientationabsolute',onOrientation);
    window.addEventListener('deviceorientation',onOrientation);
    window.addEventListener('orientationchange',draw);
    screenOrientation?.addEventListener?.('change',draw);
    timeout = setTimeout(() => showStatus('unavailable'),3000);
  };
  showStatus('north');
  control.onAdd = () => container;
  control.onRemove = disable;
  control.addTo(map);
  return {disable};
}
