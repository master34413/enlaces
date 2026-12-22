import {uiFragment} from '../ui-fragment.js';
import { tr, locale } from '../i18n.js';
import { captureLocations, captureInbox, moveExistingCapture, undoCaptureMove } from './capture.js';
import { findCollection } from '../library.js';
import { organizationRoute } from '../organizations.js';

// This view never writes until a save/move action is explicitly activated.
export function mountCaptureDuplicates({ form, field, api, getOrganization, getDestination, mutate, reload, setWorkspace, showSaved, setSaved, broadcast, status }) {
  const notice = document.createElement('section');
  notice.id = 'capture-duplicate';
  notice.hidden = true;
  notice.setAttribute('aria-label', tr("Ubicaciones guardadas"));
  notice.replaceChildren(uiFragment(`<strong></strong><p></p><div class="duplicate-actions"><button type="button" data-duplicate-view>${tr("Ver enlace")}</button><button type="button" data-duplicate-move>${tr("Mover aquí")}</button></div>`));
  form.querySelector('.capture-destination').after(notice);
  const dialog = document.createElement('dialog');
  dialog.id = 'capture-locations';
  dialog.setAttribute('aria-labelledby', 'capture-locations-heading');
  dialog.replaceChildren(uiFragment(`<div class="duplicate-dialog-heading"><h2 id="capture-locations-heading"></h2><button type="button" data-duplicate-close aria-label="${tr("Cerrar ubicaciones")}">${tr("Cerrar")}</button></div><p id="duplicate-instruction"></p><fieldset><legend class="sr-only">${tr("Ubicación de origen")}</legend><div id="duplicate-locations"></div></fieldset><p id="duplicate-target"></p><p id="duplicate-dialog-error" role="alert" hidden></p><div class="duplicate-dialog-actions"><button type="button" class="button" data-duplicate-cancel>${tr("Cancelar")}</button><button type="button" class="button primary" data-duplicate-confirm>${tr("Mover aquí")}</button></div>`));
  document.body.append(dialog);
  const undo = document.createElement('section');
  undo.id = 'capture-move-undo';
  undo.hidden = true;
  undo.replaceChildren(uiFragment(`<p></p><button type="button" class="button">${tr("Deshacer movimiento")}</button><p class="error" role="alert" hidden></p>`));
  document.querySelector('#open-saved').before(undo);
  const submit = document.querySelector('#capture-submit');
  const view = notice.querySelector('[data-duplicate-view]');
  const move = notice.querySelector('[data-duplicate-move]');
  const confirm = dialog.querySelector('[data-duplicate-confirm]');
  const dialogError = dialog.querySelector('#duplicate-dialog-error');
  let batchActive = false, matches = [], selected, opener, moveReceipt, pending = false, cachedOrg, cachedUrl, announcement;
  const target = () => {
    const org = getOrganization(), destination = getDestination();
    return destination.quickSave ? captureInbox(org) : org && findCollection(org, destination.collectionId);
  };
  const existing = () => matches.find(item => item.collection.id === target()?.collection?.id);
  const open = item => {
    if (item) return api.tabs.create({ url: api.runtime.getURL('index.html') + organizationRoute(getOrganization().id, 'collection', item.collection.id) });
  };
  function refresh(active = batchActive) {
    batchActive = active;
    const org = getOrganization(), url = field('url').value.trim();
    if (org !== cachedOrg || url !== cachedUrl) {
      cachedOrg = org; cachedUrl = url; matches = captureLocations(org, url);
    }
    const visible = !active && matches.length > 0 && !form.hasAttribute('data-editing');
    notice.hidden = !visible;
    form.toggleAttribute('data-duplicate', visible);
    if (!visible) {
      if (!active && !pending) submit.textContent = tr("Guardar enlace");
      if (!active && announcement && !form.hidden) status.textContent = tr("Guarda en Organizar después o cambia el destino.");
      announcement = undefined;
      return;
    }
    const here = existing();
    notice.querySelector('strong').textContent = here ? tr("Ya está en esta colección") : matches.length === 1 ? tr("Ya guardado en {0}", matches[0].collection.name) : tr("Guardado en {0} colecciones", new Intl.NumberFormat(locale).format(matches.length));
    notice.querySelector('p').textContent = here ? `${org.name} / ${here.space.name} / ${here.collection.name}` : matches.length === 1 ? `${matches[0].space.name} · ${org.name}` : tr("Puedes conservarlos y guardar también aquí.");
    const nextAnnouncement = `${notice.querySelector('strong').textContent}. ${here ? tr("Puedes ver el enlace guardado.") : tr("Puedes guardarlo también en el destino elegido o moverlo.")}`;
    if (!form.hidden && announcement !== nextAnnouncement) { status.textContent = nextAnnouncement; announcement = nextAnnouncement; }
    view.textContent = matches.length > 1 && !here ? tr("Ver ubicaciones") : tr("Ver enlace");
    move.hidden = Boolean(here) || !target()?.collection && !getDestination().quickSave;
    if (!pending) submit.textContent = here ? tr("Ver enlace guardado") : tr("Guardar también aquí");
  }
  function close() { if (!pending) dialog.close(); }
  for (const button of dialog.querySelectorAll('[data-duplicate-close], [data-duplicate-cancel]')) button.onclick = close;
  dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
  dialog.addEventListener('close', () => { opener?.focus(); });
  function showLocations(trigger, moving) {
    opener = trigger;
    selected = undefined;
    dialogError.hidden = true;
    const destination = target()?.collection?.name || tr("Organizar después");
    dialog.querySelector('h2').textContent = moving ? tr("¿Desde dónde quieres moverlo?") : tr("Ubicaciones guardadas");
    dialog.querySelector('#duplicate-instruction').textContent = tr("Elige una ubicación para moverla. Las otras se conservarán.");
    dialog.querySelector('#duplicate-target').textContent = `Destino: ${getOrganization().name} / ${target()?.space?.name || 'Personal'} / ${destination}`;
    const container = dialog.querySelector('#duplicate-locations');
    container.replaceChildren();
    for (const item of matches) {
      const row = document.createElement('div'); row.className = 'duplicate-location';
      const label = document.createElement('label');
      const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'duplicate-source'; radio.value = item.link.id;
      radio.disabled = item.collection.id === target()?.collection?.id;
      const copy = document.createElement('span'), title = document.createElement('strong'), path = document.createElement('small');
      title.textContent = item.collection.name; path.textContent = `${getOrganization().name} / ${item.space.name}`;
      copy.append(title, path); label.append(radio, copy);
      radio.addEventListener('change', () => { selected = item; confirm.textContent = tr("Mover de {0} a {1}", item.collection.name, destination); });
      const link = document.createElement('a');
      link.href = api.runtime.getURL('index.html') + organizationRoute(getOrganization().id, 'collection', item.collection.id);
      link.target = '_blank'; link.rel = 'noopener'; link.textContent = tr("Ver"); link.setAttribute('aria-label', tr("Ver enlace en {0}, {1}", item.collection.name, item.space.name));
      row.append(label, link); container.append(row);
      if (!selected && !radio.disabled) { selected = item; radio.checked = true; }
    }
    confirm.hidden = !selected;
    confirm.textContent = selected ? tr("Mover de {0} a {1}", selected.collection.name, destination) : tr("Mover aquí");
    dialog.showModal();
    (container.querySelector('input:checked') || dialog.querySelector('[data-duplicate-close]')).focus();
  }
  view.onclick = () => matches.length > 1 && !existing() ? showLocations(view, false) : open(existing() || matches[0]);
  move.onclick = () => showLocations(move, true);
  function setPending(value) {
    pending = value;
    dialog.querySelector('fieldset').disabled = value;
    for (const button of dialog.querySelectorAll('button')) button.disabled = value;
  }
  confirm.onclick = async () => {
    if (pending || !selected) return;
    const destination = { ...getDestination() }, source = selected;
    setPending(true); dialogError.hidden = true;
    try {
      let result;
      setWorkspace(await mutate(current => {
        result = moveExistingCapture(current, { ...destination, sourceCollectionId: source.collection.id, linkId: source.link.id, url: cachedUrl });
      }));
      moveReceipt = result.undo;
      dialog.close();
      setSaved(result);
      showSaved(tr("Enlace movido"));
      undo.hidden = false;
      undo.querySelector('p').textContent = tr("Movido de {0} a {1}.", result.sourceName, result.destinationName);
      undo.querySelector('.error').hidden = true;
      broadcast();
    } catch (problem) {
      dialogError.textContent = tr("{0} Cierra este panel y vuelve a elegir el destino.", problem.display ? problem.message : tr("No se pudo mover el enlace."));
      dialogError.hidden = false;
      await reload().catch(() => {});
      refresh();
    } finally { setPending(false); }
  };
  undo.querySelector('button').onclick = async () => {
    if (!moveReceipt || pending) return;
    const button = undo.querySelector('button'); pending = true; button.disabled = true;
    try {
      let result;
      setWorkspace(await mutate(current => { result = undoCaptureMove(current, moveReceipt); }));
      moveReceipt = undefined; undo.hidden = true;
      setSaved(result); showSaved(tr("Movimiento deshecho")); broadcast();
    } catch (problem) {
      const error = undo.querySelector('.error');
      error.textContent = tr("{0} Abre la colección para revisar la ubicación del enlace.", problem.display ? problem.message : tr("No se pudo deshacer el movimiento."));
      error.hidden = false;
    } finally { pending = false; button.disabled = false; }
  };
  return {
    refresh,
    openIfExisting() { if (!existing()) return false; void open(existing()); return true; },
    get hasOtherLocations() { return matches.length > 0 && !existing(); },
    reset() { moveReceipt = undefined; undo.hidden = true; },
  };
}
