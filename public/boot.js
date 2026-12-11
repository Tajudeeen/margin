import { mount } from './modules/ui.js';
const root = document.querySelector('#app');
const status = document.querySelector('#offline-status');
function show(message) { if (status) status.textContent = message; }
mount(root);
if ('serviceWorker' in navigator && window.isSecureContext) {
  const ready = async () => {
    try {
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
      show(navigator.serviceWorker.controller ? 'Offline application ready' : 'Offline application installed; reload once to enable');
    } catch {
      show('Offline application unavailable. Keep a backup of your records.');
    }
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => show('Offline application ready'));
  void ready();
} else {
  show('Offline application requires HTTPS or localhost.');
}
