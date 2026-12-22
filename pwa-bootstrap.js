(() => {
  const marker = document.querySelector('meta[name="morelscout-shell"]');
  const version = marker.content;
  const serviceWorker = navigator.serviceWorker;
  const edited = new Set();
  let registration, updateStarted = 0, pendingReload, retry;

  document.addEventListener('input', event => {
    const field = event.target;
    if (field.matches?.('textarea, input:not([type=hidden]):not([type=search]), select') && field.form) {
      edited.add(field.form);
    }
  });
  document.addEventListener('reset', event => edited.delete(event.target));

  function reloadOnce(key) {
    try {
      if (sessionStorage.getItem('morelscout.shell.reload') === key) return;
      sessionStorage.setItem('morelscout.shell.reload', key);
    } catch { return; }
    location.reload();
  }

  function applyUpdate() {
    clearTimeout(retry);
    if (!pendingReload || document.hidden) return;
    if (document.querySelector('dialog[open], #entry-form:not([hidden])') ||
        [...edited].some(form => form.isConnected && form.getClientRects().length)) {
      retry = setTimeout(applyUpdate, 3000);
      return;
    }
    reloadOnce(pendingReload);
  }

  function checkUpdate(force = false) {
    if (!registration || document.hidden || !navigator.onLine) return;
    const now = Date.now();
    if (!force && now - updateStarted < 60000) return;
    updateStarted = now;
    registration.update().catch(() => { /* Keep the active offline shell. */ });
  }

  function readControllerVersion() {
    serviceWorker.controller?.postMessage({type:'morelscout-shell-version'});
  }

  if (serviceWorker) {
    serviceWorker.addEventListener('message', event => {
      if (event.source !== serviceWorker.controller || event.data?.type !== 'morelscout-shell-version') return;
      if (event.data.version !== version) {
        pendingReload = 'update:'+event.data.version;
        applyUpdate();
      } else if (document.querySelector('main[data-startup-fallback]:not([data-routed])')) {
        pendingReload = 'recovery:'+version;
        applyUpdate();
      }
    });
    serviceWorker.addEventListener('controllerchange', readControllerVersion);
    serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(active => {
      registration = active;
      readControllerVersion();
      checkUpdate();
    }).catch(error => console.warn('Offline mode unavailable',error));
    document.addEventListener('visibilitychange', () => {applyUpdate();checkUpdate();});
    window.addEventListener('pageshow', () => {applyUpdate();checkUpdate();});
    window.addEventListener('focus', () => checkUpdate());
    window.addEventListener('online', () => checkUpdate(true));
    setInterval(checkUpdate, 5*60000);
    window.addEventListener('load', () => {
      setTimeout(() => serviceWorker.controller?.postMessage('cache-original-photos'),15000);
    }, {once:true});
  }

  // Local diagnostic display; no telemetry or user data is transmitted.
  const profile = document.getElementById('profil');
  if (profile) {
    const details = document.createElement('details');
    details.className = 'card';
    const summary = document.createElement('summary');
    summary.textContent = 'Technische Diagnose / Diagnostics';
    const output = document.createElement('pre');
    output.style.whiteSpace = 'pre-wrap';
    let workerVersion = 'unknown', maxTouches = 0, moves = 0, cancels = 0;
    function render() {
      const mode = ['standalone','fullscreen','minimal-ui','browser'].find(m => matchMedia('(display-mode: '+m+')').matches) || 'unknown';
      output.textContent = ['Build: '+version,'Worker: '+workerVersion,'Mode: '+mode,'Android referrer: '+document.referrer.startsWith('android-app://'),'CSS zoom: '+CSS.supports('zoom','2'),'Touches: '+maxTouches,'Pinch moves: '+moves,'Touch cancels: '+cancels,'Viewport scale: '+(window.visualViewport?.scale || 1)].join('\n');
    }
    details.append(summary,output);
    profile.append(details);
    details.addEventListener('toggle',()=>{render();readControllerVersion();});
    serviceWorker?.addEventListener('message',event=>{
      if(event.source===serviceWorker.controller && event.data?.type==='morelscout-shell-version'){workerVersion=event.data.version;render();}
    });
    document.addEventListener('touchstart',event=>{maxTouches=Math.max(maxTouches,event.touches.length);if(details.open)render();},{capture:true,passive:true});
    document.addEventListener('touchmove',event=>{if(event.touches.length===2)moves++;if(details.open)render();},{capture:true,passive:true});
    document.addEventListener('touchcancel',()=>{cancels++;if(details.open)render();},{capture:true,passive:true});
    render();
  }

  // Keep the static start view usable if the application module cannot boot.
  setTimeout(() => {
    const main = document.querySelector('main');
    if (!main || main.hasAttribute('data-routed')) return;
    for (const section of main.querySelectorAll(':scope > section')) section.hidden = section.id !== 'start';
    main.setAttribute('data-startup-fallback','');
    document.getElementById('startup-splash')?.classList.add('startup-ready');
    readControllerVersion();
    checkUpdate(true);
  }, 8000);
})();
