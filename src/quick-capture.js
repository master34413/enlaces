import {uiFragment} from './ui-fragment.js';
import { tr } from './i18n.js';
import { html } from './views.js';
import { icon } from './icons.js';
import { quickUrl, existingQuickLink } from './collection-actions.js';
import { findCollection } from './library.js';

export function setupQuickCapture(app, { getLibrary, save, render, expand }) {
  const drafts = new Map();
  let active, saving = false;
  const key = (id) => `${getLibrary().id}/${id}`;
  function capture() {
    const form = app.querySelector('.quick-capture');
    if (!form || !active) return;
    drafts.set(active, form.elements.url.value);
  }
  function restore() {
    const triggers = [...app.querySelectorAll('[data-action="quick-open"]')];
    for (const button of triggers) {
      button.setAttribute('aria-expanded', 'false');
      button.removeAttribute('aria-controls');
    }
    if (!active?.startsWith(`${getLibrary().id}/`)) return;
    const id = active.slice(getLibrary().id.length + 1);
    const slot = [...app.querySelectorAll('[data-quick-slot]')].find((node) => node.dataset.quickSlot === id);
    if (!slot) return;
    const draft = drafts.get(active) || '';
    const library = getLibrary();
    const target = findCollection(library, id)?.collection;
    if (!target) return;
    slot.replaceChildren(uiFragment(`<form id="quick-form" class="quick-capture" data-collection="${html(id)}" aria-label="${tr("Añadir enlace a {0}", html(target.name))}" novalidate>
      <label class="quick-address">${icon('link')}<span class="sr-only">${tr("Dirección web")}</span>
        <input id="quick-url" name="url" inputmode="url" autocomplete="url" spellcheck="false" autocapitalize="off" placeholder="${tr("Pega un enlace")}" value="${html(draft)}" required aria-describedby="quick-message">
      </label>
      <button class="button primary small" type="submit" aria-label="${tr("Guardar enlace")}" title="${tr("Guardar enlace (Enter)")}">${icon('check')}<span>${tr("Guardar")}</span></button>
      <button class="icon-button" type="button" data-id="${html(id)}" data-action="quick-cancel" aria-label="${tr("Cancelar")}" title="${tr("Cancelar (Esc)")}">${icon('close')}</button>
      <p class="quick-message" id="quick-message" role="alert" hidden></p>
    </form>`));
    const form = slot.querySelector('form');
    const input = form.elements.url;
    function update() {
      form.querySelector('[type=submit]').disabled = saving;
      form.querySelector('[role=alert]').hidden = true;
      input.removeAttribute('aria-invalid');
    }
    form.addEventListener('input', update);
    update();
    for (const button of triggers) if (button.dataset.id === id) {
      button.setAttribute('aria-expanded', 'true');
      button.setAttribute('aria-controls', 'quick-form');
    }
  }
  function focusTrigger(id) {
    [...app.querySelectorAll('[data-action="quick-open"]')].find(button => button.dataset.id === id)?.focus();
  }
  function cancel(id) {
    drafts.delete(active);
    active = null;
    // Cards retain their quick slot when the surrounding rows are reconciled.
    app.querySelector('.quick-capture')?.remove();
    restore();
    focusTrigger(id);
  }
  app.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || !['quick-open', 'quick-cancel'].includes(button.dataset.action)) return;
    event.preventDefault(); event.stopPropagation();
    if (saving) return;
    if (button.dataset.action === 'quick-cancel') return cancel(button.dataset.id);
    capture();
    if (!findCollection(getLibrary(), button.dataset.id)) return;
    const next = key(button.dataset.id);
    const closing = active === next && !!app.querySelector('.quick-capture');
    // Capture once before changing owner. render() must not copy the previous
    // card's form over the destination card's saved draft.
    app.querySelector('.quick-capture')?.remove();
    if (button.closest('.collection-card')?.querySelector('.card-body[hidden]')) {
      active = next;
      expand(button.dataset.id);
    } else active = closing ? null : next;
    render();
    if (active) {
      const slot = app.querySelector('#quick-form')?.parentElement;
      const list = slot?.parentElement.querySelector('.card-links');
      if (list) list.scrollTop = 0;
      slot?.scrollIntoView({block:'nearest'});
      app.querySelector('#quick-url')?.focus({preventScroll:true});
    }
    else focusTrigger(button.dataset.id);
  });
  app.addEventListener('keydown', (event) => {
    if (!event.isComposing && event.key === 'Escape' && !event.defaultPrevented && event.target.closest('.quick-capture') && !saving) {
      const id = event.target.closest('.quick-capture').dataset.collection;
      event.preventDefault(); event.stopPropagation();
      cancel(id);
    }
  });
  app.addEventListener('submit', async (event) => {
    const form = event.target.closest('.quick-capture');
    if (!form) return;
    event.preventDefault(); event.stopPropagation();
    if (saving) return;
    const error = form.querySelector('[role=alert]');
    try {
      const fields = Object.fromEntries(new FormData(form));
      const url = quickUrl(fields.url);
      const target = findCollection(getLibrary(), form.dataset.collection)?.collection;
      const duplicate = url && target && existingQuickLink(target, url);
      if (!url || duplicate) {
        error.textContent = duplicate ? `${tr("Este enlace ya está en la colección.")} ` : tr("Escribe una dirección web válida, como ejemplo.com.");
        if (duplicate) {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = tr("Abrir enlace");
          error.append(link);
        }
        error.hidden = false;
        form.elements.url.setAttribute('aria-invalid','true');
        form.elements.url.focus();
        return;
      }
      capture(); saving = true; form.querySelector('[type=submit]').disabled = true;
      if (await save(form.dataset.collection, fields)) {
        drafts.delete(active);
        app.querySelector('.quick-capture')?.remove();
        active = null;
        render();
        focusTrigger(form.dataset.collection);
      }
    } catch (problem) {
      error.textContent = problem.display ? problem.message : tr("No se guardó. Conservamos tu borrador. Vuelve a intentarlo.");
      error.hidden = false;
    } finally { saving = false; if (form.isConnected) form.querySelector('[type=submit]').disabled = false; }
  });
  return { capture, restore };
}
