import {uiFragment} from './ui-fragment.js';
import { tr } from './i18n.js';
import { extension } from './extension/platform.js';
import { icon } from './icons.js';
import './shortcut-settings.css';

export async function openShortcutSettings(api = extension) {
  if (api?.commands?.openShortcutSettings) return api.commands.openShortcutSettings();
  if (location.protocol === 'chrome-extension:') return api.tabs.create({url:'chrome://extensions/shortcuts'});
  throw new Error(tr('Abre Complementos → engranaje → Administrar atajos de extensiones.'));
}
export function setupShortcutSettings(root = document) {
  if (!extension) return;
  const panel = document.createElement('dialog');
  panel.className = 'shortcut-settings';
  panel.setAttribute('aria-labelledby','shortcut-title');
  panel.replaceChildren(uiFragment(`<header><div><h2 id="shortcut-title">${tr('Atajos de teclado')}</h2><p>${tr('Guarda la página actual sin salir de ella.')}</p></div><button type="button" class="icon-button" data-shortcut-close aria-label="${tr('Cerrar ajustes de atajos')}">${icon('close')}</button></header>
    <dl>${[['open-collections',tr('Guardar página en colección'),tr('Elegir destino sin salir de la web')],['_execute_action',tr('Abrir el panel para guardar'),tr('Pestaña actual o varias pestañas')]].map(([id,title,description])=>`<div><dt>${title}<small>${description}</small></dt><dd data-shortcut="${id}">${tr('Consultando…')}</dd></div>`).join('')}</dl>
    <p>${tr('Funcionan mientras este navegador está activo.')}</p><p class="shortcut-error" role="alert" hidden></p>
    <footer><button type="button" class="button primary" data-shortcut-change>${tr('Cambiar atajos')}</button><button type="button" class="button" data-shortcut-launch>${tr('Guardar página en colección')}</button><button type="button" class="button" data-shortcut-retry hidden>${tr('Reintentar')}</button></footer><p role="status" class="sr-only"></p>`));
  document.body.append(panel);
  let trigger, previous;
  async function refresh() {
    if (!panel.open) return;
    try {
      const commands = await extension.commands.getAll();
      const signature = JSON.stringify(commands.map(({name,shortcut})=>[name,shortcut]));
      for (const node of panel.querySelectorAll('[data-shortcut]')) {
        const command = commands.find(c=>c.name === node.dataset.shortcut);
        node.textContent = command?.shortcut || tr('Sin asignar');
      }
      panel.querySelector('[data-shortcut-change]').textContent = commands.find(c=>c.name==='open-collections')?.shortcut ? tr('Cambiar atajos') : tr('Asignar atajo');
      panel.querySelector('[data-shortcut-retry]').hidden = true;
      if (previous && signature !== previous) panel.querySelector('[role=status]').textContent = tr('Atajos actualizados.');
      previous = signature;
    } catch {
      for (const node of panel.querySelectorAll('[data-shortcut]')) node.textContent = tr('No se pudo consultar el atajo');
      panel.querySelector('[data-shortcut-retry]').hidden = false;
    }
  }
  root.addEventListener('click',event=>{
    const button = event.target.closest('[data-shortcut-settings]');
    if (!button) return;
    event.preventDefault(); trigger = button; previous = undefined;
    for (const dialog of document.querySelectorAll('dialog[open]')) if (dialog !== panel) dialog.close();
    panel.querySelector('.shortcut-error').hidden = true;
    panel.showModal(); void refresh();
  });
  panel.addEventListener('click',async event=>{
    if (event.target.closest('[data-shortcut-close]')) panel.close();
    if (event.target.closest('[data-shortcut-retry]')) void refresh();
    try {
      if (event.target.closest('[data-shortcut-change]')) await openShortcutSettings();
      if (event.target.closest('[data-shortcut-launch]')) await launchCollections();
    } catch (error) {
      const node = panel.querySelector('.shortcut-error'); node.hidden = false;
      node.textContent = error.message || tr('No se pudo abrir la ventana. Vuelve a intentarlo.');
    }
  });
  window.addEventListener('focus',()=>void refresh());
  panel.addEventListener('close',()=>{ if(trigger?.isConnected) trigger.focus(); else document.querySelector('[data-action="sidebar-tools"]')?.focus(); });
  return panel;
}
export async function launchCollections(sourceTabId) {
  if (!extension) return;
  const response = await extension.runtime.sendMessage({type:'organum:open-collections',sourceTabId});
  if (!response?.ok) throw new Error(tr('No se pudo abrir la ventana. Vuelve a intentarlo.'));
}
