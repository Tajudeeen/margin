import { mount } from './modules/ui.js';
const root = document.querySelector('#app');
const status = document.querySelector('#offline-status');
const update = document.querySelector('#release-update');
function show(message, state = 'ready') {
  if (status) { status.textContent = message; status.dataset.state = state; }
  if (update) { update.hidden = state !== 'update'; if (update.hidden) update.open = false; }
}
mount(root);
if ('serviceWorker' in navigator && window.isSecureContext) {
  const ready = async () => {
    try {
      const registration = await navigator.serviceWorker.register('./sw.js');
      const updateMessage = () => show('A new Margin version is available.', 'update');
      const watch = worker => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) updateMessage();
        });
      };
      registration.addEventListener('updatefound', () => watch(registration.installing));
      watch(registration.installing);
      await navigator.serviceWorker.ready;
      if (registration.waiting && navigator.serviceWorker.controller) updateMessage();
      else show(navigator.serviceWorker.controller ? 'Offline application ready' : 'Offline application installed; reload once to enable', navigator.serviceWorker.controller ? 'ready' : 'info');
    } catch {
      show('Offline application unavailable. Keep a backup of your records.', 'warning');
    }
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => show('Offline application ready'));
  void ready();
} else {
  show('Offline application requires HTTPS or localhost.', 'warning');
}
