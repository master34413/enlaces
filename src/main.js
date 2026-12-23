import {archivePage} from './archive-view.js';
import {archiveItem,restoreItem} from './archive.js';
const archiveDefault=()=>({type:'link',search:'',space:'',oldest:false});
let archiveState=archiveDefault();
import {uiFragment} from './ui-fragment.js';
import { validSpaceColor } from './space-colors.js';
import { folderPalette } from './views.js';
import { tr } from './i18n.js';
import { extension } from './extension/platform.js';
import { ensureCaptureInbox } from './organize-later.js';
import { recordCollection } from './collection-access.js';
import { setupShortcutSettings } from './shortcut-settings.js';
import { showWelcome } from './welcome.js';
import { renderDashboard, dashboardDirectory, setupDashboard } from './dashboard.js';
import './dashboard.css';
import { tagColors, tagColor } from './tag-colors.js';
import './style.css';
import './collection-features.css';
import './collection-detail.css';
import './collection-colors.css';
import './motion.css';
import './directories.css';
import { setupMotion, showToast, hideToast } from './motion.js';
import { setupPwa } from './pwa.js';
import { setupFavicons } from './favicons.js';
import { setupSidebar } from './sidebar.js';
import { setupSidebarActions } from './sidebar-actions.js';
import { pinRefs, savePins, pinnedEntries, setPinned, reorderPin, pinUrl } from './pinned-links.js';
import './sidebar-v2.css';
import { setupCollectionScroll } from './collection-scroll.js';
import { setupTheme } from './theme.js';
import { measurePhase } from './diagnostics.js';
import { icon } from './icons.js';
import { warmSearch } from './search-index.js';
import { setupCommandSearch } from './command-search.js';
import './navigation-search.css';
import './tag-colors.css';
import './themes.css';
import './approved-ui.css';
import './organizer.css';
import { setupOrganizer } from './organizer.js';
import { isLater, undoPending } from './organize-later.js';
import { setupQuickCapture } from './quick-capture.js';
import { setupCollectionDrag } from './collection-drag.js';
import { renderCollectionDetail } from './collection-detail.js';
import { renderSpacePage } from './space-page.js';
import { normalizeSpaceOrders, reorderCollection, sortableCollections, spaceSortMode, setSpaceSort } from './space-order.js';
import { setupSpaceOrder } from './space-order-ui.js';
import './space-order.css';
import './collection-v20.css';
import { hydratePreviews, refreshPreviewCatalog, requestPreview, watchPreviews } from './preview-client.js';
import { colors, sortModes, checkedName, convertCollection, findLink, moveCollection, orderedLinks, quickLink, quickUrl, transferLink, undoCollectionChange } from './collection-actions.js';
import { mountTagEditor } from './tag-editor.js';
import { assignTagNames, createTag, findTag, invalidateTags, removeTag, renameTag, restoreTag, tagIndex } from './tags.js';
import {
  allLinks, domain, findCollection, findSpace, inboxId,
  makeCollection, makeSpace, nameKey, newId, PERSONAL, text, webUrl,
} from './library.js';
import { transfer } from './transfer.js';
import './product.css';
import './workspace-v38.css';
import './gallery.css';
import { setLinkBackground } from './collection-actions.js';
import { previewAvailable, previewInfo, previewOrigin, allowPreviews } from './preview-client.js';
import {
  emptyWorkspace, findOrganization, firstOrganizationRoute,
  makeOrganization, organizationRoute, readOrganizationRoute,
} from './organizations.js';
import { readLibrary, writeLibrary } from './storage.js';
import {
  action, spaceViews, rowBody, collectionCardBody, collectionOptions, destinationFields, dialogFrame, empty, html, importPage,
  listPage, organizationSwitcher, quantity, shell, tagsPage, textField,
} from './views.js';

const app = document.querySelector('#app');
setupShortcutSettings();
setupDashboard(app, renderContent);
setupMotion();
setupPwa();
setupFavicons();
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const announcer = document.querySelector('#announcements');
const menu = document.createElement('div');
menu.id = 'action-menu';
menu.className = 'action-menu t-dropdown';
menu.setAttribute('popover', 'auto');
document.body.append(menu);

let workspace = emptyWorkspace();
let library = workspace.organizations[0];
let route;
let query = '';
let limit = 60;
let form;
let formTrigger;
let undo;
let committing = false;
let toastTimer;
let toastDuration = 4500;
let ready = false;
const commandSearch = setupCommandSearch({ getWorkspace: () => workspace, getActiveId: () => library.id,
  navigate, activateOrganization, canOpen: () => ready && !document.querySelector('dialog[open]') });
let previewRefresh;
watchPreviews(function refreshGallery(){
  clearTimeout(previewRefresh);
  if(!ready || route.kind!=='collection')return;
  if(menu.matches(':popover-open')||document.querySelector('dialog[open], #quick-form')){
    previewRefresh=setTimeout(refreshGallery,300);
    return;
  }
  renderContent();
});
let menuTrigger;
let pointerMenuToggle;
let tagEditor;
let tagState={};
let collectionTagFilter = '';
const collapsed = new Set();
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('enlaces-library') : null;
const rowPages=new Map();
function spaceView() {
  const saved = preference(viewKey());
  return spaceViews.find(view => view.key === saved)?.key ?? 'cards';
}
const viewKey=()=>`space-view:${library.id}/${route.id}`;
const opening=new Set();
function confirmOpenLinks(collection, count, trigger) {
  form = null;
  formTrigger = trigger;
  dialog.className = 't-modal batch-open-dialog';
  const label = tr("Abrir {0}", quantity(count,tr("enlace")));
  dialog.replaceChildren(uiFragment(dialogFrame(label, collection.name,
    `<p id="batch-explanation">${tr("Cada enlace se abrirá en una pestaña nueva en segundo plano. Seguirás en Organum.")}</p>`, label)));
  dialog.setAttribute('aria-describedby','batch-explanation');
  const picker = dialog.querySelector('form');
  picker.querySelector('footer [data-action="close-dialog"]').autofocus = true;
  return new Promise(resolve => {
    let confirmed = false;
    picker.addEventListener('submit', event => {
      event.preventDefault();
      event.stopPropagation();
      confirmed = true;
      dialog.close();
    }, {once:true});
    dialog.addEventListener('close', () => {
      dialog.removeAttribute('aria-describedby');
      resolve(confirmed);
    }, {once:true});
    dialog.showModal();
  });
}
async function openLinks(id, trigger){
  const c=findCollection(library,id)?.collection;
  if(!c?.links.length || opening.has(id) || !extension?.tabs?.create)return;
  const owner = library.id;
  const links=orderedLinks(c).map(link=>webUrl(link.url)).filter(Boolean);
  if (!links.length || dialog.open) return;
  opening.add(id);
  let opened=0;
  try {
    if (!await confirmOpenLinks(c, links.length, trigger)) return;
    const current = owner === library.id && findCollection(library,id)?.collection;
    if (!current || JSON.stringify(orderedLinks(current).map(link=>webUrl(link.url)).filter(Boolean)) !== JSON.stringify(links)) {
      notify(tr("La colección ha cambiado. Revisa los enlaces antes de abrirlos."));
      return;
    }
    const origin=await extension.tabs.getCurrent();
    if(!origin)throw domainError(tr("Vuelve a abrir Organum en una pestaña."));
    for(const url of links){
      try { await extension.tabs.create({url,windowId:origin.windowId,active:false}); opened++; }
      catch { /* Report the total below without retrying successful URLs. */ }
    }
    notify(opened===links.length?tr("Pestañas abiertas: {0}.", opened):tr("Se abrieron {0} de {1}. Revisa los enlaces de la colección.", opened, links.length));
  } finally {opening.delete(id);}
}
const sidebar = setupSidebar(app);
const sidebarActions=setupSidebarActions(app, { getLibrary: () => library, changePin, exportBackup: downloadBackup,
  pinUrl: async (value, orgId) => {
    let result;
    const saved=await commitWorkspace(current => {
      const org=findOrganization(current,orgId);
      if(!org)throw domainError(tr("La organización ya no está disponible."));
      result=pinUrl(org,value);
      invalidateTags(org);
    });
    if(!saved)throw domainError(tr("Espera a que termine el guardado y vuelve a intentarlo."));
    notify(result.alreadyPinned?tr("Este enlace ya estaba anclado."):tr("Enlace anclado."));
    return result;
  } });
const theme = setupTheme(app, preference);
const organizer=setupOrganizer(app,{getWorkspace:()=>workspace,getLibrary:()=>library,commit:commitWorkspace,notify});
const collectionScroll = setupCollectionScroll(app, () => library);
const quickCapture = setupQuickCapture(app, {
  expand: id => collapsed.delete(id),
  getLibrary: () => library, render: renderContent,
  save: async (id, fields) => {
    let reverse;
    const saved = await commit((current) => { reverse = quickLink(current, id, fields); });
    if (saved) {
      const item = getLink(library, reverse.id, id); void recordCollection(library.id,id);
      if (item) void enrichLink(item.link, reverse);
    }
    if (saved) notify(tr("Enlace guardado en esta colección."), { kind: 'collection-command', change: reverse });
    return saved;
  },
});
setupCollectionDrag(app, {
  getLibrary: () => library, getQuery: () => query || collectionTagFilter,
  expand: (id) => { if (collapsed.delete(id)) syncCollapsedCards(); },
  load: (element) => collectionScroll.loadRegion(element),
  move: async (payload, target) => {
    if (payload.orgId !== library.id) return false;
    const collection = findCollection(library, target.collectionId)?.collection;
    if (payload.kind === 'link' && collection?.sortMode && collection.sortMode !== 'manual') {
      openForm('drop-link', payload.id, target.collectionId);
      pendingDrop = { ...target, orgId: library.id };
      return false;
    }
    let change;
    const internalCollection = payload.kind === 'collection' && findCollection(library,payload.id)?.space.id === target.spaceId;
    const contentOnly=internalCollection||payload.kind==='link'&&findLink(library,payload.id)?.collection.id===target.collectionId;
    const saved = await commit((current) => { change = payload.kind === 'collection' ? internalCollection ? reorderCollection(current,payload.id,target) : moveCollection(current, payload.id, target.spaceId) : transferLink(current, payload.id, target.collectionId, { beforeId: target.beforeId, manual: true }); },{contentOnly});
    if (change) notify(payload.kind === 'collection' ? tr("Colección movida.") : tr("Enlace movido."), { kind: 'collection-command', change });
    return Boolean(saved && change);
  },
  notify,
});
let pendingDrop;
let orderNotice = '';
const spaceOrder = setupSpaceOrder(app, {getLibrary:()=>library,commit,prepare:()=>{limit=60;},announce:message=>{announcer.textContent=message;}});

function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(`enlaces:${key}`);
    localStorage.setItem(`enlaces:${key}`, value);
  } catch {
    // Preferences are optional; the library is stored in IndexedDB.
  }
}

function navigate(hash) {
  query = '';
  if (location.hash === hash) render();
  else location.hash = hash;
}

let recordedRoute;

function go(kind, id) {
  navigate(organizationRoute(library.id, kind, id));
}

function activateOrganization(id) {
  if (committing || !findOrganization(workspace, id)) return;
  if (dialog.open) dialog.close();
  if (id === library.id) return;
  navigate(preference(`view:${id}`) || firstOrganizationRoute(id));
}

function updateScope() {
  const activeId = route?.orgId || preference('organization');
  route = readOrganizationRoute(location.hash, workspace, activeId);
  const changed = Boolean(activeId && activeId !== route.orgId);
  library = findOrganization(workspace, route.orgId);
  if (changed) {

    collapsed.clear();
    collectionScroll.reset();
    undo = null;
    hideToast(toast);
  }
  preference('organization', library.id);
  if (route.kind !== 'import') preference(`view:${library.id}`, organizationRoute(library.id, route.kind, route.id));
  return changed;
}

function render() {
  sidebar.capture();
  quickCapture.capture();
  collectionScroll.capture();
  const previousMain = app.querySelector('#contenido');
  const previousScope = previousMain?.querySelector('.collection-detail')?.dataset.scope;
  const changed = updateScope();
  app.replaceChildren(uiFragment(shell(library, route, query, workspace.organizations)));
  if ((route.kind === 'collection' && previousScope === `${library.id}/${route.id}`) || (route.kind==='later' && previousMain?.dataset.laterOrg===library.id) || (route.kind==='space' && !query.trim() && previousMain?.dataset.spaceScope===`${library.id}/${route.id}/${spaceView()}`)) {
    app.querySelector('#contenido').replaceWith(previousMain);
  }
  sidebar.sync();
  theme.sync();
  renderContent();
  return changed;
}

function renderContent() {
  return measurePhase('content', renderContentNow);
}

function renderContentNow() {
  closeActionMenu();
  quickCapture.capture();
  collectionScroll.capture();
  const main = document.querySelector('#contenido');
  main.querySelector('.library-filter')?.remove();
  if (route.kind === 'dashboard') renderDashboard(main, library, workspace.revision);
  else if (['spaces','collections'].includes(route.kind)) main.replaceChildren(uiFragment(dashboardDirectory(library,route.kind,limit)));
  else if(route.kind==='archive')main.replaceChildren(uiFragment(archivePage(library,archiveState,limit)));
  else if (route.kind === 'later') organizer.render(main);
  else if (route.kind === 'tags') main.replaceChildren(uiFragment(tagsPage(library, query, limit,tagState)));
  else if (route.kind === 'collection' && findCollection(library, route.id)) renderCollectionDetail(main, library, findCollection(library, route.id), { limit, query, tagId: collectionTagFilter, view: preference('collection-view') });
  else if (query.trim()) main.replaceChildren(uiFragment(listPage(library, route, query, limit)));
  else if (route.kind === 'import') main.replaceChildren(uiFragment(importPage()));
  else if (route.kind === 'space') renderSpacePage(main, findSpace(library, route.id), collapsed, library.id, limit, library, spaceView(),rowPages.get(viewKey()));
  else main.replaceChildren(uiFragment(listPage(library, route, '', limit)));
  if (['tag', 'untagged'].includes(route.kind)) {
    main.querySelector('.heading')?.after(uiFragment(`<label class="library-filter">${icon('search')}<input id="library-filter" type="search" aria-label="${tr("Filtrar esta vista")}" placeholder="${tr("Filtrar esta vista…")}" value="${html(query)}"></label>`));
  }
  document.title = `${main.querySelector('h1').textContent} · ${library.name} · Organum`;
  const accessKey = route.kind === 'collection' ? `${library.id}/${route.id}` : '';
  if (accessKey && accessKey !== recordedRoute) void recordCollection(library.id,route.id,{saved:false});
  recordedRoute = accessKey;
  collectionScroll.restore();
  quickCapture.restore();
  void hydratePreviews(main);

  warmSearch(library);
}

function notify(message, reverse = null) {
  if (orderNotice) { message = [message,orderNotice].filter(Boolean).join(' '); orderNotice = ''; }
  clearTimeout(toastTimer);
  undo = reverse;
  announcer.textContent = message;
  toast.replaceChildren(uiFragment(`<span>${html(message)}</span>${reverse ? action(tr("Deshacer"), 'undo', { style: 'quiet', small: true }) : ''}<button type="button" class="icon-button" data-action="dismiss-toast" aria-label="${tr("Cerrar aviso")}">${icon('close')}</button>`));
  showToast(toast);
  toastDuration = reverse ? 8000 : 4500;
  scheduleToastDismissal();
}

function scheduleToastDismissal() {
  clearTimeout(toastTimer);
  if (toast.hidden || undo || toast.matches(':hover, :focus-within')) return;
  toastTimer = setTimeout(() => hideToast(toast), toastDuration);
}
toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
toast.addEventListener('pointerleave', scheduleToastDismissal);
toast.addEventListener('focusin', () => clearTimeout(toastTimer));
toast.addEventListener('focusout', () => queueMicrotask(scheduleToastDismissal));

function domainError(message) {
  return Object.assign(new Error(message), { display: true });
}

async function commitWorkspace(change, {contentOnly = false} = {}) {
  if (committing) return false;
  committing = true;
  try {
    let reset = [];
    workspace = await writeLibrary(current => { const next=change(current)||current; reset = normalizeSpaceOrders(next); return next; });
    if (reset.length) orderNotice = tr("No quedan colecciones con fecha en ese espacio. Se muestra tu orden manual.");

    channel?.postMessage('updated');
    if(contentOnly){updateScope();renderContent();}else render();
    if (orderNotice) setTimeout(()=>{if(orderNotice)notify('');},0);
    return true;
  } finally {
    committing = false;
  }
}

function commit(change, options) {
  const organizationId = library.id;
  return commitWorkspace((current) => {
    const organization = findOrganization(current, organizationId);
    if (!organization) throw domainError(tr("La organización ya no está disponible. Cambia a otra organización."));
    change(organization);
    invalidateTags(organization);
  }, options);
}

async function changePin(operation, id, beforeId) {
  let before, after;
  const saved = await commit(current => {
    before = pinRefs(current);
    if (operation === 'move') reorderPin(current, id, beforeId,true);
    else if(operation==='remove-key'){const [type,key]=JSON.parse(id);setPinned(current,key,false,type);}
    else if(operation==='add-folder'||operation==='remove-folder')setPinned(current,id,operation==='add-folder','collection');
    else setPinned(current, id, operation === 'add');
    after = [...pinRefs(current)];
  });
  if (!saved) throw domainError(tr("Espera a que termine el guardado y vuelve a intentarlo."));
  notify(operation.startsWith('add') ? tr("Acceso anclado.") : operation.startsWith('remove') ? tr("Acceso retirado.") : tr("Orden de anclados guardado."), { kind: 'pins', before, after });
  return saved;
}

function chooseOrganization(trigger) {
  if (committing || dialog.open) return;
  closeActionMenu();
  form = null;
  formTrigger = trigger;
  dialog.className = 'organization-dialog t-modal';
  dialog.replaceChildren(uiFragment(organizationSwitcher(workspace.organizations, library.id)));
  dialog.showModal();
}

function showMenu(button, kind) {
  const sameTrigger = menuTrigger === button && (menu.matches(':popover-open') || pointerMenuToggle === button);
  pointerMenuToggle = null;
  closeActionMenu();
  if (sameTrigger) { button.focus({ preventScroll: true }); return; }
  const { id, collection } = button.dataset;
  const entries = {
    link: [
      [tr("Editar enlace"), 'edit-link', 'pencil'], [tr("Copiar URL"), 'copy-link', 'copy'],
      [pinnedEntries(library).some(({ link }) => link?.id === id) ? tr("Quitar de anclados") : tr("Anclar en accesos rápidos"), 'toggle-pin', pinnedEntries(library).some(({ link }) => link?.id === id) ? 'pinOff' : 'pin'],
      [tr("Mover enlace"), 'move-link', 'move'],
      [tr("Etiquetas…"), 'edit-tags', 'tags'],
      [tr("Subir enlace"), 'raise-link', 'up'], [tr("Bajar enlace"), 'lower-link', 'down'],
      [tr("Eliminar enlace"), 'delete-link', 'trash'],
    ],
    collection: [
      ...(kind==='collection'&&extension?.runtime?.id&&extension?.tabs?.create&&findCollection(library,id)?.collection.links.length ? [[tr("Abrir {0}", quantity(findCollection(library,id).collection.links.length,tr("enlace"))),'open-collection-links','arrow']]:[]),
      [kind==='collection'&&pinnedEntries(library).some(p=>p.type==='collection'&&p.id===id)?tr("Desanclar"):tr("Anclar colección"),'toggle-folder','pin'],
      [tr("Exportar JSON…"),'export','download'],
      [tr("Renombrar colección"), 'rename-collection', 'pencil'], [tr("Mover colección"), 'move-collection', 'move'],
      [tr("Cambiar posición…"), 'position-collection', 'sort'],
      [tr("Convertir en espacio…"), 'convert-collection', 'folderPlus'], ...(collapsed.has(id)?[]:[[tr("Ordenar enlaces…"), 'sort-collection', 'sort']]), [tr("Color de tarjeta…"), 'color-collection', 'palette'],
      [tr("Eliminar colección"), 'delete-collection', 'trash'],
    ],
    space: [[tr("Color de la carpeta"),'color-space','palette'],[tr("Exportar JSON…"),'export','download'],
      ...(id === PERSONAL ? [] : [[tr("Renombrar espacio"), 'rename-space', 'pencil'], [tr("Eliminar espacio"), 'delete-space', 'trash']])],
  };
  if(kind==='link'&&route.kind==='later')entries.link=[
    [tr("Mover a colección…"),'move-pending','move'],[tr("Copiar enlace"),'copy-link','copy'],
    [pinnedEntries(library).some(({link})=>link?.id===id)?tr("Desanclar"):tr("Anclar en accesos rápidos"),'toggle-pin',pinnedEntries(library).some(({link})=>link?.id===id)?'pinOff':'pin'],
    [tr("Editar etiquetas…"),'edit-tags','tags'],[tr("Editar enlace…"),'edit-link','pencil'],[tr("Eliminar enlace…"),'delete-link','trash'],
  ];
  if (kind === 'link') {
    entries.link.splice(2, 0, [tr("Color de fondo"), 'link-color', 'palette'],
      ...(previewAvailable() ? [[tr("Actualizar vista previa"), 'update-preview', 'download']] : []));
  }
  if(kind==='link'||kind==='collection'){
    const found=kind==='collection'&&findCollection(library,id);
    if(!found||(!isLater(found.collection)&&id!==inboxId(found.space.id)))
      entries[kind].splice(-1,0,[kind==='link'?tr('Archivar enlace'):tr('Archivar colección'),'archive-'+kind,'archive']);
  }
  menuTrigger = button;
  menu.dataset.collection = collection || '';
  menu.replaceChildren(uiFragment(entries[kind].map(([label, operation, image]) => action(label, operation, {
    id, image, style: image === 'trash' ? 'quiet destructive' : 'quiet',
  })).join('')));
  menu.setAttribute('role','menu');menu.querySelectorAll('button').forEach(button=>button.setAttribute('role','menuitem'));
  const swatch = menu.querySelector('[data-action="link-color"]');
  if (swatch) {
    const current = getLink(library, id, collection)?.link.backgroundColor || 'neutral';
    swatch.append(uiFragment(`<span class="sample" data-tint="${html(current)}" aria-label="${html(colors[current])}"></span>${icon('chevron')}`));
  }
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', menu.id);
  menu.showPopover({ source: button });
  positionActions(button);
  menu.querySelector('button').focus();
}

function positionActions(button) {
  const rect = button.getBoundingClientRect();
  const left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, rect.right - menu.offsetWidth));
  const top = rect.bottom + menu.offsetHeight + 12 <= innerHeight
    ? rect.bottom + 5 : Math.max(8, rect.top - menu.offsetHeight - 5);
  menu.style.inset = `${top}px auto auto ${left}px`;
  menu.dataset.origin = top >= rect.bottom ? 'top-right' : 'bottom-right';
  menu.style.transformOrigin = `${Math.max(0, Math.min(menu.offsetWidth, rect.left + rect.width / 2 - left))}px ${top >= rect.bottom ? 0 : menu.offsetHeight}px`;
}

function chooseBackground(id, context) {
  const current = getLink(library, id, context)?.link.backgroundColor || 'neutral';
  menu.replaceChildren(uiFragment(action(tr("Volver"), 'color-back', {id, image:'chevron', style:'quiet'}).replace('<button ', '<button role="menuitem" ') +
    Object.entries(colors).map(([key, label]) => `<button type="button" class="button quiet" role="menuitemradio" aria-checked="${key===current}" data-action="apply-background" data-id="${html(id)}" data-color="${key}">
      <span class="sample" data-tint="${key}"></span>${html(label)}${key===current ? icon('check') : ''}</button>`).join('') +
    '<p role="alert" hidden></p>'));
  positionActions(menuTrigger);
  menu.querySelector('[aria-checked=true]')?.focus();
}

function closeActionMenu() {
  if (menu.matches(':popover-open')) menu.hidePopover();
}
menu.addEventListener('keydown',event=>{
  const controls=[...menu.querySelectorAll('button')];const at=controls.indexOf(document.activeElement);
  if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();controls[event.key==='Home'?0:event.key==='End'?controls.length-1:(at+(event.key==='ArrowDown'?1:-1)+controls.length)%controls.length]?.focus();}
  if(event.key==='Escape'){event.preventDefault();menu.hidePopover();menuTrigger?.focus({preventScroll:true});}
});

app.addEventListener('contextmenu', event => {
  const link=event.target.closest('[data-pin-link]');
  if(!link)return;
  event.preventDefault();showMenu(link,'link');
});
app.addEventListener('keydown', event => {
  const link=event.target.closest('[data-pin-link]');
  if(link&&(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')){event.preventDefault();showMenu(link,'link');}
});

// Native light-dismiss can run before click. Remember whether this pointer press
// started on the already-open invoker so it does not accidentally reopen.
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-action]');
  pointerMenuToggle = menu.matches(':popover-open') && button === menuTrigger ? button : null;
}, true);
menu.addEventListener('beforetoggle', (event) => {
  if (event.newState === 'closed') menuTrigger?.setAttribute('aria-expanded', 'false');
});
window.addEventListener('resize', closeActionMenu);
document.addEventListener('scroll', (event) => { if (!menu.contains(event.target)) closeActionMenu(); }, true);

function previewSelection(links, trigger) {
  if (dialog.open || committing) return;
  const orgId = library.id;
  const candidates = links.filter(link => previewOrigin(link.url));
  if (!candidates.length) return notify(tr("Selecciona un enlace HTTPS público."));
  form = null;
  formTrigger = trigger;
  dialog.className = 'preview-dialog t-modal';
  dialog.replaceChildren(uiFragment(dialogFrame(tr("Completar información"),
    tr("Organum consultará las páginas seleccionadas sin enviar cookies. Puedes guardar enlaces sin dar permiso."),
    `<div class="preview-choices"></div>
     <label class="preview-auto"><input type="checkbox" name="automatic"> ${tr("Consultar estos sitios al guardar nuevos enlaces")}</label>
     <p role="status"></p>`, tr("Consultar sitios"))));
  const picker = dialog.querySelector('form');
  const output = picker.querySelector('[role=status]');
  const submit = picker.querySelector('[type=submit]');
  const choices = picker.querySelector('.preview-choices');
  const auto = picker.elements.automatic;
  let offset = 0;
  const cdn = new Map();
  const selection = () => [...choices.querySelectorAll('input:checked')].map(box => candidates[Number(box.value)]);
  function count() {
    const selected = selection();
    const sites = new Set(selected.map(l => previewOrigin(l.url)));
    output.textContent = tr("Enlaces: {0} de {1} · Sitios: {2}",selected.length,candidates.length,sites.size);
    submit.disabled = !selected.length;
  }
  function showPage() {
    cdn.clear();
    submit.textContent = tr("Consultar sitios");
    choices.replaceChildren(uiFragment(candidates.slice(offset, offset+20).map((link, i) =>
      `<label><input type="checkbox" checked value="${offset+i}"><span>${html(link.title)}<small>${html(new URL(link.url).hostname)}</small></span></label>`).join('')));
    if (candidates.length > 20) {
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'button quiet';
      next.textContent = offset+20 < candidates.length ? tr("Siguiente grupo") : tr("Primer grupo");
      next.onclick = () => { offset = offset+20 < candidates.length ? offset+20 : 0; showPage(); choices.scrollTop=0; choices.querySelector('input').focus(); };
      choices.append(next);
    }
    count();
  }
  showPage();
  choices.onchange = count;
  picker.onsubmit = async event => {
    event.preventDefault();
    event.stopPropagation();
    if (submit.disabled) return;
    const selected = selection();
    const origins = [...new Set(selected.map(link => previewOrigin(link.url)))];
    const error = picker.querySelector('#form-error');
    error.hidden = true;
    submit.disabled = true;
    choices.inert = true;
    auto.disabled = true;
    try {
      const extra = selected.map(link => cdn.get(link.id)).filter(Boolean);
      if (!await allowPreviews(origins, auto.checked, extra)) {
        error.textContent = tr("No se concedió el permiso. Puedes guardar el enlace sin imagen.");
        error.hidden = false;
        return;
      }
      let saved = 0, covers = 0, pending = 0;
      for (const [i, link] of selected.entries()) {
        if (!picker.isConnected || !dialog.open || library.id !== orgId) return;
        output.textContent = tr("Consultando {0} de {1}", i+1, selected.length);
        if (findLink(library,link.id)?.link.url !== link.url) continue;
        const result = await enrichLink(link, undo?.change?.id === link.id ? undo.change : null, true);
        if (result.ok) saved++;
        if (result.hasImage) covers++;
        const field = choices.querySelector(`input[value="${candidates.indexOf(link)}"]`);
        if (field) {
          field.checked = !result.ok || Boolean(result.needsOrigin);
          const label = field.closest('label').querySelector('small');
          if (result.needsOrigin) {
            pending++;
            cdn.set(link.id, 'https://' + result.needsOrigin + '/*');
            label.textContent = tr("Permitir portada de {0}",result.needsOrigin);
          } else {
            cdn.delete(link.id);
            label.textContent = result.ok ? (result.hasImage ? tr("Vista previa guardada para usarla sin conexión.") : tr("Información guardada sin portada.")) : result.error || tr("No se pudo obtener la imagen. Puedes volver a intentarlo.");
          }
        }
      }
      output.textContent = tr("Actualizados: {0} · Portadas: {1} · Fallidos: {2}",saved,covers,selected.length-saved);
      submit.textContent = pending ? tr("Autorizar portadas") : tr("Reintentar");
      picker.querySelector('footer [data-action=close-dialog]').textContent = tr("Cerrar");
    } catch {
      error.textContent = tr("No se pudo obtener la imagen. Puedes volver a intentarlo.");
      error.hidden = false;
    } finally {
      choices.inert = false;
      auto.disabled = false;
      submit.disabled = !selection().length;
    }
  };
  dialog.showModal();
}

async function enrichLink(link, reverse, manual = false) {
  const orgId = library.id;
  const {id, url, title} = link;
  const cached = !manual && previewInfo(url);
  const result = cached?.title && cached.hasImage ? {ok:true,title:cached.title} : await requestPreview(url, {manual});
  // Reuse a matching tab only if the user already granted tabs access.
  if (!result.title && !manual && link.autoTitle && extension?.tabs) {
    if (cached?.title) result.title = cached.title;
    else try {
      if (await extension.permissions.contains({permissions:['tabs']})) {
        const tabs = await extension.tabs.query({currentWindow:true});
        const tab = tabs.find(t => !t.incognito && t.url === url && t.title && t.title !== url);
        if (tab) result.title = tab.title.trim().slice(0,500);
      }
    } catch { /* Saving a link never requires tab access. */ }
  }
  if (result.title && (link.autoTitle || (manual && title === domain(url) && link.autoTitle !== false)) && orgId === library.id && !committing) {
    try {
      let expected;
      await commit(current => {
        const target = findLink(current, id)?.link;
        if (target?.url !== url || target.title !== title || target.autoTitle !== link.autoTitle) return;
        const unchanged = reverse?.kind === 'quick-add' && JSON.stringify(target) === reverse.expected;
        target.title = result.title;
        delete target.autoTitle;
        if (unchanged) expected = JSON.stringify(target);
      }, {contentOnly:true});
      if (expected) reverse.expected = expected;
    } catch { return {ok:false,error:tr("No se pudo guardar el título.")}; }
  }
  return result;
}

function getLink(source, id, collectionId) {
  let current = findCollection(source, collectionId);
  const link = current?.collection.links.find((item) => item.id === id);
  if (link) return { ...current, link };
  return allLinks(source).find((item) => item.link.id === id);
}

function requiredName(value, siblings, activeId) {
  const name = text(value);
  if (!name) throw domainError(tr("Escribe un nombre."));
  if (siblings.some((item) => item.id !== activeId && nameKey(item.name) === nameKey(name))) {
    throw domainError(tr("Ya existe un elemento con ese nombre. Escribe otro nombre."));
  }
  return name;
}

function openForm(kind, id, context, trigger) {
  closeActionMenu();
  pendingDrop = null;
  const focusTags = kind === 'edit-tags';
  if (focusTags) kind = 'edit-link';
  const current = kind === 'add-link'
    ? findCollection(library, id || inboxId(PERSONAL))
    : ['edit-link', 'move-link', 'position-link', 'drop-link'].includes(kind)
      ? getLink(library, id, context)
      : findCollection(library, id);
  const space = current?.space || findSpace(library, id) || findSpace(library, PERSONAL);
  const collection = current?.collection;
  const link = current?.link;
  if ((['edit-link', 'move-link', 'position-link', 'drop-link'].includes(kind) && !link) ||
    (['rename-collection', 'delete-collection', 'move-collection', 'position-collection', 'convert-collection', 'sort-collection', 'color-collection'].includes(kind) && !collection)) return;

  const commonDestination = (searchable = false) => destinationFields(library, space, collection, { searchable });
  const linkFields = () => textField(tr("Dirección web"), 'url', {
    value: link?.url, placeholder: 'https://ejemplo.com/articulo', type: 'url', autofocus: true,
  }) + textField(tr("Título (opcional)"), 'linkTitle', { value: link?.title, hint: tr("Si lo dejas vacío, se mostrará el dominio.") }) +
    '<div class="link-destination">' + commonDestination() + '</div><div id="tag-editor" class="tag-editor"></div>';
  // Avoid name and title as field keys: the sanitizer removes DOM property collisions in Gecko.
  const nameField = (value, placeholder) => textField(tr("Nombre"), 'itemName', { value, placeholder, autofocus: true });
  const tagColorField = (tag) => `<label class="field">${tr("Color de etiqueta")}<select name="tagColor">${Object.entries(tagColors).map(([key, label]) => `<option value="${key}"${key === tagColor(tag || { name: '' }) ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
  let contents;
  switch (kind) {
    case 'create-tag':
      contents = dialogFrame(tr("Crear etiqueta"), tr("La etiqueta estará disponible en todos los espacios de esta organización."), nameField('', tr("Diseño")) + tagColorField(), tr("Crear etiqueta"));
      break;
    case 'rename-tag':
      if (!findTag(library, id)) return;
      contents = dialogFrame(tr("Renombrar etiqueta"), tr("El nuevo nombre aparecerá en todos sus enlaces."), nameField(findTag(library, id).name) + tagColorField(findTag(library, id)), tr("Guardar cambios"));
      break;
    case 'delete-tag':
      if (!findTag(library, id)) return;
      contents = dialogFrame(tr("¿Eliminar «{0}»?", findTag(library, id).name), tr("Se quitará de {0}. Los enlaces y sus colecciones se conservarán.", quantity(tagIndex(library).tags.get(id).links.length, tr("enlace"))), '', tr("Eliminar etiqueta"), { danger: true });
      break;
    case 'create-org':
      contents = dialogFrame(tr("Crear organización"), tr("Empieza con un espacio Personal. Puedes añadir más espacios después."),
        textField(tr("Nombre de la organización"), 'itemName', { placeholder: tr("Proyectos"), autofocus: true }), tr("Crear organización"));
      break;
    case 'add-link':
      contents = dialogFrame(tr("Añadir enlace"), library.name,
        textField(tr('Enlace'), 'url', {placeholder:'https://example.com',autofocus:true}) + `<p>${tr('Se guardará en Organizar después.')}</p>`, tr("Guardar enlace"));
      break;
    case 'edit-link':
      contents = dialogFrame(tr("Editar enlace"), library.name, linkFields(), tr("Guardar cambios"), { side: true });
      break;
    case 'move-link':
      contents = dialogFrame(tr("Mover enlace"), tr("Elige el espacio y la colección de destino."),
        `<div class="form-context"><strong>${html(link.title)}</strong><small>${tr("Ahora en {0} / {1}", html(space.name), html(collection.name))}</small></div>` +
        commonDestination(true) + `<details><summary>${tr("Crear espacio de destino")}</summary>` + textField(tr("Nombre del nuevo espacio"), 'newSpace') + `<small>${tr("El enlace irá a Sin clasificar del nuevo espacio.")}</small></details>`, tr("Mover enlace"), { side: true });
      break;
    case 'position-link':
      contents = dialogFrame(tr("Mover a posición"), tr("Elige la posición dentro de esta colección. Se activará el orden Manual."), textField(tr("Posición"), 'position', { value: collection.links.indexOf(link) + 1, type: 'number', autofocus: true, hint: tr("De 1 a {0}", collection.links.length) }), tr("Mover enlace"));
      break;
    case 'position-collection': {
      if (spaceSortMode(space) !== 'manual') {
        contents = dialogFrame(tr("Cambiar a Manual"), tr("Para elegir una posición, selecciona Manual en Ordenar colecciones. Tu orden anterior se conserva."), '', tr("Cambiar a Manual"));
      } else {
        const items = sortableCollections(space), position = items.indexOf(collection) + 1;
        contents = dialogFrame(tr("Cambiar posición"), `${collection.name} · ${space.name}`,
          textField(tr("Posición"), 'position', { value: position, type: 'number', autofocus: true, hint: tr("De 1 a {0}", items.length) }).replace('name="position"', `name="position" min="1" max="${items.length}" step="1"`) + `<p class="collection-position-preview" aria-live="polite">${tr("Elige la posición dentro de este espacio.")}</p>`, tr("Mover colección"));
      }
      break;
    }
    case 'drop-link':
      contents = dialogFrame(tr("Cambiar a orden Manual"), tr("Para insertar el enlace en esa posición se cambiará el orden de destino a Manual."), `<p>${tr("El orden anterior no se modificará hasta confirmar. Puedes deshacer el movimiento.")}</p>`, tr("Cambiar a Manual y mover"));
      break;
    case 'create-space':
      contents = dialogFrame(tr("Crear espacio"), tr("Usa un espacio para agrupar colecciones."), nameField('', tr("Aprender ajedrez")), tr("Crear espacio"));
      break;
    case 'color-space': {
      const targetSpace = findSpace(library,id);
      if (!targetSpace) return;
      contents = dialogFrame(tr("Color de la carpeta"), tr("Solo cambia la carpeta del espacio. Las colecciones conservan sus propios colores."), folderPalette(targetSpace),tr("Guardar"));
      break;
    }
    case 'rename-space':
      contents = dialogFrame(tr("Renombrar espacio"), tr("Los enlaces y las colecciones seguirán en este espacio."), nameField(space.name), tr("Guardar nombre"));
      break;
    case 'create-collection':
      contents = dialogFrame(tr("Crear colección"), tr("Agrupa enlaces dentro de un espacio."),
        destinationFields(library, space, null, { onlySpace: true }) + nameField('', tr("Tácticas")), tr("Crear colección"));
      break;
    case 'rename-collection':
      contents = dialogFrame(tr("Renombrar colección"), tr("Los enlaces seguirán en la misma colección."),
        nameField(collection.name), tr("Guardar nombre"));
      break;
    case 'move-collection':
      contents = dialogFrame(tr("Mover colección"), tr("Sus enlaces se moverán con ella y conservarán su orden."),
        `<div class="form-context"><strong>${html(collection.name)}</strong><small>${tr("Ahora en {0}", html(space.name))}</small></div>` +
        destinationFields(library, space, null, { onlySpace: true, searchable: true }) + textField(tr("Nombre en destino"), 'itemName', { value: collection.name }) + `<details><summary>${tr("Crear espacio de destino")}</summary>` + textField(tr("Nombre del nuevo espacio"), 'newSpace') + '</details>', tr("Mover colección"));
      break;
    case 'convert-collection':
      contents = dialogFrame(tr("Convertir en espacio"), tr("Esta colección dejará de aparecer en {0}. Sus {1} enlaces irán a Sin clasificar dentro del nuevo espacio, conservando títulos, etiquetas y orden.", space.name, collection.links.length), nameField(collection.name) + `<p>${tr("La conversión se puede deshacer mientras el nuevo espacio no haya cambiado.")}</p>`, tr("Convertir en espacio"));
      break;
    case 'sort-collection':
      contents = dialogFrame(tr("Ordenar enlaces"), tr("El orden Manual se conserva al cambiar de modo."), `<label class="field"><span>${tr("Orden")}</span><select name="sortMode">${Object.entries(sortModes).map(([value, label]) => `<option value="${value}"${(collection.sortMode || 'manual') === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`, tr("Guardar orden"));
      break;
    case 'color-collection':
      contents = dialogFrame(tr("Color de tarjeta"), tr("El color se aplica al fondo, cabecera, pie, borde e icono, en claro y oscuro."), `<fieldset class="color-options"><legend>Color</legend>${Object.entries(colors).map(([value, label]) => `<label data-color="${value}"><input type="radio" name="color" value="${value}"${(collection.color || 'neutral') === value ? ' checked' : ''}><span class="color-swatch" aria-hidden="true"></span>${html(label)}</label>`).join('')}</fieldset><div class="color-preview collection-card" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}"><div class="collection-head">${html(collection.name)}</div><p>${tr("Tus enlaces y etiquetas")}</p><footer class="collection-foot">${tr("＋ Añadir enlace")}</footer></div>`, tr("Guardar color"));
      break;
    case 'delete-collection':
      contents = dialogFrame(tr("¿Eliminar «{0}»?", collection.name), collection.links.length
        ? tr("Los enlaces se moverán a Sin clasificar en este espacio.") : tr("La colección está vacía."),
      '', tr("Eliminar colección"), { danger: true });
      break;
    case 'delete-space':
      contents = dialogFrame(tr("¿Eliminar «{0}»?", space.name), tr("Solo puedes eliminar un espacio sin colecciones ni enlaces pendientes."),
        '', tr("Eliminar espacio"), { danger: true });
      break;
    default:
      return;
  }
  form = { kind, id, context };
  if (!dialog.contains(trigger)) formTrigger = trigger;
  dialog.className = (['edit-link', 'move-link'].includes(kind) ? 'side ' : kind==='add-link'?'simple-add-dialog ':'') + 't-modal';
  dialog.replaceChildren(uiFragment(contents));
  tagEditor = kind === 'edit-link' ? mountTagEditor(dialog.querySelector('#tag-editor'), library,
    link || (route.kind === 'tag' ? { tagIds: [route.id] } : undefined)) : null;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('[autofocus]')?.focus();
  if (focusTags) tagEditor?.focus();
}

function destination(current, fields) {
  const result = findCollection(current, fields.collection);
  if (!result || result.space.id !== fields.space) throw domainError(tr("Selecciona una colección del espacio elegido."));
  return result;
}

function saveLink(current, fields, kind, id, context) {
  if (kind === 'add-link') {
    const url = quickUrl(fields.url);
    if (!url) throw domainError(tr('Introduce una URL completa que empiece por https:// o http://.'));
    const target = ensureCaptureInbox(current);
    if (target.collection.links.some(link => new URL(link.url).href === new URL(url).href)) throw Object.assign(domainError(tr('Este enlace ya está en la colección.')), {existingCollection:target.collection.id});
    const reverse = quickLink(current,target.collection.id,{url});
    return {message:tr('Enlace guardado en {0}.',target.collection.name),showCollection:target.collection.id,addedLink:reverse.id,reverse:{kind:'collection-command',change:reverse}};
  }
  if (kind === 'move-link') {
    if (text(fields.newSpace)) {
      const space = makeSpace(checkedName(fields.newSpace, current.spaces));
      current.spaces.push(space);
      fields.space = space.id; fields.collection = inboxId(space.id);
    }
    const to = destination(current, fields);
    const change = transferLink(current, id, to.collection.id);
    return { message: tr("Enlace movido a {0}.", to.collection.name), route: ['collection', to.collection.id], reverse: change && { kind: 'collection-command', change } };
  }
  const to = destination(current, fields);
  const from = kind === 'add-link' ? null : getLink(current, id, context);
  if (kind !== 'add-link' && !from) throw domainError(tr("El enlace ya no está en la biblioteca."));
  if (kind === 'move-link' && to.collection.id === from.collection.id) throw domainError(tr("Elige una colección distinta."));
  const url = kind === 'move-link' ? from.link.url : quickUrl(fields.url);
  if (!url) throw domainError(tr("Introduce una URL completa que empiece por https:// o http://."));
  const title = kind === 'move-link' ? from.link.title : text(fields.linkTitle) || domain(url);
  const duplicate = to.collection.links.some((link) =>
    link.id !== id && new URL(link.url).href === new URL(url).href);
  if (duplicate && (to.collection.id !== from?.collection.id || from.link.url !== url)) {
    throw domainError(tr("Esta URL ya está en la colección. Elige otra colección o edita el enlace guardado."));
  }
  const link = { ...(from?.link || { id: newId(), createdAt: new Date().toISOString(), dateSource: 'captured' }), url, title };
  if (kind !== 'move-link') link.autoTitle = !text(fields.linkTitle);
  if (kind !== 'move-link') assignTagNames(current, link, fields.tagNames || []);
  if (from) {
    const index = from.collection.links.indexOf(from.link);
    if (to.collection === from.collection) {
      to.collection.links[index] = link;
      return { message: tr("Cambios guardados.") };
    }
    from.collection.links.splice(index, 1);
    to.collection.links.unshift(link);
    return {
      message: tr("Enlace movido a {0}.", to.collection.name),
      route: ['collection', to.collection.id],
      reverse: { id: link.id, original: from.collection.id, destination: to.collection.id, index },
    };
  }
  to.collection.links.unshift(link);
  return { message: tr("Enlace guardado en {0}.", to.collection.name), showCollection: to.collection.id, addedLink:link.id };
}

function saveFolder(current, fields, kind, id) {
  if (kind === 'color-space') {
    const targetSpace = findSpace(current,id);
    if (!targetSpace) throw domainError(tr('El espacio ya no está disponible.'));
    if (!validSpaceColor(fields.folderColor)) throw domainError(tr('Elige un color válido.'));
    targetSpace.folderColor = fields.folderColor;
    return { message: tr('Color de carpeta guardado.') };
  }
  const collectionRef = findCollection(current, id);
  const collection = collectionRef?.collection;
  if(isLater(collection)&&['delete-collection','convert-collection'].includes(kind))throw domainError(tr("Organizar después se gestiona desde Biblioteca. Mueve sus enlaces para vaciarla."));
  const space = collectionRef?.space || findSpace(current, id);
  const selected = findSpace(current, fields.space);
  if(kind==='delete-space'&&space?.collections.some(isLater))throw domainError(tr("Este espacio contiene Organizar después. Mueve esa colección a otro espacio antes de eliminarlo."));
  if (kind === 'create-space') {
    const added = makeSpace(requiredName(fields.itemName, current.spaces));
    current.spaces.push(added);
    return { route: ['space', added.id], message: tr("Espacio creado.") };
  }
  if (kind === 'create-collection') {
    if (!selected) throw domainError(tr("Selecciona un espacio."));
    const added = makeCollection(requiredName(fields.itemName, selected.collections));
    selected.collections.push(added);
    return { route: ['space', selected.id], message: tr("Colección creada.") };
  }
  if (!space) throw domainError(tr("El espacio ya no está disponible."));
  if (kind === 'rename-space' && space.id !== PERSONAL) {
    space.name = requiredName(fields.itemName, current.spaces, space.id);
    return { message: tr("Nombre guardado.") };
  }
  if (kind === 'delete-space' && space.id !== PERSONAL) {
    if (space.collections.some((item) => item.id !== inboxId(space.id) || item.links.length)) {
      throw domainError(tr("Mueve primero las colecciones y los enlaces de Sin clasificar."));
    }
    current.spaces = current.spaces.filter((item) => item.id !== space.id);
    return { route: ['all'], message: tr("Espacio eliminado.") };
  }
  if (!collection || collection.id === inboxId(space.id)) throw domainError(tr("La colección no se puede cambiar."));
  if (kind === 'rename-collection') {
    collection.name = requiredName(fields.itemName, space.collections, collection.id);
    return { message: tr("Nombre guardado.") };
  }
  if (kind === 'move-collection') {
    let destinationSpace = selected;
    if (text(fields.newSpace)) { destinationSpace = makeSpace(checkedName(fields.newSpace, current.spaces)); current.spaces.push(destinationSpace); }
    const change = moveCollection(current, id, destinationSpace?.id, fields.itemName);
    return { route: ['space', destinationSpace.id], message: tr("Colección movida a {0}.", destinationSpace.name), reverse: { kind: 'collection-command', change } };
  } else {
    findCollection(current, inboxId(space.id)).collection.links.push(...collection.links);
  }
  space.collections = space.collections.filter((item) => item !== collection);
  return kind === 'move-collection'
    ? { route: ['space', selected.id], message: tr("Colección movida a {0}.", selected.name) }
    : { route: ['space', space.id], message: tr("Colección eliminada.") };
}

async function submitForm(event) {
  event.preventDefault();
  if (!form || committing) return;
  const { kind, id, context } = form;
  const fields = Object.fromEntries(new FormData(event.target));
  const submit = dialog.querySelector('[type=submit]');
  const error = dialog.querySelector('#form-error');
  const nameInput = event.target.elements.namedItem('itemName') ?? (kind === 'add-link' ? event.target.elements.url : null);
  nameInput?.removeAttribute('aria-invalid');
  nameInput?.removeAttribute('aria-describedby');
  error.hidden = true;
  submit.disabled = true;
  try {
    if (tagEditor) fields.tagNames = tagEditor.names();
    if (kind === 'create-org') {
      let added;
      await commitWorkspace((current) => {
        const name = text(fields.itemName);
        if (!name) throw domainError(tr("Escribe un nombre para la organización."));
        if (name.length > 80) throw domainError(tr("Usa un nombre de hasta 80 caracteres."));
        if (current.organizations.some((item) => nameKey(item.name) === nameKey(name))) {
          throw domainError(tr("Ya existe una organización con ese nombre. Escribe otro."));
        }
        added = makeOrganization(name);
        current.organizations.push(added);
      });
      dialog.close();
      navigate(firstOrganizationRoute(added.id));
      return;
    }
    const originId = library.id;
    let result;
    await commit((current) => {
      if (kind === 'create-tag') {
        const tag = createTag(current, fields.itemName);
        tag.color = Object.hasOwn(tagColors, fields.tagColor) ? fields.tagColor : tagColor(tag);
        result = { route: ['tag', tag.id], message: tr("Etiqueta creada.") };
      } else if (kind === 'rename-tag') {
        renameTag(current, id, fields.itemName);
        if (Object.hasOwn(tagColors, fields.tagColor)) findTag(current, id).color = fields.tagColor;
        result = { message: tr("Etiqueta renombrada.") };
      } else if (kind === 'delete-tag') {
        const change = removeTag(current, id);
        result = { route: ['tags'], message: tr("Etiqueta eliminada."), reverse: { kind: 'tag', change } };
      } else if (kind === 'convert-collection') {
        const change = convertCollection(current, id, fields.itemName);
        result = { route: ['space', change.addedId], message: tr("Espacio creado. Enlaces trasladados a Sin clasificar."), reverse: { kind: 'collection-command', change } };
      } else if (kind === 'sort-collection' || kind === 'color-collection') {
        const collection = findCollection(current, id)?.collection;
        if (!collection) throw domainError(tr("La colección ya no existe."));
        if (kind === 'sort-collection') {
          if (!Object.hasOwn(sortModes, fields.sortMode)) throw domainError(tr("Elige un orden válido."));
          collection.sortMode = fields.sortMode;
        } else {
          if (!Object.hasOwn(colors, fields.color)) throw domainError(tr("Elige un color válido."));
          collection.color = fields.color;
        }
        result = { message: kind === 'sort-collection' ? tr("Orden guardado.") : tr("Color de tarjeta guardado.") };
      } else if (kind === 'position-collection') {
        const found = findCollection(current,id);
        if (!found) throw domainError(tr("La colección ya no está disponible."));
        if (fields.position === undefined) {
          setSpaceSort(found.space,'manual');
          result = {message:tr("Orden manual restaurado."),reopenPosition:id};
        } else {
          const change = reorderCollection(current,id,{position:Number(fields.position)});
          result = {message:tr("Colección movida a la posición {0}.", Number(fields.position)),reverse:change&&{kind:'collection-command',change}};
        }
      } else if (kind === 'position-link' || kind === 'drop-link') {
        const target = kind === 'drop-link' ? pendingDrop : { collectionId: getLink(current, id, context)?.collection.id, position: Number(fields.position) };
        if (!target || (target.orgId && target.orgId !== current.id)) throw domainError(tr("El destino ya no está disponible."));
        const change = transferLink(current, id, target.collectionId, { ...target, manual: true });
        result = { message: tr("Posición guardada."), reverse: change && { kind: 'collection-command', change } };
      } else result = ['add-link', 'edit-link', 'move-link'].includes(kind)
        ? saveLink(current, fields, kind, id, context) : saveFolder(current, fields, kind, id);
    });
    const closed=result.reopenPosition?new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true})):null;
    dialog.close();
    if(closed)await closed;
    if (library.id !== originId) return;
    if (result.route) go(...result.route);
    if (result.showCollection) {
      const item = getLink(library,result.addedLink,result.showCollection);
      if (item) void enrichLink(item.link, result.reverse?.change);
      void recordCollection(library.id,result.showCollection);
      collapsed.delete(result.showCollection);
      renderContent();
    }
    notify(result.message, result.reverse);
    if (result.addedLink) toast.querySelector('span').after(uiFragment(action(tr('Ver enlace'), 'view-saved-collection', {id:result.showCollection,style:'quiet',small:true})));
    if (result.reopenPosition) openForm('position-collection',result.reopenPosition);
  } catch (errorThrown) {
    error.textContent = errorThrown.display ? errorThrown.message : tr("No se guardaron los cambios. Vuelve a intentarlo.");
    error.hidden = false;
    if (errorThrown.existingCollection) { const link = document.createElement('a'); link.href = organizationRoute(library.id,'collection',errorThrown.existingCollection); link.textContent = tr('Ver enlace guardado'); link.addEventListener('click',()=>dialog.close()); error.append(' ',link); }
    if (nameInput && errorThrown.display) {
      nameInput.setAttribute('aria-invalid', 'true');
      nameInput.setAttribute('aria-describedby', error.id);
      nameInput.focus();
    }
  } finally {
    submit.disabled = false;
  }
}

async function deleteLink(id, context) {
  let reverse;
  if (await commit((current) => {
    const found = getLink(current, id, context);
    if (!found) throw domainError(tr("El enlace ya no está en la biblioteca."));
    const index = found.collection.links.indexOf(found.link);
    reverse = { original: found.collection.id, index, removed: found.link, pinnedBefore: [...pinRefs(current)] };
    found.collection.links.splice(index, 1);
  })) notify(tr("Enlace eliminado."), reverse);
}

async function undoChange() {
  const change = undo;
  if (!change) return;
  if(change.kind==='archive'){
    if(await commit(org=>{
      if(org.id!==change.orgId)throw domainError(tr('El destino cambió. Vuelve a elegirlo.'));
      restoreItem(org,change.key);
      if(JSON.stringify(pinRefs(org))===JSON.stringify(change.after))savePins(org,change.pins);
    }))notify(tr('Elemento restaurado.'));
    return;
  }
  if(change.kind==='pending-batch'){
    if(await commitWorkspace(current=>undoPending(current,change)))notify(tr("Movimiento deshecho."));
    return;
  }
  if (change.kind === 'pins') {
    if (await commit(current => {
      if (JSON.stringify(pinRefs(current)) !== JSON.stringify(change.after)) throw domainError(tr("Los anclados cambiaron. Revisa su orden actual."));
      savePins(current,change.before);
    })) notify(tr("Cambio de anclados deshecho."));
    return;
  }
  if (change.kind === 'collection-command') {
    if (await commit((current) => undoCollectionChange(current, change.change),{contentOnly:change.change.kind==='sequence'&&change.change.before.length===1})) {
      if (['conversion', 'collection-move'].includes(change.change.kind)) go('space', change.change.original);
      else if (change.change.kind === 'sequence' && route.kind === 'collection') go('collection', change.change.before[0].id);
      notify(tr("Cambio deshecho."));
    }
    return;
  }
  if (change.kind === 'tag') {
    if (await commit((current) => restoreTag(current, change.change))) {
      go('tag', change.change.tag.id);
      notify(tr("Etiqueta restaurada."));
    }
    return;
  }
  const { original, index, removed, id, destination: currentId } = change;
  if (await commit((current) => {
    const target = findCollection(current, original);
    if (!target) throw domainError(tr("La colección original ya no existe."));
    if (removed) {
      target.collection.links.splice(index, 0, removed);
      if (change.pinnedBefore?.some(p=>p.type==='link'&&p.id===removed.id)) {
        const ids = [...pinRefs(current)];
        if (ids.length < 9 && !ids.some(p=>p.type==='link'&&p.id===removed.id)) ids.splice(Math.min(change.pinnedBefore.findIndex(p=>p.id===removed.id), ids.length), 0, {type:"link",id:removed.id});
        savePins(current,ids);
      }
      return;
    }
    const moved = getLink(current, id, currentId);
    if (!moved || moved.collection.id !== currentId) throw domainError(tr("El enlace ya cambió de ubicación."));
    moved.collection.links.splice(moved.collection.links.indexOf(moved.link), 1);
    target.collection.links.splice(index, 0, moved.link);
  })) {
    go('collection', original);
    notify(tr("Cambio deshecho."));
  }
}

function openTransfer(file,context) {
  transfer({workspace,active:library.id,file,context,navigate,updated:async()=>{
    channel?.postMessage('updated');
    workspace=await readLibrary();
    render();
  }});
}
function downloadBackup(context){openTransfer(null,context);}

function restoreControl(operation, id) {
  for (const element of document.querySelectorAll('[data-action]')) {
    if (element.dataset.action === operation && element.dataset.id === id) {
      element.focus();
      return;
    }
  }
  document.querySelector('#contenido')?.focus({ preventScroll: true });
}

function toggleCollections(button) {
  const { id, action: operation } = button.dataset;
  if (operation === 'toggle-collection') {
    if (!collapsed.delete(id)) collapsed.add(id);
  } else {
    const collections = findSpace(library, id).collections.filter((item) => !isLater(item) && (item.id !== inboxId(id) || item.links.length));
    const expand = collections.every((item) => collapsed.has(item.id));
    for (const item of collections) {
      if (expand) collapsed.delete(item.id);
      else collapsed.add(item.id);
    }
  }
  syncCollapsedCards(operation === 'toggle-all');
  button.focus({ preventScroll: true });
}

function syncCollapsedCards(instant = false) {
  closeActionMenu();
  collectionScroll.capture();
  let initialized = false;
  for (const card of app.querySelectorAll('.collection-card')) {
    const id = card.dataset.collectionCard;
    const closing = collapsed.has(id);
    if (card.classList.contains('collapsed') === closing) continue;
    card.toggleAttribute('data-collapse-instant', instant);
    const current = findCollection(library, id);
    if (!current) continue;
    const body = card.querySelector('.card-body');
    // Bodies omitted during a full render while folded are initialized only on
    // first expansion. Existing rows, favicons and draft inputs stay connected.
    if (!closing && !body.firstElementChild) {
      body.replaceChildren(uiFragment(card.closest('.space-rows') ? rowBody(current.collection,library,!!card.closest('.space-header')) : collectionCardBody(library, current.collection)));
      initialized = true;
    }
    card.classList.toggle('collapsed', closing);
    body.hidden = closing;
    const toggle = card.querySelector('[data-action="toggle-collection"]');
    const label = `${closing ? tr("Expandir") : tr("Contraer")} ${current.collection.name}`;
    toggle.setAttribute('aria-expanded', String(!closing));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  const toggleAll = app.querySelector('[data-action="toggle-all"]');
  if (toggleAll) {
    const space = findSpace(library, toggleAll.dataset.id);
    const collections = space.collections.filter(item => !isLater(item) && (item.id !== inboxId(space.id) || item.links.length));
    const allCollapsed = collections.length > 0 && collections.every(item => collapsed.has(item.id));
    toggleAll.replaceChildren(uiFragment(icon(allCollapsed ? 'expand' : 'collapse') + (allCollapsed ? tr("Expandir todo") : tr("Contraer todo"))));
  }
  collectionScroll.restore();
  if (initialized && !app.querySelector('.quick-capture')) quickCapture.restore();
}

document.addEventListener('click', async (event) => {
  if (!ready) return;
  const target = event.target.closest('[data-action]');
  if (!target) {
    const navLink = event.target.closest('a[href^="#"]');
    if (navLink?.classList.contains('skip-link')) {
      event.preventDefault();
      document.querySelector('#contenido').focus();
      return;
    }
    if (navLink?.closest('.rail') && app.classList.contains('nav-open')) {
      app.querySelector('[data-action=toggle-nav]').click();
    }
    if (query && navLink && navLink.getAttribute('href') === (location.hash || organizationRoute(library.id))) {
      query = '';
      render();
      document.querySelector('#contenido').focus({ preventScroll: true });
    }
    return;
  }
  const { action: operation, id } = target.dataset;
  const inside = menu.contains(target);
  const context = inside ? menu.dataset.collection : target.dataset.collection;
  const trigger = inside ? menuTrigger : target;
  if (inside && operation === 'link-color') return chooseBackground(id, context);
  if (inside && operation === 'color-back') {
    menuTrigger = null;
    showMenu(trigger, 'link');
    menu.querySelector('[data-action="link-color"]').focus();
    return;
  }
  if (inside && operation === 'apply-background') {
    if (committing) return;
    const color = target.dataset.color;
    const item = getLink(library, id, context);
    if (!item) return closeActionMenu();
    if ((item.link.backgroundColor || 'neutral') !== color) {
      let change;
      try {
        await commit(current => { change = setLinkBackground(current, id, color); });
      } catch {
        const error = menu.querySelector('[role=alert]');
        if (error) { error.hidden = false; error.textContent = tr("No se pudo guardar el fondo. Vuelve a intentarlo."); }
        return;
      }
      if (change) notify(tr("Fondo actualizado · {0}", colors[color]), {kind:'collection-command', change});
    }
    closeActionMenu();
    const restored = [...app.querySelectorAll('[data-action="link-menu"]')].find(b => b.dataset.id === id && b.dataset.collection === context);
    (trigger.isConnected ? trigger : restored)?.focus({preventScroll:true});
    return;
  }
  if (inside) menu.hidePopover();
  try {
    switch (operation) {
      case 'close-dialog': if (!committing) dialog.close(); break;
      case 'view-saved-collection': go('collection',id); break;
      case 'dismiss-toast':
        clearTimeout(toastTimer);
        hideToast(toast);
        document.querySelector('#contenido')?.focus({ preventScroll: true });
        break;
      case 'choose-org': chooseOrganization(target); break;
      case 'open-search': commandSearch.open(target); break;
      case 'set-collection-view':
        if (!['cards', 'list'].includes(id)) break;
        preference('collection-view', id);
        renderContent();
        document.querySelector(`[data-action="set-collection-view"][data-id="${id}"]`)?.focus({ preventScroll: true });
        break;
      case 'activate-org': activateOrganization(id); break;
      case 'tag-order':
        tagState.alpha=!tagState.alpha;renderContent();restoreControl('tag-order');break;
      case 'remove-filter':
        tagState.ids=tagState.ids.filter(value=>value!==id);
        renderContent();
        (app.querySelector('[data-action="remove-filter"]') ?? app.querySelector('#library-filter'))?.focus();
        break;
      case 'tag-reset':
        tagState.ids=[];query='';limit=60;renderContent();app.querySelector('#library-filter')?.focus();break;
      case 'clear-collection-filters':
        collectionTagFilter = ''; query = ''; limit = 60;
        document.querySelector('#search').value = '';
        renderContent();
        document.querySelector('#collection-tag-filter')?.focus({ preventScroll: true });
        break;
      case 'more-card-links': collectionScroll.load(target); break;
      case 'clear-search':
        query = '';
        document.querySelector('#search').value = '';
        renderContent();
        document.querySelector('#search').focus();
        break;
      case 'more-collections':
      case 'more-links':
        limit += 60;
        renderContent();
        restoreControl(operation);
        break;
      case 'open-collection-links': await openLinks(id, trigger); break;
      case 'space-view':
        preference(viewKey(),spaceViews[Number(id)]?.key ?? 'cards');
        renderContent();restoreControl('space-view',id);break;
      case 'row-page':
        rowPages.set(viewKey(),Number(id));renderContent();
        app.querySelector('.space-toolbar h2')?.focus();break;
      case 'toggle-collection':
      case 'toggle-all': toggleCollections(target); break;
      case 'link-menu': showMenu(target, 'link'); break;
      case 'move-pending': organizer.openMove([id],trigger); break;
      case 'toggle-folder': {
        const pins=pinnedEntries(library), exists=pins.some(p=>p.type==='collection'&&p.id===id);
        if(!exists&&pins.length>=9){sidebarActions.open('pin-manage',trigger);notify(tr("Desancla un acceso para añadir otro."));break;}
        await changePin(exists?'remove-folder':'add-folder',id);break;
      }
      case 'toggle-pin': {
        const pins=pinnedEntries(library),exists=pins.some(({link})=>link?.id===id);
        if(!exists&&pins.length>=9){sidebarActions.open('pin-manage',trigger);notify(tr("Tus nueve accesos están ocupados. Quita uno para anclar otro."));break;}
        await changePin(exists?'remove':'add',id);break;
      }
      case 'collection-menu': showMenu(target, 'collection'); break;
      case 'space-menu': showMenu(target, 'space'); break;
      case 'archive-link':
      case 'archive-collection': {
        const type=operation==='archive-link'?'link':'collection';
        let change;
        if(await commit(org=>{change=archiveItem(org,type,id)})){
          notify(type==='link'?tr('Enlace archivado.'):tr('Colección archivada.'),change);
        }
        break;
      }
      case 'archive-tab': archiveState.type=id;archiveState.restore=null;limit=60;renderContent();break;
      case 'archive-reset': archiveState.days=archiveState.space=archiveState.search='';renderContent();break;
      case 'archive-order': archiveState.oldest=!archiveState.oldest;renderContent();break;
      case 'restore-cancel':archiveState.restore=null;renderContent();break;
      case 'restore-selected':
      case 'restore-confirm':
      case 'restore-item': {
        const keys=id?[id]:[...app.querySelectorAll('[data-archived]:checked')].map(n=>n.dataset.archived);
        if(!keys.length){notify(tr('Selecciona al menos un elemento.'));break}
        const dest=operation==='restore-confirm'?document.querySelector('#restore-target')?.value:null;
        const missing=library.archive.find(e=>keys.includes(e.key)&&(e.type==='link'?
          !findCollection(library,e.collectionId)||findCollection(library,e.collectionId).collection.links.some(l=>l.url===e.item.url):!findSpace(library,e.spaceId)));
        if(missing&&!dest){
          archiveState.restore=missing.key;renderContent();document.querySelector('#restore-target')?.focus();break;
        }
        archiveState.restore=null;
        if(await commit(org=>{for(const key of keys)restoreItem(org,key,dest)}))notify(tr('Restauración completada.'));
        break;
      }
      case 'delete-link': await deleteLink(id, context); break;
      case 'update-preview': {
        const item = getLink(library, id, context);
        if (item) previewSelection([item.link],trigger);
        break;
      }
      case 'copy-link': {
        const item = getLink(library, id, context);
        if (!item) throw domainError(tr("El enlace ya no está disponible."));
        try { await navigator.clipboard.writeText(item.link.url); notify(tr("URL copiada.")); }
        catch { notify(tr("No se pudo copiar. Puedes abrir Editar enlace y copiar la URL.")); }
        break;
      }
      case 'raise-link':
      case 'lower-link': {
        const found = findLink(library, id);
        if (!found) throw domainError(tr("El enlace ya no está disponible."));
        const displayed = orderedLinks(found.collection);
        const position = displayed.indexOf(found.link) + (operation === 'raise-link' ? 0 : 2);
        if (position < 1 || position > found.collection.links.length) { notify(tr("El enlace ya está en ese extremo de la colección.")); break; }
        if (found.collection.sortMode && found.collection.sortMode !== 'manual') {
          openForm('drop-link', id, context, trigger);
          const beforeId = operation === 'raise-link' ? displayed[position - 1].id : displayed[position]?.id || '';
          pendingDrop = { orgId: library.id, collectionId: found.collection.id, beforeId };
        } else {
          let change;
          await commit((current) => { change = transferLink(current, id, found.collection.id, { position, manual: true }); },{contentOnly:true});
          notify(tr("Posición guardada."), { kind: 'collection-command', change });
        }
        break;
      }
      case 'undo': await undoChange(); break;
      case 'export': downloadBackup(id); break;
      default: openForm(operation, id, context, trigger);
    }
  } catch (error) {
    notify(error.display ? error.message : tr("No se completó el cambio. Vuelve a intentarlo."));
  }
});

document.addEventListener('input', (event) => {
  if (form?.kind === 'position-collection' && event.target.name === 'position') {
    const found=findCollection(library,form.id),position=Number(event.target.value);
    const remaining=found&&sortableCollections(found.space).filter(c=>c.id!==found.collection.id);
    const preview=dialog.querySelector('.collection-position-preview');
    if(preview)preview.textContent=remaining&&Number.isInteger(position)&&position>=1&&position<=remaining.length+1
      ? position<=remaining.length ? tr("Quedará antes de {0}.", remaining[position-1].name) : tr("Quedará al final del espacio.") : tr("Elige una posición dentro del rango indicado.");
    return;
  }
  if (event.target.id === 'organization-filter') {
    const needle = event.target.value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
    let found = 0;
    dialog.querySelectorAll('.organization-options li').forEach((row) => {
      row.hidden = !row.querySelector('strong').textContent.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').includes(needle);
      if (!row.hidden) found++;
    });
    dialog.querySelector('.organization-no-results').hidden = found > 0;
    return;
  }
  if (event.target.matches('[data-destination-search]')) {
    const kind = event.target.dataset.destinationSearch;
    const select = dialog.querySelector(`[name="${kind}"]`);
    const source = kind === 'space' ? library.spaces : findSpace(library, dialog.querySelector('[name=space]').value)?.collections || [];
    const selected = select.value;
    const needle = event.target.value.toLocaleLowerCase('es');
    select.replaceChildren(uiFragment(source.filter((entry) => entry.id === selected || entry.name.toLocaleLowerCase('es').includes(needle)).map((entry) => `<option value="${html(entry.id)}"${entry.id === selected ? ' selected' : ''}>${html(entry.name)}</option>`).join('')));
    return;
  }
  if(event.target.id==='archive-search'){
    const cursor=event.target.selectionStart;
    archiveState.search=event.target.value;renderContent();
    const input=document.querySelector('#archive-search');input?.focus();input?.setSelectionRange(cursor,cursor);return;
  }
  if (event.target.id !== 'library-filter' || !ready) return;
  const cursor = event.target.selectionStart;
  query = event.target.value;
  limit = 60;
  renderContent();
  const filter = document.querySelector('#library-filter');
  filter?.focus({ preventScroll: true });
  if (cursor !== null) filter?.setSelectionRange(cursor, cursor);
});

document.addEventListener('change', (event) => {
  if(event.target.id==='archive-days'){archiveState.days=event.target.value;renderContent();return}
  if(event.target.id==='archive-space'){archiveState.space=event.target.value;renderContent();return}
  if(event.target.matches('[data-archived]')){
    const boxes=app.querySelectorAll('[data-archived]');
    const count=app.querySelectorAll('[data-archived]:checked').length;
    const master=app.querySelector('#archive-all');master.checked=count===boxes.length;master.indeterminate=count>0&&count<boxes.length;
  }
  if(event.target.id==='archive-all')for(const node of app.querySelectorAll('[data-archived]'))node.checked=event.target.checked;
  if(event.target.matches('[data-combine]')){
    const id=event.target.dataset.combine;
    const ids=new Set(tagState.ids);
    if(event.target.checked)ids.add(id);else ids.delete(id);
    tagState.ids=[...ids];
    const top=event.target.closest('.tag-directory').scrollTop;
    renderContent();
    const directory=app.querySelector('.tag-directory');
    directory.scrollTop=top;
    directory.querySelector('[data-combine="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});
    return;
  }
  if (event.target.id === 'collection-tag-filter') {
    collectionTagFilter = event.target.value;
    limit = 60;
    renderContent();
    document.querySelector('#collection-tag-filter')?.focus({ preventScroll: true });
    return;
  }
  if (event.target.name === 'color' && dialog.contains(event.target)) dialog.querySelector('.color-preview').dataset.color = event.target.value;
  if (event.target.id === 'import-file' && event.target.files[0]) {
    openTransfer(event.target.files[0]);
    event.target.value='';
  }
  if (event.target.name !== 'space' || !dialog.contains(event.target)) return;
  const collection = dialog.querySelector('[name=collection]');
  const space = findSpace(library, event.target.value);
  const destinationSearch = dialog.querySelector('[data-destination-search=collection]');
  if (destinationSearch) destinationSearch.value = '';
  if (collection && space) collection.replaceChildren(uiFragment(collectionOptions(space, inboxId(space.id))));
});

document.addEventListener('keydown', (event) => {
  if (dialog.open || !ready) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    commandSearch.open(document.activeElement);
  }
});

dialog.addEventListener('submit', (event) => void submitForm(event));
dialog.addEventListener('cancel', (event) => { if (committing) event.preventDefault(); });
dialog.addEventListener('close', () => {
  form = null;
  tagEditor = null;
  if (formTrigger?.isConnected && formTrigger.getClientRects().length) formTrigger.focus();
  else document.querySelector('#contenido')?.focus({ preventScroll: true });
});

window.addEventListener('hashchange', () => {
  if (!ready) return;
  query = '';
  tagState={};archiveState=archiveDefault();
  collectionTagFilter = '';
  limit = 60;
  if (dialog.open) dialog.close();
  const changed = render();
  if (changed) announcer.textContent = tr("Organización activa: {0}.", library.name);
  window.scrollTo(0, 0);
  document.querySelector('#contenido h1').focus({ preventScroll: true });
});

channel?.addEventListener('message', async () => {
  if (!ready) return;
  try {
    const updated = await readLibrary();
    if (updated.revision <= workspace.revision) return;
    workspace = updated;
    render();
  } catch {
    notify(tr("No se pudo actualizar la biblioteca. Recarga la página para volver a intentarlo."));
  }
});

app.replaceChildren(uiFragment(`<main id="contenido"><p class="loading">${tr("Abriendo la biblioteca…")}</p></main>`));
try {
  workspace = await readLibrary();
  await refreshPreviewCatalog();
  ready = true;
  render();
  if (extension?.runtime?.id && route.kind !== 'import' && !preference('profile-intro') && workspace.organizations.every(org => !allLinks(org).length)) {
    showWelcome(choice => {
      preference('profile-intro','1');
      if (choice === 'import') navigate(organizationRoute(library.id,'import'));
      else if (choice === 'add') openForm('add-link', inboxId(PERSONAL));
      else document.querySelector('#contenido')?.focus({ preventScroll:true });
    });
  }
} catch {
  app.replaceChildren(uiFragment(`<main id="contenido">${empty(tr("No se pudo abrir la biblioteca"),
    tr("Abre la app en un navegador que permita el almacenamiento local y vuelve a cargar la página."),
    `<a class="button primary" href="/">${tr("Volver a cargar")}</a>`)}</main>`));
}

let dashboardDay = new Date().toDateString();
setInterval(() => { const day=new Date().toDateString(); if(day!==dashboardDay && ready && !document.hidden && route?.kind === 'dashboard' && !dialog.open && !menu.matches(':popover-open')) { dashboardDay=day; renderContent(); } }, 60000);
