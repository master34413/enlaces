import { icon } from './icons.js';
import { swapIcon } from './motion.js';

export function setupTheme(app, preference) {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const modes = ['system', 'light', 'dark'];
  const labels = { system: 'Automático', light: 'Claro', dark: 'Oscuro' };
  let mode = modes.includes(preference('theme')) ? preference('theme') : 'system';
  function sync() {
    const dark = mode === 'dark' || (mode === 'system' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a0a0a' : '#ffffff');
    const next = modes[(modes.indexOf(mode) + 1) % modes.length];
    for (const button of app.querySelectorAll('[data-action="cycle-theme"]')) {
      const image = mode === 'system' ? 'monitor' : mode === 'dark' ? 'moon' : 'sun';
      swapIcon(button, icon(image), image);
      button.querySelector('.nav-label').textContent = `Apariencia: ${labels[mode]}`;
      button.title = `Apariencia: ${labels[mode]}. Cambiar a ${labels[next]}`;
      button.setAttribute('aria-label', button.title);
    }
  }
  app.addEventListener('click', (event) => {
    if (!event.target.closest('[data-action="cycle-theme"]')) return;
    event.preventDefault();
    event.stopPropagation();
    mode = modes[(modes.indexOf(mode) + 1) % modes.length];
    preference('theme', mode);
    sync();
  });
  system.addEventListener('change', () => { if (mode === 'system') sync(); });
  window.addEventListener('storage', (event) => {
    if (event.key === 'enlaces:theme') { mode = modes.includes(event.newValue) ? event.newValue : 'system'; sync(); }
  });
  sync();
  return { sync };
}
