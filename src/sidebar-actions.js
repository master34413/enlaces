import {bindPreviewOptions} from './preview-client.js';
import {uiFragment} from './ui-fragment.js';
import { spaceColor } from './space-colors.js';
import { tr } from './i18n.js';
import { icon } from './icons.js';
import { html, siteIcon } from './views.js';
import { pinnedEntries, MAX_PINNED } from './pinned-links.js';
import { organizationRoute } from './organizations.js';
import { isLater } from './organize-later.js';

export function setupSidebarActions(app, { getLibrary, changePin, pinUrl, exportBackup }) {
  const panel=document.createElement('dialog');
  panel.className='sidebar-dialog t-modal'; panel.setAttribute('aria-labelledby','sidebar-dialog-title'); document.body.append(panel);
  let mode,trigger,orgId,dragged,busy=false;
  const desktop=matchMedia('(min-width:681px)');
  const titles={'pin-picker':tr("Anclar enlace"),'pin-shortcuts':tr("Anclados"),'pin-manage':tr("Gestionar anclados"),'sidebar-spaces':tr("Espacios"),'sidebar-tools':tr("Biblioteca local")};
  function content(){
    const org=getLibrary(), pins=pinnedEntries(org).map(p=>({
      key:p.key,link:p.link||{title:p.collection.name,url:organizationRoute(org.id,'collection',p.id),folder:true}
    }));
    if(mode==='sidebar-tools')return `<div class="sidebar-utilities"><a class="nav-link" href="${organizationRoute(org.id,'archive')}">${icon('archive')}${tr("Archivados")}</a><a class="nav-link" href="${organizationRoute(org.id,'import')}">${tr("{0}Importar JSON", icon('upload'))}</a><button class="nav-link" type="button" data-sidebar-export>${tr("{0}Exportar JSON", icon('download'))}</button><p>${tr("Elige el contenido antes de descargar o importar.")}</p></div>`;
    if(mode==='sidebar-spaces')return `<label class="sidebar-space-search">${icon('search')}<input type="search" placeholder="${tr("Buscar espacio…")}" aria-label="${tr("Buscar espacio")}" data-space-filter></label><div class="sidebar-space-list">${org.spaces.map(s=>`<a class="nav-link" data-space-choice data-folder-color="${spaceColor(s)}" href="${organizationRoute(org.id,'space',s.id)}" ${app.querySelector(`.space-links a[href="${organizationRoute(org.id,'space',s.id)}"][aria-current]`)?'aria-current="page"':''}>${icon('folder')}<span class="nav-label">${html(s.name)}</span><small>${s.collections.filter(c=>!isLater(c)).length}</small></a>`).join('')}</div><p class="sidebar-space-empty" hidden>${tr("No hay espacios con ese nombre.")}</p><button type="button" class="button" data-action="create-space">${tr("{0}Crear espacio", icon('plus'))}</button>`;
    if(mode==='pin-shortcuts')return `<p class="pin-help">${tr("{0} de {1} · {2}", pins.length, MAX_PINNED, html(org.name))}</p><div class="sidebar-pin-grid">${pins.map(({link})=>`<a href="${html(link.url)}" ${link.folder?'aria-label="'+html(tr("Abrir colección {0}",link.title))+'"':'target="_blank" rel="noopener noreferrer"'} title="${html(link.title)}">${link.folder?icon('folder'):siteIcon(link)}<span>${html(link.title)}</span></a>`).join('')}</div>${!pins.length?`<p>${tr("Todavía no hay accesos rápidos en esta organización.")}</p>`:''}<button type="button" class="button" data-pin-picker>${tr("{0}Anclar enlace", icon('plus'))}</button><button type="button" class="button" data-pin-manage>${tr("Gestionar anclados")}</button>`;
    return `<p class="pin-help">${pins.length}/${MAX_PINNED} · ${html(org.name)}</p><p class="pin-help">${tr("Arrastra para ordenar o usa las flechas. Desanclar conserva el contenido.")}</p><ol class="pin-manage-list">${pins.map(({link,key},index)=>`<li draggable="true" data-pin-row="${html(key)}">${icon('grip')}${link.folder?icon('folder'):siteIcon(link)}<a href="${html(link.url)}" ${link.folder?'aria-label="'+html(tr("Abrir colección {0}",link.title))+'"':'target="_blank" rel="noopener noreferrer"'}>${html(link.title)}</a><button type="button" data-pin-up="${html(key)}" aria-label="${tr("Subir {0}", html(link.title))}" ${!index?'disabled':''}>${icon('up')}</button><button type="button" data-pin-down="${html(key)}" aria-label="${tr("Bajar {0}", html(link.title))}" ${index===pins.length-1?'disabled':''}>${icon('down')}</button><button type="button" data-pin-remove="${html(key)}" aria-label="${tr("Quitar {0} de anclados", html(link.title))}">${icon('pinOff')}</button></li>`).join('')}</ol>${!pins.length?`<p>${tr("Tus accesos rápidos aparecerán aquí.")}</p>`:''}<button type="button" class="button" data-pin-picker>${tr("Añadir a anclados")}</button>`;
  }
  function renderBody(){
    const active=document.activeElement, attr=['data-pin-remove','data-pin-up','data-pin-down'].find(k=>active?.hasAttribute(k)),value=attr&&active.getAttribute(attr);
    panel.querySelector('.sidebar-dialog-body').replaceChildren(uiFragment(content()));
    if(mode==='sidebar-tools' && ['chrome-extension:','moz-extension:'].includes(location.protocol)) panel.querySelector('.sidebar-utilities').append(uiFragment(`<button class="nav-link" type="button" data-shortcut-settings>${icon('settings')}${tr('Atajos de teclado')}</button>`));
    if(mode==='sidebar-tools' && panel.querySelector('[data-shortcut-settings]')){
      const tools=panel.querySelector('.sidebar-utilities');
      tools.append(uiFragment(`<details class="cover-options"><summary>${tr("Vistas previas")}</summary>
        <label><input type="checkbox" data-cover-setting="autoCovers"> ${tr("Obtener portadas automáticamente")}</label>
        <p>${tr("Consulta los sitios HTTPS y sus imágenes al guardar enlaces o ver la galería. No envía cookies.")}</p>
        <label><input type="checkbox" data-cover-setting="localShots"> ${tr("Capturar la pestaña al guardar")}</label>
        <p>${tr("Puede incluir información privada visible. La imagen se guarda en este dispositivo.")}</p><button class="button small" type="button" data-clear-previews>${tr('Borrar vistas previas')}</button><p data-cover-status role="status"></p></details>`));
      void bindPreviewOptions(tools);
    }
    if(attr){const next=[...panel.querySelectorAll(`[${attr}]`)].find(el=>el.getAttribute(attr)===value&&!el.disabled);(next||panel.querySelector('[data-pin-picker]'))?.focus({preventScroll:true});}
  }
  function open(nextMode,source=document.activeElement){
    if(busy)return;
    if(!panel.open)trigger=source;
    mode=nextMode;orgId=getLibrary().id;panel.dataset.mode=mode;
    panel.classList.toggle('sidebar-dialog-anchored',desktop.matches&&['sidebar-tools','sidebar-spaces','pin-shortcuts'].includes(mode));
    const org=getLibrary(), full=pinnedEntries(org).length>=MAX_PINNED;
    panel.replaceChildren(uiFragment(mode==='pin-picker'?`<header class="pin-url-header"><h2 id="sidebar-dialog-title">${tr("Anclar enlace")}</h2><button type="button" class="icon-button" data-sidebar-close aria-label="${tr("Cerrar")}">${icon('close')}</button></header><p class="pin-url-context">${tr("{0} · {1} de 9 anclados", html(org.name), pinnedEntries(org).length)}</p>${full?`<div class="pin-url-limit"><p>${tr("Tus nueve accesos ya están ocupados.")}</p><p>${tr("Desancla uno para añadir otro.")}</p><button type="button" class="button" data-pin-manage>${tr("Gestionar anclados")}</button></div>`:`<form class="pin-url-form" novalidate><label class="field" for="pin-url"><span>${tr("Enlace")}</span><input id="pin-url" name="url" type="text" inputmode="url" autocomplete="url" spellcheck="false" placeholder="https://example.com" aria-describedby="pin-url-error" required autofocus></label><p id="pin-url-error" class="error" role="alert" hidden></p><footer><button class="button quiet" type="button" data-sidebar-close>${tr("Cancelar")}</button><button class="button primary" type="submit" disabled>${tr("{0}Anclar enlace", icon('pin'))}</button></footer></form>`}`:`<header class="dialog-header"><div><h2 id="sidebar-dialog-title">${titles[mode]}</h2><p>${html(org.name)}</p></div><button type="button" class="icon-button" data-sidebar-close aria-label="${tr("Cerrar")}">${icon('close')}</button></header><div class="sidebar-dialog-body"></div><p class="sidebar-dialog-status" role="status"></p>`));
    if(mode!=='pin-picker')renderBody();
    if(!panel.open)panel.showModal();position();
    (panel.querySelector('#pin-url')||panel.querySelector('[data-space-filter]')||panel.querySelector('[data-sidebar-close]'))?.focus();
  }
  function position(){
    if(!panel.classList.contains('sidebar-dialog-anchored')){panel.style.removeProperty('left');panel.style.removeProperty('top');return;}
    const rail=app.querySelector('.rail').getBoundingClientRect(),bounds=panel.getBoundingClientRect();
    const x=document.documentElement.dir==='rtl'?rail.left-bounds.width-8:rail.right+8;
    panel.style.left=`${Math.max(8,Math.min(x,innerWidth-bounds.width-8))}px`;
    panel.style.top=`${Math.max(8,Math.min(mode==='sidebar-tools'?rail.bottom-72-bounds.height:140,innerHeight-bounds.height-8))}px`;
  }
  async function change(operation,id,beforeId){
    if(busy)return;busy=true;
    try{if(getLibrary().id!==orgId)throw new Error(tr("La organización cambió. Abre de nuevo los anclados."));await changePin(operation,id,beforeId);if(panel.open){renderBody();panel.querySelector('.sidebar-dialog-status').textContent=tr("Anclados actualizados.");}}
    catch(error){if(panel.open)panel.querySelector('.sidebar-dialog-status').textContent=error.message;}
    finally{busy=false;}
  }
  app.addEventListener('click',event=>{const b=event.target.closest('[data-action]');if(!titles[b?.dataset.action])return;event.preventDefault();event.stopPropagation();open(b.dataset.action,b);});
  panel.addEventListener('input',event=>{
    if(event.target.matches('[data-space-filter]')){const needle=event.target.value.trim().toLocaleLowerCase('es');let count=0;for(const link of panel.querySelectorAll('[data-space-choice]')){link.hidden=!link.textContent.toLocaleLowerCase('es').includes(needle);if(!link.hidden)count++;}panel.querySelector('.sidebar-space-empty').hidden=Boolean(count);return;}
    if(!event.target.matches('#pin-url'))return;panel.querySelector('[type=submit]').disabled=busy||!event.target.value.trim();event.target.removeAttribute('aria-invalid');panel.querySelector('#pin-url-error').hidden=true;});
  panel.addEventListener('submit',async event=>{
    if(!event.target.matches('.pin-url-form'))return;event.preventDefault();if(busy)return;
    const input=panel.querySelector('#pin-url'),button=panel.querySelector('[type=submit]'),error=panel.querySelector('#pin-url-error');busy=true;button.disabled=true;button.setAttribute('aria-busy','true');
    try{if(getLibrary().id!==orgId)throw new Error(tr("La organización cambió. Abre de nuevo los anclados."));await pinUrl(input.value,orgId);panel.close();}
    catch(problem){error.textContent=problem.display?problem.message:tr("No se pudo guardar. Tu enlace sigue aquí; vuelve a intentarlo.");error.hidden=false;if(problem.display)input.setAttribute('aria-invalid','true');input.focus();}
    finally{busy=false;button.disabled=!input.value.trim();button.removeAttribute('aria-busy');}
  });
  panel.addEventListener('click',async event=>{
    if(event.target.closest('[data-sidebar-close]')&&!busy)panel.close();
    if(event.target.closest('[data-sidebar-export]')){panel.close();exportBackup();}
    if(event.target.closest('a[href^="#"],[data-action="create-space"]'))panel.close();
    if(event.target.closest('[data-pin-manage]'))open('pin-manage');
    if(event.target.closest('[data-pin-picker]'))open('pin-picker');
    const remove=event.target.closest('[data-pin-remove]');if(remove)void change('remove-key',remove.dataset.pinRemove);
    for(const dir of ['up','down']){const c=event.target.closest(`[data-pin-${dir}]`);if(!c)continue;const id=c.getAttribute(`data-pin-${dir}`),ids=pinnedEntries(getLibrary()).map(p=>p.key),i=ids.indexOf(id);void change('move',id,dir==='up'?ids[i-1]:ids[i+2]);}
    if(event.target===panel&&!busy){const r=panel.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)panel.close();}
  });
  const clearDrop=()=>panel.querySelectorAll('[data-pin-drop]').forEach(row=>row.removeAttribute('data-pin-drop'));
  panel.addEventListener('dragstart',event=>{dragged=event.target.closest('[data-pin-row]')?.dataset.pinRow;if(dragged)event.dataTransfer.setData('text/plain',dragged);});
  panel.addEventListener('dragover',event=>{const row=event.target.closest('[data-pin-row]');if(dragged&&row){event.preventDefault();clearDrop();if(row.dataset.pinRow!==dragged)row.dataset.pinDrop='';}});
  panel.addEventListener('drop',event=>{const row=event.target.closest('[data-pin-row]');if(dragged&&row){event.preventDefault();void change('move',dragged,row.dataset.pinRow);}dragged=null;clearDrop();});
  panel.addEventListener('dragend',()=>{dragged=null;clearDrop();});
  panel.addEventListener('cancel',event=>{event.stopPropagation();if(busy)event.preventDefault();});
  panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)panel.close();}});
  panel.addEventListener('close',()=>{const replacement=trigger?.dataset.action&&[...app.querySelectorAll('[data-action]')].find(el=>el.dataset.action===trigger.dataset.action&&el.getClientRects().length);(trigger?.isConnected?trigger:replacement)?.focus({preventScroll:true});});
  window.addEventListener('resize',()=>{if(panel.open){panel.classList.toggle('sidebar-dialog-anchored',desktop.matches&&['sidebar-tools','sidebar-spaces','pin-shortcuts'].includes(mode));position();}});
  return {open,close:()=>{if(panel.open&&!busy)panel.close();}};
}
