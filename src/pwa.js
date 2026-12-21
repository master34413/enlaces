import { tr } from './i18n.js';
import { extension } from './extension/platform.js';
export function setupPwa() {
  if (extension) {
    document.querySelector('.pwa-panel').hidden = true;
    document.documentElement.style.setProperty('--pwa-clearance', '28px');
    return;
  }
  const status = document.querySelector('#pwa-status');
  const install = document.querySelector('#pwa-install');
  const update = document.querySelector('#pwa-update');
  const panel = status.closest('.pwa-panel');
  let statusTimer;
  const setStatus = (message, duration = 5000) => {
    clearTimeout(statusTimer);
    status.textContent = message;
    panel.removeAttribute('data-status-hidden');
    statusTimer = setTimeout(() => panel.setAttribute('data-status-hidden', ''), duration);
  };
  setStatus(status.textContent, 9000);
  let prompt;
  let registration;
  let offlineReady = false;

  const refresh = () => {
    update.hidden = !registration?.waiting;
    setStatus(offlineReady
      ? tr("Disponible sin conexión · Guardado en este dispositivo")
      : tr("Preparando uso sin conexión…"));
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
    install.hidden = false;
  });
  install.addEventListener('click', async () => {
    if (!prompt) return;
    const current = prompt;
    prompt = undefined;
    install.hidden = true;
    try {
      await current.prompt();
      await current.userChoice;
    } catch {
      setStatus(tr("Puedes instalar Organum desde el menú de tu navegador."));
    }
  });
  window.addEventListener('appinstalled', () => { install.hidden = true; prompt = undefined; });

  if (import.meta.env.DEV) {
    setStatus(tr("Modo desarrollo · Usa la versión compilada para instalar"));
    return;
  }
  if (!('serviceWorker' in navigator)) {
    setStatus(tr("Este navegador no permite preparar el uso sin conexión."), 9000);
    return;
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Preserve unfinished forms in other windows; they can reload when convenient.
    if (update.disabled) location.reload();
    else {
      offlineReady = true;
      refresh();
    }
  });
  update.addEventListener('click', () => {
    if (document.querySelector('#dialog')?.open) {
      setStatus(tr("Termina o cierra el formulario antes de actualizar."), 9000);
      return;
    }
    if (!registration?.waiting) return;
    update.disabled = true;
    registration.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
  });

  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((value) => {
    registration = value;
    const showUpdate = () => { update.hidden = !registration.waiting; };
    showUpdate();
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') showUpdate();
      });
    });
    return navigator.serviceWorker.ready;
  }).then(() => {
    offlineReady = true;
    refresh();
    // Request durable storage without treating a browser refusal as an app failure.
    return navigator.storage?.persist?.().catch(() => false);
  }).catch(() => {
    setStatus(tr("No se pudo preparar el uso sin conexión. Abre con el servidor encendido y recarga."), 9000);
  });

  window.addEventListener('online', () => { void registration?.update().catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void registration?.update().catch(() => {});
  });
}
