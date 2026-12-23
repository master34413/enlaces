import { bindPreviewOptions } from './preview-client.js';
import { uiFragment } from './ui-fragment.js';
import { tr } from './i18n.js';
import { icon } from './icons.js';
import './preview-settings.css';

function toggle(key, image, label, description) {
  return `<label class="preview-row">
    ${icon(image)}
    <span><strong id="${key}-title">${label}</strong>
    <small id="${key}-help">${description}</small></span>
    <input type="checkbox" role="switch" data-cover-setting="${key}" disabled
      aria-labelledby="${key}-title" aria-describedby="${key}-help">
  </label>`;
}

function modal(id, markup) {
  const dialog = document.createElement('dialog');
  dialog.className = 'preview-settings';
  dialog.setAttribute('aria-labelledby', id);
  dialog.append(uiFragment(markup));
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), {once:true});
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.showModal();
  return dialog;
}

function confirmClear() {
  const dialog = modal('clear-title', `
    <h2 id="clear-title">${tr('¿Borrar las vistas previas?')}</h2>
    <p id="clear-description">${tr('Se borrarán las portadas y capturas de este navegador y se desactivará la descarga automática. Tus enlaces, etiquetas y la opción de capturar pestañas se conservarán.')}</p>
    <div class="preview-actions">
      <button autofocus class="button" type="button">${tr('Cancelar')}</button>
      <button class="button danger" type="button">${tr('Borrar vistas previas')}</button>
    </div>`);
  dialog.setAttribute('aria-describedby','clear-description');
  const [cancel,clear] = dialog.querySelectorAll('button');
  cancel.onclick = () => dialog.close();
  clear.onclick = () => dialog.close('confirm');
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue==='confirm'), {once:true}));
}

export function openPreviewSettings() {
  const root = modal('preview-title', `
    <div class="preview-heading">${icon('gear')}<h2 id="preview-title">${tr('Ajustes')}</h2>
      <button class="icon-button" type="button" aria-label="${tr('Cerrar')}">${icon('close')}</button>
    </div>
    <h3>${tr('Portadas de enlaces')}</h3>
    <p>${tr('Para todas las bibliotecas de este navegador.')}</p>
    ${toggle('autoCovers','image',tr('Obtener portadas automáticamente'),tr('Consulta los sitios HTTPS y sus imágenes al guardar enlaces o ver la galería. No envía cookies.'))}
    <div class="preview-hint" data-cover-hint></div>
    ${toggle('localShots','camera',tr('Capturar la pestaña al guardar'),tr('Puede incluir información privada visible. La imagen se guarda en este dispositivo.'))}
    <button type="button" data-clear-previews disabled>${icon('trash')}${tr('Borrar vistas previas')}…</button>
    <p>${tr('Borra las imágenes guardadas y desactiva la descarga automática.')}</p>
    <div role="status" data-cover-status>${tr('Los cambios se guardan automáticamente.')}</div>`);
  root.querySelector('button').onclick = () => root.close();
  bindPreviewOptions(root,confirmClear).catch(() => {
    root.querySelector('[data-cover-status]').textContent=tr('No se pudieron cargar los ajustes. Cierra y vuelve a abrir Ajustes.');
  });
}
