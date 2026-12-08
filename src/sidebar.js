import { icon } from './icons.js';
import { swapIcon } from './motion.js';

export function setupSidebar(app, preference) {
  const mobile = matchMedia('(max-width: 680px)');
  let compact = preference('sidebar-collapsed') === 'true';

  function mobileNavigation(open, restoreFocus = false) {
    open = open && mobile.matches;
    app.classList.toggle('nav-open', open);
    document.body.classList.toggle('navigation-open', open);
    const panel = app.querySelector('#navegacion');
    const workspace = app.querySelector('.workspace');
    if (workspace) workspace.inert = open;
    if (panel) {
      panel.inert = !open && mobile.matches;
      if (open) {
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
      } else {
        panel.removeAttribute('role');
        panel.removeAttribute('aria-modal');
      }
    }
    const trigger = app.querySelector('.topbar [data-action="toggle-nav"]');
    trigger?.setAttribute('aria-expanded', String(open));
    trigger?.setAttribute('aria-label', open ? 'Ocultar navegación' : 'Mostrar navegación');
    if (restoreFocus) trigger?.focus();
  }

  function sync() {
    app.classList.toggle('sidebar-collapsed', compact);
    const toggle = app.querySelector('[data-action="toggle-sidebar"]');
    const label = compact ? 'Expandir panel lateral' : 'Contraer panel lateral';
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!compact));
      toggle.setAttribute('aria-label', label);
      toggle.title = label;
      swapIcon(toggle, icon(compact ? 'panelOpen' : 'panelClose'), String(compact));
    }
    mobileNavigation(app.classList.contains('nav-open'));
  }

  app.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    const action = target?.dataset.action;
    if (action === 'toggle-sidebar') {
      event.preventDefault();
      event.stopPropagation();
      compact = !compact;
      preference('sidebar-collapsed', String(compact));
      sync();
      target.focus();
    } else if (action === 'toggle-nav') {
      event.preventDefault();
      event.stopPropagation();
      const open = !app.classList.contains('nav-open');
      mobileNavigation(open, !open);
      if (open) app.querySelector('.rail [data-action="toggle-nav"]')?.focus();
    } else if (action === 'focus-search') {
      event.preventDefault();
      event.stopPropagation();
      mobileNavigation(false);
      app.querySelector('#search')?.focus();
    } else if (app.classList.contains('nav-open') && event.target.closest('.rail') &&
      (target || event.target.closest('a'))) {
      mobileNavigation(false);
    }
  });

  app.addEventListener('keydown', (event) => {
    if (!app.classList.contains('nav-open')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      mobileNavigation(false, true);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      mobileNavigation(false);
    } else if (event.key === 'Tab') {
      const controls = [...app.querySelectorAll('.rail a, .rail button')]
        .filter((element) => !element.disabled && element.getClientRects().length);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  });

  mobile.addEventListener('change', () => { mobileNavigation(false); sync(); });
  return { sync };
}
