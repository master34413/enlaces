import {uiFragment} from './ui-fragment.js';
import { tr } from './i18n.js';
import { icon } from './icons.js';
import { html } from './views.js';
import { findSpace } from './library.js';
import { hasCollectionDates, isDatedSort, setSpaceSort, spaceSortMode, spaceSortModes } from './space-order.js';

export function setupSpaceOrder(app, { getLibrary, commit, prepare, announce }) {
  const menu = document.createElement('div');
  menu.className = 'space-order-menu'; menu.id = 'space-order-menu'; menu.popover = 'auto';
  menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', tr("Ordenar colecciones")); document.body.append(menu);
  let trigger, samePress, spaceId, organizationId, busy = false, failedMode;
  function close() { if (menu.matches(':popover-open')) menu.hidePopover(); }
  function restore() { [...app.querySelectorAll('[data-space-order]')].find(n => n.dataset.spaceOrder === spaceId)?.focus({ preventScroll: true }); }
  function open(button) {
    if (busy) return;
    if (samePress === button || trigger === button && menu.matches(':popover-open')) { samePress = null; close(); restore(); return; }
    samePress = null; close();
    const space = findSpace(getLibrary(), button.dataset.spaceOrder); if (!space) return;
    trigger = button; spaceId = space.id; organizationId = getLibrary().id;
    const dates = hasCollectionDates(space), mode = spaceSortMode(space);
    menu.replaceChildren(uiFragment(`<header><strong>${tr("Ordenar colecciones")}</strong><small>${tr("Solo en {0}", html(space.name))}</small></header>${Object.entries(spaceSortModes).map(([value, label]) => `<button type="button" role="menuitemradio" aria-checked="${mode === value}" data-space-mode="${value}"${isDatedSort(value) && !dates ? ' disabled aria-describedby="space-date-hint"' : ''}>${icon(value === 'manual' ? 'grip' : 'sort')}<span>${html(label)}</span>${mode === value ? icon('check') : ''}</button>`).join('')}<p id="space-date-hint">${dates ? tr("Tu orden manual se conserva.") : tr("Sin fechas de creación. Puedes ordenar por nombre, enlaces o Manual.")}</p><div class="space-order-error" role="alert" hidden><p></p><button type="button" data-space-retry>${tr("Reintentar")}</button></div>`));
    button.setAttribute('aria-controls', menu.id); button.setAttribute('aria-expanded', 'true'); menu.showPopover({ source: button });
    const rect = button.getBoundingClientRect(), rtl = getComputedStyle(button).direction === 'rtl';
    const left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, rtl ? rect.left : rect.right - menu.offsetWidth));
    const top = rect.bottom + menu.offsetHeight + 8 <= innerHeight ? rect.bottom + 6 : Math.max(8, rect.top - menu.offsetHeight - 6);
    menu.style.inset = `${top}px auto auto ${left}px`;
    menu.querySelector('[aria-checked=true]')?.focus({ preventScroll: true });
  }
  async function choose(mode) {
    if (busy) return;
    if (getLibrary().id !== organizationId) { close(); return; }
    busy = true; menu.setAttribute('aria-busy', 'true');
    try {
      prepare();
      const saved = await commit(library => {
        const space = findSpace(library, spaceId);
        if (!space) throw Object.assign(new Error(tr("El espacio ya no está disponible. Abre otro espacio.")), { display: true });
        setSpaceSort(space, mode);
      }, { contentOnly: true });
      if (!saved) throw new Error('busy');
      close(); restore(); announce(tr("Orden de colecciones: {0}.", spaceSortModes[mode]));
    } catch (error) {
      const region = menu.querySelector('.space-order-error');
      region.hidden = false; region.querySelector('p').textContent = error.display ? error.message : tr("No se guardó el orden. Vuelve a intentarlo.");
      failedMode = mode;
    } finally { busy = false; menu.removeAttribute('aria-busy'); }
  }
  document.addEventListener('pointerdown', event => { samePress = menu.matches(':popover-open') && event.target.closest('[data-space-order]') === trigger ? trigger : null; }, true);
  app.addEventListener('click', event => { const button = event.target.closest('[data-space-order]'); if (button) { event.preventDefault(); open(button); } });
  menu.addEventListener('click', event => { const button = event.target.closest('button'); if (button?.dataset.spaceMode) void choose(button.dataset.spaceMode); else if (button?.hasAttribute('data-space-retry')) void choose(failedMode); });
  menu.addEventListener('keydown', event => {
    const buttons = [...menu.querySelectorAll('[role=menuitemradio]:not(:disabled)')], at = buttons.indexOf(document.activeElement);
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault(); buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    }
    if (event.key === 'Escape') { event.preventDefault(); close(); restore(); }
  });
  menu.addEventListener('beforetoggle', event => { if (event.newState === 'closed') trigger?.setAttribute('aria-expanded', 'false'); });
  window.addEventListener('resize', close);
  window.addEventListener('hashchange', close);
  document.addEventListener('scroll', event => { if (!menu.contains(event.target)) close(); }, true);
  return { close };
}
