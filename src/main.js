import './style.css';
import './collection-features.css';
import './collection-detail.css';
import './collection-colors.css';
import './motion.css';
import { setupMotion, showToast, hideToast } from './motion.js';
import { setupPwa } from './pwa.js';
import { setupFavicons } from './favicons.js';
import { setupSidebar } from './sidebar.js';
import { setupCollectionScroll } from './collection-scroll.js';
import { setupTheme } from './theme.js';
import { measurePhase } from './diagnostics.js';
import { icon } from './icons.js';
import { warmSearch } from './search-index.js';
import { setupQuickCapture } from './quick-capture.js';
import { setupCollectionDrag } from './collection-drag.js';
import { renderCollectionDetail } from './collection-detail.js';
import { hydratePreviews, previewAvailable, refreshPreviewCatalog, requestPreview, watchPreviews } from './preview-client.js';
import { colors, sortModes, checkedName, convertCollection, findLink, moveCollection, orderedLinks, quickLink, transferLink, undoCollectionChange } from './collection-actions.js';
import { mountTagEditor } from './tag-editor.js';
import { assignTagNames, createTag, findTag, invalidateTags, removeTag, renameTag, restoreTag, tagIndex } from './tags.js';
import {
  allLinks, domain, findCollection, findSpace, inboxId,
  makeSpace, nameKey, newId, PERSONAL, text, webUrl,
} from './library.js';
import { maxImportBytes, parseImport, planWorkspaceImport } from './imports.js';
import {
  emptyWorkspace, exportWorkspace, findOrganization, firstOrganizationRoute,
  makeOrganization, organizationRoute, readOrganizationRoute,
} from './organizations.js';
import { readLibrary, writeLibrary } from './storage.js';
import {
  action, collectionCardBody, collectionOptions, destinationFields, dialogFrame, empty, html, importPage,
  listPage, organizationSwitcher, quantity, shell, spacePage, tagsPage, textField,
} from './views.js';

const app = document.querySelector('#app');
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
let selectedImport;
let importError = '';
let reading = false;
let fileRequest = 0;
let form;
let formTrigger;
let undo;
let committing = false;
let toastTimer;
let toastDuration = 4500;
let ready = false;
watchPreviews(() => { if (ready) renderContent(); });
let menuTrigger;
let pointerMenuToggle;
let tagEditor;
let tagFilter = 'all';
let collectionTagFilter = '';
const collapsed = new Set();
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('enlaces-library') : null;
const previewPageSize = 80;
const sidebar = setupSidebar(app, preference);
const theme = setupTheme(app, preference);
const collectionScroll = setupCollectionScroll(app, () => library);
const quickCapture = setupQuickCapture(app, {
  getLibrary: () => library, render: renderContent,
  save: async (id, fields) => {
    let reverse;
    const saved = await commit((current) => { reverse = quickLink(current, id, fields); });
    if (saved) notify('Enlace guardado en esta colección.', { kind: 'collection-command', change: reverse });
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
    const saved = await commit((current) => { change = payload.kind === 'collection' ? moveCollection(current, payload.id, target.spaceId) : transferLink(current, payload.id, target.collectionId, { beforeId: target.beforeId, manual: true }); });
    if (change) notify(payload.kind === 'collection' ? 'Colección movida.' : 'Enlace movido.', { kind: 'collection-command', change });
    return Boolean(saved && change);
  },
  notify,
});
let pendingDrop;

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
    resetImport();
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
  quickCapture.capture();
  collectionScroll.capture();
  const previousMain = app.querySelector('#contenido');
  const previousScope = previousMain?.querySelector('.collection-detail')?.dataset.scope;
  const changed = updateScope();
  app.innerHTML = shell(library, route, query, workspace.organizations);
  if (route.kind === 'collection' && previousScope === `${library.id}/${route.id}`) {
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
  if (route.kind === 'tags') main.innerHTML = tagsPage(library, query, tagFilter, limit);
  else if (route.kind === 'collection' && findCollection(library, route.id)) renderCollectionDetail(main, library, findCollection(library, route.id), { limit, query, tagId: collectionTagFilter, view: preference('collection-view') });
  else if (query.trim()) main.innerHTML = listPage(library, route, query, limit);
  else if (route.kind === 'import') main.innerHTML = importPage(selectedImport, importError, reading, workspace.organizations);
  else if (route.kind === 'space') main.innerHTML = spacePage(findSpace(library, route.id), collapsed, library.id, limit, library);
  else main.innerHTML = listPage(library, route, '', limit);
  document.title = `${main.querySelector('h1').textContent} · ${library.name} · Enlaces`;
  collectionScroll.restore();
  quickCapture.restore();
  void hydratePreviews(main);
  const search = document.querySelector('#search');
  search.placeholder = route.kind === 'tags' ? 'Buscar etiquetas' : route.kind === 'collection' ? 'Buscar en esta colección' : route.kind === 'tag' ? 'Buscar en esta etiqueta' : `Buscar en ${library.name}`;
  search.setAttribute('aria-label', search.placeholder);
  warmSearch(library);
}

function notify(message, reverse = null) {
  clearTimeout(toastTimer);
  undo = reverse;
  announcer.textContent = message;
  toast.innerHTML = `<span>${html(message)}</span>${reverse ? action('Deshacer', 'undo', { style: 'quiet', small: true }) : ''}<button type="button" class="icon-button" data-action="dismiss-toast" aria-label="Cerrar aviso">${icon('close')}</button>`;
  showToast(toast);
  toastDuration = reverse ? 8000 : 4500;
  scheduleToastDismissal();
}

function scheduleToastDismissal() {
  clearTimeout(toastTimer);
  if (toast.hidden || toast.matches(':hover, :focus-within')) return;
  toastTimer = setTimeout(() => hideToast(toast), toastDuration);
}
toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
toast.addEventListener('pointerleave', scheduleToastDismissal);
toast.addEventListener('focusin', () => clearTimeout(toastTimer));
toast.addEventListener('focusout', () => queueMicrotask(scheduleToastDismissal));

function domainError(message) {
  return Object.assign(new Error(message), { display: true });
}

function refreshImport() {
  if (selectedImport) selectedImport.plan = planWorkspaceImport(workspace, selectedImport.contents, selectedImport.targetId);
}

async function commitWorkspace(change) {
  if (committing) return false;
  committing = true;
  try {
    workspace = await writeLibrary(change);
    refreshImport();
    channel?.postMessage('updated');
    render();
    return true;
  } finally {
    committing = false;
  }
}

function commit(change) {
  const organizationId = library.id;
  return commitWorkspace((current) => {
    const organization = findOrganization(current, organizationId);
    if (!organization) throw domainError('La organización ya no está disponible. Cambia a otra organización.');
    change(organization);
    invalidateTags(organization);
  });
}

function chooseOrganization(trigger) {
  if (committing || dialog.open) return;
  closeActionMenu();
  form = null;
  formTrigger = trigger;
  dialog.className = 'organization-dialog t-modal';
  dialog.innerHTML = organizationSwitcher(workspace.organizations, library.id);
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
      ['Editar enlace', 'edit-link', 'pencil'], ['Mover enlace', 'move-link', 'move'],
      ['Etiquetas…', 'edit-tags', 'tags'],
      ['Mover a posición…', 'position-link', 'sort'],
      ['Subir enlace', 'raise-link', 'up'], ['Bajar enlace', 'lower-link', 'down'],
      ['Copiar URL', 'copy-link', 'copy'],
      ...(previewAvailable() ? [['Actualizar vista previa', 'update-preview', 'image']] : []),
      ['Eliminar enlace', 'delete-link', 'trash'],
    ],
    collection: [
      ['Renombrar colección', 'rename-collection', 'pencil'], ['Mover colección', 'move-collection', 'move'],
      ['Convertir en espacio…', 'convert-collection', 'folderPlus'], ['Ordenar enlaces…', 'sort-collection', 'sort'], ['Color de tarjeta…', 'color-collection', 'palette'],
      ['Eliminar colección', 'delete-collection', 'trash'],
    ],
    space: [['Renombrar espacio', 'rename-space', 'pencil'], ['Eliminar espacio', 'delete-space', 'trash']],
  };
  menuTrigger = button;
  menu.dataset.collection = collection || '';
  menu.innerHTML = entries[kind].map(([label, operation, image]) => action(label, operation, {
    id, image, style: image === 'trash' ? 'quiet destructive' : 'quiet',
  })).join('');
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', menu.id);
  menu.showPopover({ source: button });
  const rect = button.getBoundingClientRect();
  const left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, rect.right - menu.offsetWidth));
  const top = rect.bottom + menu.offsetHeight + 12 <= innerHeight
    ? rect.bottom + 5 : Math.max(8, rect.top - menu.offsetHeight - 5);
  menu.style.inset = `${top}px auto auto ${left}px`;
  menu.dataset.origin = top >= rect.bottom ? 'top-right' : 'bottom-right';
  menu.style.transformOrigin = `${Math.max(0, Math.min(menu.offsetWidth, rect.left + rect.width / 2 - left))}px ${top >= rect.bottom ? 0 : menu.offsetHeight}px`;
  menu.querySelector('button').focus();
}

function closeActionMenu() {
  if (menu.matches(':popover-open')) menu.hidePopover();
}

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

function getLink(source, id, collectionId) {
  let current = findCollection(source, collectionId);
  const link = current?.collection.links.find((item) => item.id === id);
  if (link) return { ...current, link };
  return allLinks(source).find((item) => item.link.id === id);
}

function requiredName(value, siblings, activeId) {
  const name = text(value);
  if (!name) throw domainError('Escribe un nombre.');
  if (siblings.some((item) => item.id !== activeId && nameKey(item.name) === nameKey(name))) {
    throw domainError('Ya existe un elemento con ese nombre. Escribe otro nombre.');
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
    (['rename-collection', 'delete-collection', 'move-collection', 'convert-collection', 'sort-collection', 'color-collection'].includes(kind) && !collection)) return;

  const commonDestination = (searchable = false) => destinationFields(library, space, collection, { searchable });
  const linkFields = () => textField('URL', 'url', {
    value: link?.url, placeholder: 'https://ejemplo.com/articulo', type: 'url', autofocus: true,
  }) + textField('Título (opcional)', 'title', { value: link?.title, hint: 'Si lo dejas vacío, se mostrará el dominio.' }) +
    '<div id="tag-editor" class="tag-editor"></div><hr>' + commonDestination();
  const nameField = (value, placeholder) => textField('Nombre', 'name', { value, placeholder, autofocus: true });
  let contents;
  switch (kind) {
    case 'create-tag':
      contents = dialogFrame('Crear etiqueta', 'La etiqueta estará disponible en todos los espacios de esta organización.', nameField('', 'Diseño'), 'Crear etiqueta');
      break;
    case 'rename-tag':
      if (!findTag(library, id)) return;
      contents = dialogFrame('Renombrar etiqueta', 'El nuevo nombre aparecerá en todos sus enlaces.', nameField(findTag(library, id).name), 'Guardar nombre');
      break;
    case 'delete-tag':
      if (!findTag(library, id)) return;
      contents = dialogFrame(`¿Eliminar «${findTag(library, id).name}»?`, `Se quitará de ${quantity(tagIndex(library).tags.get(id).links.length, 'enlace')}. Los enlaces y sus colecciones se conservarán.`, '', 'Eliminar etiqueta', { danger: true });
      break;
    case 'create-org':
      contents = dialogFrame('Crear organización', 'Empieza con un espacio Personal. Puedes añadir más espacios después.',
        textField('Nombre de la organización', 'name', { placeholder: 'Proyectos', autofocus: true }), 'Crear organización');
      break;
    case 'add-link':
      contents = dialogFrame('Añadir enlace', 'Guarda una dirección web en tu biblioteca.', linkFields(), 'Guardar enlace', { side: true });
      break;
    case 'edit-link':
      contents = dialogFrame('Editar enlace', 'Actualiza la dirección, el título o la ubicación.', linkFields(), 'Guardar cambios', { side: true });
      break;
    case 'move-link':
      contents = dialogFrame('Mover enlace', 'Elige el espacio y la colección de destino.',
        `<div class="form-context"><strong>${html(link.title)}</strong><small>Ahora en ${html(space.name)} / ${html(collection.name)}</small></div>` +
        commonDestination(true) + '<details><summary>Crear espacio de destino</summary>' + textField('Nombre del nuevo espacio', 'newSpace') + '<small>El enlace irá a Sin clasificar del nuevo espacio.</small></details>', 'Mover enlace', { side: true });
      break;
    case 'position-link':
      contents = dialogFrame('Mover a posición', 'Elige la posición dentro de esta colección. Se activará el orden Manual.', textField('Posición', 'position', { value: collection.links.indexOf(link) + 1, type: 'number', autofocus: true, hint: `De 1 a ${collection.links.length}` }), 'Mover enlace');
      break;
    case 'drop-link':
      contents = dialogFrame('Cambiar a orden Manual', 'Para insertar el enlace en esa posición se cambiará el orden de destino a Manual.', '<p>El orden anterior no se modificará hasta confirmar. Puedes deshacer el movimiento.</p>', 'Cambiar a Manual y mover');
      break;
    case 'create-space':
      contents = dialogFrame('Crear espacio', 'Usa un espacio para agrupar colecciones.', nameField('', 'Aprender ajedrez'), 'Crear espacio');
      break;
    case 'rename-space':
      contents = dialogFrame('Renombrar espacio', 'Los enlaces y las colecciones seguirán en este espacio.', nameField(space.name), 'Guardar nombre');
      break;
    case 'create-collection':
      contents = dialogFrame('Crear colección', 'Agrupa enlaces dentro de un espacio.',
        destinationFields(library, space, null, { onlySpace: true }) + nameField('', 'Tácticas'), 'Crear colección');
      break;
    case 'rename-collection':
      contents = dialogFrame('Renombrar colección', 'Los enlaces seguirán en la misma colección.',
        nameField(collection.name), 'Guardar nombre');
      break;
    case 'move-collection':
      contents = dialogFrame('Mover colección', 'Sus enlaces se moverán con ella y conservarán su orden.',
        `<div class="form-context"><strong>${html(collection.name)}</strong><small>Ahora en ${html(space.name)}</small></div>` +
        destinationFields(library, space, null, { onlySpace: true, searchable: true }) + textField('Nombre en destino', 'name', { value: collection.name }) + '<details><summary>Crear espacio de destino</summary>' + textField('Nombre del nuevo espacio', 'newSpace') + '</details>', 'Mover colección');
      break;
    case 'convert-collection':
      contents = dialogFrame('Convertir en espacio', `Esta colección dejará de aparecer en ${space.name}. Sus ${collection.links.length} enlaces irán a Sin clasificar dentro del nuevo espacio, conservando títulos, etiquetas y orden.`, nameField(collection.name) + '<p>La conversión se puede deshacer mientras el nuevo espacio no haya cambiado.</p>', 'Convertir en espacio');
      break;
    case 'sort-collection':
      contents = dialogFrame('Ordenar enlaces', 'El orden Manual se conserva al cambiar de modo.', `<label class="field"><span>Orden</span><select name="sortMode">${Object.entries(sortModes).map(([value, label]) => `<option value="${value}"${(collection.sortMode || 'manual') === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`, 'Guardar orden');
      break;
    case 'color-collection':
      contents = dialogFrame('Color de tarjeta', 'El color se aplica al fondo, cabecera, pie, borde e icono, en claro y oscuro.', `<fieldset class="color-options"><legend>Color</legend>${Object.entries(colors).map(([value, label]) => `<label data-color="${value}"><input type="radio" name="color" value="${value}"${(collection.color || 'neutral') === value ? ' checked' : ''}><span class="color-swatch" aria-hidden="true"></span>${html(label)}</label>`).join('')}</fieldset><div class="color-preview collection-card" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}"><div class="collection-head">${html(collection.name)}</div><p>Tus enlaces y etiquetas</p><footer class="collection-foot">＋ Añadir enlace</footer></div>`, 'Guardar color');
      break;
    case 'delete-collection':
      contents = dialogFrame(`¿Eliminar «${collection.name}»?`, collection.links.length
        ? 'Los enlaces se moverán a Sin clasificar en este espacio.' : 'La colección está vacía.',
      '', 'Eliminar colección', { danger: true });
      break;
    case 'delete-space':
      contents = dialogFrame(`¿Eliminar «${space.name}»?`, 'Solo puedes eliminar un espacio sin colecciones ni enlaces pendientes.',
        '', 'Eliminar espacio', { danger: true });
      break;
    default:
      return;
  }
  form = { kind, id, context };
  if (!dialog.contains(trigger)) formTrigger = trigger;
  dialog.className = (['add-link', 'edit-link', 'move-link'].includes(kind) ? 'side ' : '') + 't-modal';
  dialog.innerHTML = contents;
  tagEditor = ['add-link', 'edit-link'].includes(kind) ? mountTagEditor(dialog.querySelector('#tag-editor'), library,
    link || (route.kind === 'tag' ? { tagIds: [route.id] } : undefined)) : null;
  if (!dialog.open) dialog.showModal();
  else dialog.querySelector('[autofocus]')?.focus();
  if (focusTags) tagEditor?.focus();
}

function destination(current, fields) {
  const result = findCollection(current, fields.collection);
  if (!result || result.space.id !== fields.space) throw domainError('Selecciona una colección del espacio elegido.');
  return result;
}

function saveLink(current, fields, kind, id, context) {
  if (kind === 'move-link') {
    if (text(fields.newSpace)) {
      const space = makeSpace(checkedName(fields.newSpace, current.spaces));
      current.spaces.push(space);
      fields.space = space.id; fields.collection = inboxId(space.id);
    }
    const to = destination(current, fields);
    const change = transferLink(current, id, to.collection.id);
    return { message: `Enlace movido a ${to.collection.name}.`, route: ['collection', to.collection.id], reverse: change && { kind: 'collection-command', change } };
  }
  const to = destination(current, fields);
  const from = kind === 'add-link' ? null : getLink(current, id, context);
  if (kind !== 'add-link' && !from) throw domainError('El enlace ya no está en la biblioteca.');
  if (kind === 'move-link' && to.collection.id === from.collection.id) throw domainError('Elige una colección distinta.');
  const url = kind === 'move-link' ? from.link.url : webUrl(fields.url);
  if (!url) throw domainError('Introduce una URL completa que empiece por https:// o http://.');
  const title = kind === 'move-link' ? from.link.title : text(fields.title) || domain(url);
  const duplicate = to.collection.links.some((link) =>
    link.id !== id && new URL(link.url).href === new URL(url).href);
  if (duplicate && (to.collection.id !== from?.collection.id || from.link.url !== url)) {
    throw domainError('Esta URL ya está en la colección. Elige otra colección o edita el enlace guardado.');
  }
  const link = { ...(from?.link || { id: newId(), createdAt: new Date().toISOString() }), url, title };
  if (kind !== 'move-link') assignTagNames(current, link, fields.tagNames || []);
  if (from) {
    const index = from.collection.links.indexOf(from.link);
    if (to.collection === from.collection) {
      to.collection.links[index] = link;
      return { message: 'Cambios guardados.' };
    }
    from.collection.links.splice(index, 1);
    to.collection.links.unshift(link);
    return {
      message: `Enlace movido a ${to.collection.name}.`,
      route: ['collection', to.collection.id],
      reverse: { id: link.id, original: from.collection.id, destination: to.collection.id, index },
    };
  }
  to.collection.links.unshift(link);
  return { message: `Enlace guardado en ${to.collection.name}.`, showCollection: to.collection.id };
}

function saveFolder(current, fields, kind, id) {
  const collectionRef = findCollection(current, id);
  const collection = collectionRef?.collection;
  const space = collectionRef?.space || findSpace(current, id);
  const selected = findSpace(current, fields.space);
  if (kind === 'create-space') {
    const added = makeSpace(requiredName(fields.name, current.spaces));
    current.spaces.push(added);
    return { route: ['space', added.id], message: 'Espacio creado.' };
  }
  if (kind === 'create-collection') {
    if (!selected) throw domainError('Selecciona un espacio.');
    const added = { id: newId(), name: requiredName(fields.name, selected.collections), links: [] };
    selected.collections.push(added);
    return { route: ['space', selected.id], message: 'Colección creada.' };
  }
  if (!space) throw domainError('El espacio ya no está disponible.');
  if (kind === 'rename-space' && space.id !== PERSONAL) {
    space.name = requiredName(fields.name, current.spaces, space.id);
    return { message: 'Nombre guardado.' };
  }
  if (kind === 'delete-space' && space.id !== PERSONAL) {
    if (space.collections.some((item) => item.id !== inboxId(space.id) || item.links.length)) {
      throw domainError('Mueve primero las colecciones y los enlaces de Sin clasificar.');
    }
    current.spaces = current.spaces.filter((item) => item.id !== space.id);
    return { route: ['all'], message: 'Espacio eliminado.' };
  }
  if (!collection || collection.id === inboxId(space.id)) throw domainError('La colección no se puede cambiar.');
  if (kind === 'rename-collection') {
    collection.name = requiredName(fields.name, space.collections, collection.id);
    return { message: 'Nombre guardado.' };
  }
  if (kind === 'move-collection') {
    let destinationSpace = selected;
    if (text(fields.newSpace)) { destinationSpace = makeSpace(checkedName(fields.newSpace, current.spaces)); current.spaces.push(destinationSpace); }
    const change = moveCollection(current, id, destinationSpace?.id, fields.name);
    return { route: ['space', destinationSpace.id], message: `Colección movida a ${destinationSpace.name}.`, reverse: { kind: 'collection-command', change } };
  } else {
    findCollection(current, inboxId(space.id)).collection.links.push(...collection.links);
  }
  space.collections = space.collections.filter((item) => item !== collection);
  return kind === 'move-collection'
    ? { route: ['space', selected.id], message: `Colección movida a ${selected.name}.` }
    : { route: ['space', space.id], message: 'Colección eliminada.' };
}

async function submitForm(event) {
  event.preventDefault();
  if (!form || committing) return;
  const { kind, id, context } = form;
  const fields = Object.fromEntries(new FormData(event.target));
  const submit = dialog.querySelector('[type=submit]');
  const error = dialog.querySelector('#form-error');
  const nameInput = kind === 'create-org' ? event.target.elements.name : null;
  nameInput?.removeAttribute('aria-invalid');
  nameInput?.removeAttribute('aria-describedby');
  error.hidden = true;
  submit.disabled = true;
  try {
    if (tagEditor) fields.tagNames = tagEditor.names();
    if (kind === 'create-org') {
      let added;
      await commitWorkspace((current) => {
        const name = text(fields.name);
        if (!name) throw domainError('Escribe un nombre para la organización.');
        if (name.length > 80) throw domainError('Usa un nombre de hasta 80 caracteres.');
        if (current.organizations.some((item) => nameKey(item.name) === nameKey(name))) {
          throw domainError('Ya existe una organización con ese nombre. Escribe otro.');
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
        const tag = createTag(current, fields.name);
        result = { route: ['tag', tag.id], message: 'Etiqueta creada.' };
      } else if (kind === 'rename-tag') {
        renameTag(current, id, fields.name);
        result = { message: 'Etiqueta renombrada.' };
      } else if (kind === 'delete-tag') {
        const change = removeTag(current, id);
        result = { route: ['tags'], message: 'Etiqueta eliminada.', reverse: { kind: 'tag', change } };
      } else if (kind === 'convert-collection') {
        const change = convertCollection(current, id, fields.name);
        result = { route: ['space', change.addedId], message: 'Espacio creado. Enlaces trasladados a Sin clasificar.', reverse: { kind: 'collection-command', change } };
      } else if (kind === 'sort-collection' || kind === 'color-collection') {
        const collection = findCollection(current, id)?.collection;
        if (!collection) throw domainError('La colección ya no existe.');
        if (kind === 'sort-collection') {
          if (!Object.hasOwn(sortModes, fields.sortMode)) throw domainError('Elige un orden válido.');
          collection.sortMode = fields.sortMode;
        } else {
          if (!Object.hasOwn(colors, fields.color)) throw domainError('Elige un color válido.');
          collection.color = fields.color;
        }
        result = { message: kind === 'sort-collection' ? 'Orden guardado.' : 'Color de tarjeta guardado.' };
      } else if (kind === 'position-link' || kind === 'drop-link') {
        const target = kind === 'drop-link' ? pendingDrop : { collectionId: getLink(current, id, context)?.collection.id, position: Number(fields.position) };
        if (!target || (target.orgId && target.orgId !== current.id)) throw domainError('El destino ya no está disponible.');
        const change = transferLink(current, id, target.collectionId, { ...target, manual: true });
        result = { message: 'Posición guardada.', reverse: change && { kind: 'collection-command', change } };
      } else result = ['add-link', 'edit-link', 'move-link'].includes(kind)
        ? saveLink(current, fields, kind, id, context) : saveFolder(current, fields, kind, id);
    });
    dialog.close();
    if (library.id !== originId) return;
    if (result.route) go(...result.route);
    if (result.showCollection) {
      collapsed.delete(result.showCollection);
      renderContent();
    }
    notify(result.message, result.reverse);
  } catch (errorThrown) {
    error.textContent = errorThrown.display ? errorThrown.message : 'No se guardaron los cambios. Vuelve a intentarlo.';
    error.hidden = false;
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
    if (!found) throw domainError('El enlace ya no está en la biblioteca.');
    const index = found.collection.links.indexOf(found.link);
    reverse = { original: found.collection.id, index, removed: found.link };
    found.collection.links.splice(index, 1);
  })) notify('Enlace eliminado.', reverse);
}

async function undoChange() {
  const change = undo;
  if (!change) return;
  if (change.kind === 'collection-command') {
    if (await commit((current) => undoCollectionChange(current, change.change))) {
      if (['conversion', 'collection-move'].includes(change.change.kind)) go('space', change.change.original);
      else if (change.change.kind === 'sequence' && route.kind === 'collection') go('collection', change.change.before[0].id);
      notify('Cambio deshecho.');
    }
    return;
  }
  if (change.kind === 'tag') {
    if (await commit((current) => restoreTag(current, change.change))) {
      go('tag', change.change.tag.id);
      notify('Etiqueta restaurada.');
    }
    return;
  }
  const { original, index, removed, id, destination: currentId } = change;
  if (await commit((current) => {
    const target = findCollection(current, original);
    if (!target) throw domainError('La colección original ya no existe.');
    if (removed) {
      target.collection.links.splice(index, 0, removed);
      return;
    }
    const moved = getLink(current, id, currentId);
    if (!moved || moved.collection.id !== currentId) throw domainError('El enlace ya cambió de ubicación.');
    moved.collection.links.splice(moved.collection.links.indexOf(moved.link), 1);
    target.collection.links.splice(index, 0, moved.link);
  })) {
    go('collection', original);
    notify('Cambio deshecho.');
  }
}

function resetImport() {
  fileRequest++;
  reading = false;
  selectedImport = null;
  importError = '';
}

async function previewFile(file) {
  if (!file) return;
  const token = ++fileRequest;
  importError = '';
  reading = true;
  selectedImport = null;
  renderContent();
  try {
    if (file.size > maxImportBytes) throw new Error('El archivo supera el límite de 20 MB. Divide la exportación y vuelve a intentarlo.');
    const contents = parseImport(await file.text());
    if (token !== fileRequest) return;
    const targetId = library.id;
    selectedImport = { name: file.name, contents, targetId, plan: planWorkspaceImport(workspace, contents, targetId) };
  } catch (error) {
    if (token !== fileRequest) return;
    importError = error.message || 'No se puede leer el archivo. Selecciona otro.';
  } finally {
    if (token === fileRequest) {
      reading = false;
      renderContent();
      document.querySelector('#contenido').focus({ preventScroll: true });
    }
  }
}

async function confirmImport() {
  if (!selectedImport || reading || committing) return;
  const { plan, contents, targetId } = selectedImport;
  try {
    const saved = await commitWorkspace((current) => {
      if (current.revision !== plan.revision) {
        workspace = current;
        throw domainError('La biblioteca cambió. Revisa el resumen actualizado antes de confirmar.');
      }
      return plan.next;
    });
    if (!saved) return;
    const target = findOrganization(workspace, targetId);
    resetImport();
    go('all');
    const count = quantity(plan.total.links, 'enlace añadido', 'enlaces añadidos');
    notify(contents.organizations ? `Respaldo importado: ${count}.` : `Importación en ${target.name}: ${count}.`);
  } catch (error) {
    refreshImport();
    importError = error.display ? error.message : 'No se importaron los datos. Vuelve a intentarlo.';
    renderContent();
  }
}

function downloadBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(exportWorkspace(workspace), null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `enlaces-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('Descarga del respaldo iniciada.');
}

function showPreviewLinks(details, limit = previewPageSize) {
  const [spaceIndex, collectionIndex] = details.dataset.preview.split(':').map(Number);
  const entries = selectedImport?.plan.preview[spaceIndex]?.collections[collectionIndex]?.entries;
  const container = details.querySelector('.import-links');
  if (!entries || !container) return;
  container.dataset.limit = limit;
  const last = Math.min(limit, entries.length);
  container.innerHTML = `<ul>${entries.slice(0, last).map(({ title, url }) =>
    `<li><strong>${html(title)}</strong><span>${html(url)}</span></li>`).join('')}</ul>` +
    (last < entries.length ? action('Mostrar más enlaces de esta colección', 'more-import-links', { small: true }) : '');
}

app.addEventListener('toggle', (event) => {
  const details = event.target;
  if (details.open && details.dataset.preview && !details.querySelector('.import-links')?.dataset.limit) {
    showPreviewLinks(details);
  }
}, true);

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
    const collections = findSpace(library, id).collections.filter((item) => item.id !== inboxId(id) || item.links.length);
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
      body.innerHTML = collectionCardBody(library, current.collection);
      initialized = true;
    }
    card.classList.toggle('collapsed', closing);
    body.hidden = closing;
    const toggle = card.querySelector('[data-action="toggle-collection"]');
    const label = `${closing ? 'Expandir' : 'Contraer'} ${current.collection.name}`;
    toggle.setAttribute('aria-expanded', String(!closing));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }
  const toggleAll = app.querySelector('[data-action="toggle-all"]');
  if (toggleAll) {
    const space = findSpace(library, toggleAll.dataset.id);
    const collections = space.collections.filter(item => item.id !== inboxId(space.id) || item.links.length);
    const allCollapsed = collections.length > 0 && collections.every(item => collapsed.has(item.id));
    toggleAll.innerHTML = icon(allCollapsed ? 'expand' : 'collapse') + (allCollapsed ? 'Expandir todo' : 'Contraer todo');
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
  if (inside) menu.hidePopover();
  try {
    switch (operation) {
      case 'close-dialog': if (!committing) dialog.close(); break;
      case 'dismiss-toast':
        clearTimeout(toastTimer);
        hideToast(toast);
        document.querySelector('#contenido')?.focus({ preventScroll: true });
        break;
      case 'choose-org': chooseOrganization(target); break;
      case 'activate-org': activateOrganization(id); break;
      case 'tag-filter': tagFilter = id; limit = 60; renderContent(); restoreControl('tag-filter', id); break;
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
      case 'more-import-links': {
        const details = target.closest('details');
        showPreviewLinks(details, Number(target.parentElement.dataset.limit) + previewPageSize);
        (details.querySelector('[data-action="more-import-links"]') || details.querySelector('summary')).focus();
        break;
      }
      case 'toggle-collection':
      case 'toggle-all': toggleCollections(target); break;
      case 'link-menu': showMenu(target, 'link'); break;
      case 'collection-menu': showMenu(target, 'collection'); break;
      case 'space-menu': showMenu(target, 'space'); break;
      case 'delete-link': await deleteLink(id, context); break;
      case 'update-preview': {
        const item = getLink(library, id, context);
        if (!item) throw domainError('El enlace ya no está disponible.');
        const pending = requestPreview(item.link.url, {ask:true});
        notify('Obteniendo imagen. Puedes seguir usando tu biblioteca.');
        const result = await pending;
        notify(result.ok ? 'Vista previa guardada para usarla sin conexión.' : result.error);
        break;
      }
      case 'copy-link': {
        const item = getLink(library, id, context);
        if (!item) throw domainError('El enlace ya no está disponible.');
        try { await navigator.clipboard.writeText(item.link.url); notify('URL copiada.'); }
        catch { notify('No se pudo copiar. Puedes abrir Editar enlace y copiar la URL.'); }
        break;
      }
      case 'raise-link':
      case 'lower-link': {
        const found = findLink(library, id);
        if (!found) throw domainError('El enlace ya no está disponible.');
        const displayed = orderedLinks(found.collection);
        const position = displayed.indexOf(found.link) + (operation === 'raise-link' ? 0 : 2);
        if (position < 1 || position > found.collection.links.length) { notify('El enlace ya está en ese extremo de la colección.'); break; }
        if (found.collection.sortMode && found.collection.sortMode !== 'manual') {
          openForm('drop-link', id, context, trigger);
          const beforeId = operation === 'raise-link' ? displayed[position - 1].id : displayed[position]?.id || '';
          pendingDrop = { orgId: library.id, collectionId: found.collection.id, beforeId };
        } else {
          let change;
          await commit((current) => { change = transferLink(current, id, found.collection.id, { position, manual: true }); });
          notify('Posición guardada.', { kind: 'collection-command', change });
        }
        break;
      }
      case 'undo': await undoChange(); break;
      case 'export': downloadBackup(); break;
      case 'cancel-import':
        resetImport();
        go('all');
        break;
      case 'commit-import': await confirmImport(); break;
      default: openForm(operation, id, context, trigger);
    }
  } catch (error) {
    notify(error.display ? error.message : 'No se completó el cambio. Vuelve a intentarlo.');
  }
});

document.addEventListener('input', (event) => {
  if (event.target.matches('[data-destination-search]')) {
    const kind = event.target.dataset.destinationSearch;
    const select = dialog.querySelector(`[name="${kind}"]`);
    const source = kind === 'space' ? library.spaces : findSpace(library, dialog.querySelector('[name=space]').value)?.collections || [];
    const selected = select.value;
    const needle = event.target.value.toLocaleLowerCase('es');
    select.innerHTML = source.filter((entry) => entry.id === selected || entry.name.toLocaleLowerCase('es').includes(needle)).map((entry) => `<option value="${html(entry.id)}"${entry.id === selected ? ' selected' : ''}>${html(entry.name)}</option>`).join('');
    return;
  }
  if (event.target.id !== 'search' || !ready) return;
  query = event.target.value;
  limit = 60;
  renderContent();
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'collection-view') {
    if (!['cards', 'list'].includes(event.target.value)) return;
    preference('collection-view', event.target.value);
    renderContent();
    document.querySelector('#collection-view')?.focus({ preventScroll: true });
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
  if (event.target.id === 'import-file') void previewFile(event.target.files[0]);
  if (event.target.id === 'import-organization' && selectedImport && !committing) {
    selectedImport.targetId = event.target.value;
    importError = '';
    refreshImport();
    renderContent();
    document.querySelector('#import-organization')?.focus({ preventScroll: true });
    const target = findOrganization(workspace, selectedImport.targetId);
    announcer.textContent = `Destino: ${target.name}. ${quantity(selectedImport.plan.total.links, 'enlace nuevo', 'enlaces nuevos')}.`;
  }
  if (event.target.name !== 'space' || !dialog.contains(event.target)) return;
  const collection = dialog.querySelector('[name=collection]');
  const space = findSpace(library, event.target.value);
  const destinationSearch = dialog.querySelector('[data-destination-search=collection]');
  if (destinationSearch) destinationSearch.value = '';
  if (collection && space) collection.innerHTML = collectionOptions(space, inboxId(space.id));
});

document.addEventListener('keydown', (event) => {
  if (dialog.open || !ready) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    document.querySelector('#search').focus();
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
  tagFilter = 'all';
  collectionTagFilter = '';
  limit = 60;
  if (dialog.open) dialog.close();
  const changed = render();
  if (changed) announcer.textContent = `Organización activa: ${library.name}.`;
  window.scrollTo(0, 0);
  document.querySelector('#contenido h1').focus({ preventScroll: true });
});

channel?.addEventListener('message', async () => {
  if (!ready) return;
  try {
    const updated = await readLibrary();
    if (updated.revision <= workspace.revision) return;
    workspace = updated;
    if (!selectedImport) render();
  } catch {
    notify('No se pudo actualizar la biblioteca. Recarga la página para volver a intentarlo.');
  }
});

app.innerHTML = '<main id="contenido"><p class="loading">Abriendo la biblioteca…</p></main>';
try {
  workspace = await readLibrary();
  await refreshPreviewCatalog();
  ready = true;
  render();
} catch {
  app.innerHTML = `<main id="contenido">${empty('No se pudo abrir la biblioteca',
    'Abre la app en un navegador que permita el almacenamiento local y vuelve a cargar la página.',
    '<a class="button primary" href="/">Volver a cargar</a>')}</main>`;
}
