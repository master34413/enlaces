import { tr } from './i18n.js';
export function setupSidebar(app) {
  const mobile = matchMedia('(max-width: 680px)');
  const scrollPositions = new Map();
  let focus;
  function capture() {
    const org = app.querySelector('.brand')?.getAttribute('aria-label') || '';
    scrollPositions.set(org, app.querySelector('.navigation')?.scrollTop || 0);
    const current = document.activeElement;
    focus = current?.closest('.rail, .org-rail') ? { action: current.dataset.action, href: current.getAttribute('href'), id: current.dataset.id } : null;
  }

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
    trigger?.setAttribute('aria-label', open ? tr("Ocultar navegación") : tr("Mostrar navegación"));
    if (restoreFocus) trigger?.focus();
  }

  function sync() {
    mobileNavigation(app.classList.contains('nav-open'));
    const org = app.querySelector('.brand')?.getAttribute('aria-label') || '';
    const navigation = app.querySelector('.navigation');
    if (navigation) navigation.scrollTop = scrollPositions.get(org) || 0;
    if (focus) {
      const replacement = [...app.querySelectorAll('.rail a, .rail button, .org-rail button')].find(el => focus.href ? el.getAttribute('href') === focus.href : focus.action && el.dataset.action === focus.action && el.dataset.id === focus.id);
      replacement?.focus({ preventScroll: true }); focus = null;
    }
  }

  app.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    const action = target?.dataset.action;
    if (action === 'toggle-nav') {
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
    } else if (['pin-picker', 'pin-manage', 'pin-shortcuts', 'sidebar-spaces', 'sidebar-tools', 'cycle-theme'].includes(action)) {
      // Keep the mobile navigation behind its native modal child.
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
  return { sync, capture };
}
