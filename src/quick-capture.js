import { html } from './views.js';
import { findCollection } from './library.js';
import { mountTagEditor } from './tag-editor.js';

export function setupQuickCapture(app, { getLibrary, save, render }) {
  const drafts = new Map();
  let active, editor, saving = false;
  const key = (id) => `${getLibrary().id}/${id}`;
  function capture() {
    const form = app.querySelector('.quick-capture');
    if (!form || !active) return;
    const draft = { url: form.elements.url.value, title: form.elements.title.value, details: form.querySelector('details').open, tags: editor?.snapshot() };
    drafts.set(active, draft);
  }
  function restore() {
    editor = null;
    app.querySelectorAll('[data-action="quick-open"]').forEach((button) => button.setAttribute('aria-expanded', 'false'));
    if (!active?.startsWith(`${getLibrary().id}/`)) return;
    const id = active.slice(getLibrary().id.length + 1);
    const slot = [...app.querySelectorAll('[data-quick-slot]')].find((node) => node.dataset.quickSlot === id);
    if (!slot) return;
    const draft = drafts.get(active) || {};
    slot.innerHTML = `<form class="quick-capture" data-collection="${html(id)}" aria-label="Añadir enlace a esta colección">
      <label class="sr-only" for="quick-url">URL del enlace</label><div class="quick-url-row"><input id="quick-url" name="url" type="text" inputmode="url" autocomplete="url" placeholder="Pega una URL…" value="${html(draft.url)}" required><button class="button primary small" type="submit">Guardar</button></div>
      <details ${draft.details ? 'open' : ''}><summary>Etiquetas y más opciones</summary><label class="field"><span>Título (opcional)</span><input name="title" value="${html(draft.title)}" placeholder="Si está vacío se usará el dominio"></label><div class="tag-editor"></div></details>
      <div class="quick-capture-actions"><div class="quick-status"><small class="quick-hint">En esta colección · Enter para guardar</small><p class="error" role="alert" hidden></p></div><button class="button small quiet" type="button" data-action="quick-cancel">Cancelar</button></div></form>`;
    const library = getLibrary();
    const form = slot.querySelector('form');
    editor = mountTagEditor(form.querySelector('.tag-editor'), library, undefined, draft.tags);
    [...app.querySelectorAll('[data-action="quick-open"]')].filter(button => button.dataset.id === id).forEach(button => button.setAttribute('aria-expanded', 'true'));
  }
  app.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || !['quick-open', 'quick-cancel'].includes(button.dataset.action)) return;
    event.preventDefault(); event.stopPropagation();
    if (saving) return;
    capture();
    if (button.dataset.action === 'quick-open') {
      if (!findCollection(getLibrary(), button.dataset.id)) return;
      const next = key(button.dataset.id);
      const closing = active === next && !!app.querySelector('.quick-capture');
      // Capture once before changing owner. render() must not copy the previous
      // card's form over the destination card's saved draft.
      app.querySelector('.quick-capture')?.remove();
      active = closing ? null : next;
    } else { drafts.delete(active); active = null; }
    render();
    if (active) app.querySelector('#quick-url')?.focus();
    else [...app.querySelectorAll('[data-action="quick-open"]')].find((trigger) => trigger.dataset.id === button.dataset.id)?.focus({ preventScroll: true });
  });
  app.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.defaultPrevented && event.target.closest('.quick-capture') && !saving) {
      event.preventDefault(); event.stopPropagation(); drafts.delete(active); active = null; render();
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
      fields.tagNames = editor?.names() || [];
      capture(); saving = true; form.querySelector('[type=submit]').disabled = true;
      if (await save(form.dataset.collection, fields)) {
        drafts.delete(active);
        app.querySelector('.quick-capture')?.remove();
        active = null;
        render();
        app.querySelector('#quick-url')?.focus({ preventScroll: true });
      }
    } catch (problem) {
      error.textContent = problem.display ? problem.message : 'No se guardó. Tu borrador se conserva; vuelve a intentarlo.';
      error.hidden = false;
    } finally { saving = false; if (form.isConnected) form.querySelector('[type=submit]').disabled = false; }
  });
  return { capture, restore };
}
