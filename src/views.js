import { allLinks, domain, findCollection, findSpace, inboxId, matches, PERSONAL } from './library.js';
import { icon } from './icons.js';
import { faviconSource } from './favicons.js';
import { organizationRoute } from './organizations.js';
import { findTag, linkTags, tagIndex } from './tags.js';
import { colors, orderedLinks, sortModes } from './collection-actions.js';
import { searchLinks } from './search-index.js';

const count = new Intl.NumberFormat('es');
const plural = new Intl.PluralRules('es');
export const quantity = (value, one, many = `${one}s`) => `${count.format(value)} ${plural.select(value) === 'one' ? one : many}`;
export const html = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const data = (action, id) => `data-action="${action}"${id ? ` data-id="${html(id)}"` : ''}`;

export function action(label, actionName, { id, image, style = '', small = false } = {}) {
  return `<button type="button" class="button ${style} ${small ? 'small' : ''}" ${data(actionName, id)}>${icon(image)}${html(label)}</button>`;
}

export function iconButton(label, actionName, id, image, attrs = '') {
  return `<button type="button" class="icon-button" ${data(actionName, id)} aria-label="${html(label)}" title="${html(label)}" ${attrs}>${icon(image)}</button>`;
}

const nav = (label, href, image, active, badge) => `
  <a class="nav-link" href="${href}" aria-label="${html(label)}" title="${html(label)}"${active ? ' aria-current="page"' : ''}>
    ${icon(image)}<span class="nav-label">${html(label)}</span>${badge === undefined ? '' : `<span class="nav-count" aria-hidden="true">${count.format(badge)}</span>`}
  </a>`;

function initials(name) {
  const words = name.trim().split(/\s+/);
  const characters = words.length > 1 ? words.slice(0, 2).map((word) => Array.from(word)[0]) : Array.from(words[0]).slice(0, 2);
  return characters.join('').toLocaleUpperCase('es');
}

export function organizationSwitcher(organizations, activeId) {
  const rows = organizations.map((org) => {
    const current = org.id === activeId;
    return `<li><button type="button" class="organization-choice" ${data('activate-org', org.id)} ${current ? 'aria-current="true" autofocus' : ''}>
      <span class="organization-badge" aria-hidden="true">${html(initials(org.name))}</span>
      <span class="organization-choice-label"><strong>${html(org.name)}</strong><small>${quantity(org.spaces.length, 'espacio')}</small></span>
      ${current ? `<span class="organization-status">${icon('check')}Activa</span>` : icon('chevron')}
    </button></li>`;
  }).join('');
  return `<header class="dialog-header"><div><h2 id="dialog-title">Cambiar organización</h2>
    <p>Elige qué biblioteca quieres abrir.</p></div>${iconButton('Cerrar diálogo', 'close-dialog', null, 'close')}</header>
    <ul class="organization-options">${rows}</ul>
    <footer class="dialog-actions">${action('Crear organización', 'create-org', { image: 'plus', style: 'primary' })}</footer>`;
}

export function shell(library, route, query, organizations) {
  const activeSpace = route.kind === 'collection' ? findCollection(library, route.id)?.space.id : route.id;
  const href = (kind, id) => organizationRoute(library.id, kind, id);
  const switchLabel = `Cambiar organización: ${library.name}`;
  const totalLinks = library.spaces.reduce((sum, space) => sum + space.collections.reduce((total, collection) => total + collection.links.length, 0), 0);
  const shortcuts = organizations.map((org) => `<button class="org-shortcut" type="button" ${data('activate-org', org.id)}
    aria-label="${html(`Cambiar a ${org.name}`)}" title="${html(org.name)}"${org.id === library.id ? ' aria-current="true"' : ''}>
    <span aria-hidden="true">${html(initials(org.name))}</span></button>`).join('');
  return `<nav class="org-rail" aria-label="Organizaciones">
    ${iconButton('Mostrar organizaciones', 'choose-org', null, 'layers', 'aria-haspopup="dialog"')}
    ${iconButton('Buscar enlaces', 'focus-search', null, 'search')}
    <div class="org-shortcuts">${shortcuts}</div>
    ${iconButton('Crear organización', 'create-org', null, 'plus', 'aria-haspopup="dialog"')}
    <div class="rail-spacer"></div>
    <a class="icon-button" href="${href('all')}" aria-label="Todos los enlaces" title="Todos los enlaces">${icon('grid')}</a>
  </nav>
  <button type="button" class="nav-backdrop" data-action="toggle-nav" aria-label="Cerrar navegación" tabindex="-1"></button>
  <aside class="rail" id="navegacion" aria-label="Navegación de biblioteca">
    <header class="rail-header">
    <button type="button" class="brand" ${data('choose-org')} aria-label="${html(switchLabel)}" aria-haspopup="dialog">
      <span class="brand-mark">${icon('link')}</span>
      <span class="organization-label"><strong>${html(library.name)}</strong><small>Cambiar organización</small></span>${icon('switcher')}
    </button>
    ${iconButton('Contraer panel lateral', 'toggle-sidebar', null, 'panelClose', 'aria-controls="navegacion" aria-expanded="true"')}
    ${iconButton('Cerrar navegación', 'toggle-nav', null, 'close', 'aria-controls="navegacion"')}
    </header>
    <nav class="navigation" aria-label="${html(`Espacios de ${library.name}`)}">
      <p class="nav-section-label">Biblioteca</p>
      ${nav('Todos los enlaces', href('all'), 'grid', route.kind === 'all', totalLinks)}
      ${nav('Etiquetas', href('tags'), 'tags', ['tags', 'tag', 'untagged'].includes(route.kind), library.tags?.length || 0)}
      <div class="nav-head"><span class="nav-section-label">Espacios</span>${iconButton('Crear espacio', 'create-space', null, 'plus')}</div>
      <div class="space-links">${library.spaces.map((space) =>
        nav(space.name, href('space', space.id), space.id === activeSpace ? 'folderOpen' : 'folder', space.id === activeSpace,
          space.collections.filter((collection) => collection.id !== inboxId(space.id) || collection.links.length).length).replace('<a ', `<a data-drop-space="${html(space.id)}" `)).join('')}</div>
    </nav>
    <div class="rail-footer">
      <p class="nav-section-label">Archivo</p>
      ${nav('Importar JSON', href('import'), 'upload', route.kind === 'import')}
      <button type="button" class="nav-link" data-action="export" aria-label="Exportar JSON" title="Exportar JSON">${icon('download')}<span class="nav-label">Exportar JSON</span></button>
      <div class="local" title="Biblioteca local · En este dispositivo">${icon('disk')}<span class="local-copy"><strong>Biblioteca local</strong><small>En este dispositivo</small></span></div>
      <button type="button" class="nav-link theme-toggle" data-action="cycle-theme" aria-label="Cambiar apariencia" title="Cambiar apariencia">${icon('monitor')}<span class="nav-label">Apariencia: Automático</span></button>
    </div>
  </aside>
  <div class="workspace">
    <header class="topbar">
      ${iconButton('Mostrar navegación', 'toggle-nav', null, 'menu', 'aria-controls="navegacion" aria-expanded="false"')}
      <button class="button mobile-org" type="button" ${data('choose-org')} aria-haspopup="dialog" aria-label="${html(switchLabel)}">
        ${icon('layers')}<span>${html(library.name)}</span>${icon('switcher')}
      </button>
      <nav id="breadcrumb" class="breadcrumb" aria-label="Ruta">${breadcrumb(library, route)}</nav>
      <div class="searchbox">
        ${icon('search')}<input type="search" id="search" aria-label="${html(`Buscar en ${library.name}`)}" placeholder="${html(`Buscar en ${library.name}`)}" value="${html(query)}">
        <kbd aria-hidden="true">Ctrl + K</kbd>
      </div>
    </header>
    <main tabindex="-1" id="contenido"></main>
  </div>`;
}

function breadcrumb(library, route) {
  const current = route.kind === 'collection' ? findCollection(library, route.id) : null;
  const space = current?.space || (route.kind === 'space' ? findSpace(library, route.id) : null);
  const label = route.kind === 'import' ? 'Importar JSON' : route.kind === 'tag' ? findTag(library, route.id)?.name || 'Etiquetas' : route.kind === 'tags' ? 'Etiquetas' : route.kind === 'untagged' ? 'Sin etiqueta' : 'Todos los enlaces';
  const last = space ? `<a href="${organizationRoute(library.id, 'space', space.id)}">${html(space.name)}</a>` : html(label);
  return `<a href="${organizationRoute(library.id)}">${html(library.name)}</a>${icon('chevron')}${last}${current ? `${icon('chevron')}<span>${html(current.collection.name)}</span>` : ''}`;
}

export function heading(title, description, actions = '') {
  return `<div class="heading"><div><h1 tabindex="-1">${html(title)}</h1>${description ? `<p>${html(description)}</p>` : ''}</div>
    ${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`;
}

export function empty(title, description, actions = '', image = 'link') {
  return `<section class="empty"><span class="empty-icon">${icon(image)}</span><h2>${html(title)}</h2>
    <p>${html(description)}</p>${actions ? `<div class="heading-actions">${actions}</div>` : ''}</section>`;
}

export function outbound(link, label, style, attrs = '') {
  return `<a class="${style}" href="${html(link.url)}" target="_blank" rel="noopener noreferrer"${label ? ` aria-label="${html(label)}"` : ''}${attrs ? ` ${attrs}` : ''}>`;
}

export function tagChips(library, link, collectionId) {
  const assigned = linkTags(library, link);
  if (!assigned.length) return '';
  return `<div class="tag-chips compact-tags"><a class="tag-chip first-tag" href="${organizationRoute(library.id, 'tag', assigned[0].id)}" title="Ver enlaces con ${html(assigned[0].name)}">${html(assigned[0].name)}</a>${assigned.length > 1
    ? `<button class="tag-chip more-tags" type="button" data-action="edit-tags" data-id="${html(link.id)}" data-collection="${html(collectionId)}" aria-label="Ver las ${assigned.length} etiquetas de ${html(link.title)}">+${assigned.length - 1}</button>` : ''}<button class="tag-chip tag-count" type="button" data-action="edit-tags" data-id="${html(link.id)}" data-collection="${html(collectionId)}" aria-label="Ver las ${assigned.length} etiquetas de ${html(link.title)}">${icon('tags')}${assigned.length}</button></div>`;
}

function previewLink(library, collectionId, link) {
  return `<div class="card-link-row" data-link-id="${html(link.id)}" data-collection="${html(collectionId)}">${dragHandle('link', link.id, collectionId, `Mover ${link.title}`)}<div class="card-link-copy">${outbound(link, '', 'preview-link')}
    ${siteIcon(link)}<strong title="${html(link.title)}">${html(link.title)}</strong>
    <span class="domain">${html(domain(link.url))}</span>${icon('arrow')}</a>${tagChips(library, link, collectionId)}</div>
    ${iconButton(`Acciones de ${link.title}`, 'link-menu', link.id, 'more', `aria-haspopup="true" data-collection="${html(collectionId)}"`)}</div>`;
}

export const collectionRows = (library, collection, start = 0, end = 20) =>
  orderedLinks(collection).slice(start, end).map((link) => previewLink(library, collection.id, link)).join('');

export function dragHandle(kind, id, collectionId, label) {
  return `<button type="button" class="drag-handle" draggable="false" data-drag-kind="${kind}" data-id="${html(id)}" data-collection="${html(collectionId)}" aria-label="${html(label)}" title="Arrastrar o pulsar para mover" data-action="${kind === 'link' ? 'move-link' : 'move-collection'}">${icon('grip')}</button>`;
}

export function siteIcon(link) {
  const source = faviconSource(link.url);
  const initial = domain(link.url).charAt(0).toLocaleUpperCase('es');
  return `<span class="link-symbol" aria-hidden="true"><span class="favicon-fallback">${html(initial)}</span>${source
    ? `<img class="site-favicon" src="${html(source)}" alt="" width="16" height="16" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : ''}</span>`;
}

function card(library, space, collection, collapsed) {
  const id = escapedId(collection.id);
  const length = collection.links.length;
  const url = organizationRoute(library.id, 'collection', collection.id);
  const isInbox = collection.id === inboxId(space.id);
  return `<article class="collection-card${collapsed ? ' collapsed' : ''}" data-collection-card="${html(collection.id)}" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}">
    <header class="collection-head">
      ${!isInbox ? dragHandle('collection', collection.id, collection.id, `Mover colección ${collection.name}`) : ''}
      <span class="folder-symbol">${icon(isInbox ? 'inbox' : 'folder')}</span>
      <div class="collection-label"><a href="${url}">${html(collection.name)}</a>
        <span>${quantity(length, 'enlace')}</span></div>
      ${iconButton(`${collapsed ? 'Expandir' : 'Contraer'} ${collection.name}`, 'toggle-collection', collection.id, 'down', `data-motion-chevron aria-expanded="${!collapsed}" aria-controls="${id}"`)}
      ${iconButton(`Orden: ${sortModes[collection.sortMode] || 'Manual'}. Ordenar ${collection.name}`, 'sort-collection', collection.id, 'sort')}
      ${!isInbox ? iconButton(`Acciones de ${collection.name}`, 'collection-menu', collection.id, 'more', 'aria-haspopup="true"') : ''}
    </header>
    <div id="${id}" class="card-body" ${collapsed ? 'hidden' : ''}>
      ${collapsed ? '' : collectionCardBody(library, collection)}
    </div>
  </article>`;
}

export function collectionCardBody(library, collection) {
  const length = collection.links.length;
  const url = organizationRoute(library.id, 'collection', collection.id);
  const label = length > 2 ? `Ver los ${count.format(length)} enlaces` : 'Ver colección';
  return `<div class="card-links" data-org="${html(library.id)}" data-collection="${html(collection.id)}" data-loaded="${Math.min(20, length)}" role="region" aria-label="Enlaces de ${html(collection.name)}"${length ? ' tabindex="0"' : ''}>${length ? collectionRows(library, collection) :
    '<p class="empty-card">Todavía no hay enlaces.</p>'}${length > 20 ? action('Cargar más enlaces', 'more-card-links', { id: collection.id, style: 'card-load quiet', small: true }) : ''}</div>
    <footer class="collection-foot"><a href="${url}">${label}</a>
      ${action('Añadir enlace', 'quick-open', { image: 'plus', id: collection.id, style: 'quiet', small: true })}</footer><div data-quick-slot="${html(collection.id)}"></div>`;
}

function escapedId(id) {
  return `collection-body-${html(encodeURIComponent(id))}`;
}

export function spacePage(space, collapsed, orgId, limit = 60, library = { id: orgId, tags: [], spaces: [space] }) {
  const collections = space.collections.filter((collection) => collection.id !== inboxId(space.id) || collection.links.length);
  const linkCount = collections.reduce((total, collection) => total + collection.links.length, 0);
  const allCollapsed = collections.length > 0 && collections.every((item) => collapsed.has(item.id));
  const add = action('Añadir enlace', 'add-link', { id: inboxId(space.id), image: 'plus', style: 'primary' });
  const create = action('Crear colección', 'create-collection', { id: space.id, image: 'folderPlus', style: collections.length ? '' : 'primary' });
  return `${heading(space.name, `${quantity(collections.length, 'colección', 'colecciones')} · ${quantity(linkCount, 'enlace')}`,
    collections.length ? `${create}${add}${space.id === PERSONAL ? '' : iconButton(`Acciones de ${space.name}`, 'space-menu', space.id, 'more', 'aria-haspopup="true"')}` : '')}
    ${collections.length ? `<section aria-label="Colecciones"><div class="section-bar"><h2>Colecciones</h2>
      ${action(allCollapsed ? 'Expandir todo' : 'Contraer todo', 'toggle-all', {
        id: space.id, image: allCollapsed ? 'expand' : 'collapse', small: true,
      })}</div>
      <div class="collections">${collections.slice(0, limit).map((item) => card(library, space, item, collapsed.has(item.id))).join('')}</div>
      ${collections.length > limit ? `<footer class="collection-pagination"><p>Mostrando ${count.format(limit)} de ${quantity(collections.length, 'colección', 'colecciones')}</p>
        ${action('Mostrar más colecciones', 'more-collections')}</footer>` : ''}</section>` :
      empty('Todavía no hay colecciones', 'Crea una colección para agrupar enlaces en este espacio.', create +
        action('Añadir enlace', 'add-link', { id: inboxId(space.id), image: 'plus' }) +
        (space.id === PERSONAL ? '' : iconButton(`Acciones de ${space.name}`, 'space-menu', space.id, 'more', 'aria-haspopup="true"')), 'folder')}`;
}

export function listPage(library, route, query, limit) {
  const filter = query.trim();
  const current = route.kind === 'collection' ? findCollection(library, route.id) : null;
  const selectedTag = route.kind === 'tag' ? findTag(library, route.id) : null;
  const candidates = selectedTag ? tagIndex(library).tags.get(selectedTag.id)?.links || []
    : route.kind === 'untagged' ? tagIndex(library).untagged
      : current && !filter ? orderedLinks(current.collection).map((link) => ({ ...current, link })) : filter ? undefined : allLinks(library);
  const items = filter ? searchLinks(library, filter, candidates) : candidates;
  const add = action('Añadir enlace', 'add-link', { id: filter ? inboxId(PERSONAL) : current?.collection.id, image: 'plus', style: 'primary' });
  const manage = current && !filter ? action('Ordenar enlaces', 'sort-collection', { id: current.collection.id, image: 'sort' }) +
    (current.collection.id !== inboxId(current.space.id) ? action('Gestionar colección', 'collection-menu', { id: current.collection.id, image: 'more' }) : '') : '';
  const title = selectedTag ? selectedTag.name : route.kind === 'untagged' ? 'Sin etiqueta' : filter ? 'Resultados de búsqueda' : current?.collection.name || 'Todos los enlaces';
  const tagActions = selectedTag ? action('Renombrar etiqueta', 'rename-tag', { id: selectedTag.id, image: 'pencil' }) + action('Eliminar etiqueta', 'delete-tag', { id: selectedTag.id, image: 'trash' }) : '';
  const intro = heading(title, quantity(items.length, 'enlace'), tagActions + (items.length ? manage + add : '')) +
    (selectedTag || route.kind === 'untagged' ? `<p class="tag-back"><a href="${organizationRoute(library.id, 'tags')}">← Todas las etiquetas</a></p>` : '');
  if (!items.length) {
    if (filter) return intro + empty('No hay coincidencias', `No hay enlaces para «${filter}» en ${library.name}.`, action('Limpiar búsqueda', 'clear-search'), 'search');
    if (selectedTag) return intro + empty('Esta etiqueta aún no tiene enlaces', 'Añádela desde el editor de un enlace o guarda uno nuevo con esta etiqueta.', add, 'tags');
    if (current) return intro + empty('Todavía no hay enlaces', 'Añade una dirección web a esta colección.', add + manage);
    return intro + empty('Todavía no hay enlaces', 'Guarda una dirección web o importa los enlaces que ya tienes en Toby.',
      add + `<a class="button" href="${organizationRoute(library.id, 'import')}">${icon('upload')}Importar JSON</a>`);
  }
  const showPath = !current || Boolean(filter);
  const rows = items.slice(0, limit).map(({ link, space, collection }) => `
    <tr data-link-id="${html(link.id)}" data-collection="${html(collection.id)}">
      <td><div class="table-link-content">${current && !filter ? dragHandle('link', link.id, collection.id, `Mover ${link.title}`) : ''}${outbound(link, '', 'table-title')}${siteIcon(link)}<span>${html(link.title)}</span></a>${tagChips(library, link, collection.id)}</div></td>
      <td class="domain">${html(domain(link.url))}</td>
      ${showPath ? `<td class="path"><a href="${organizationRoute(library.id, 'collection', collection.id)}">${html(space.name)} / ${html(collection.name)}</a></td>` : ''}
      <td><div class="row-actions">${outbound(link, `Abrir ${link.title} en otra pestaña`, 'icon-button')}${icon('arrow')}</a>
        ${iconButton(`Acciones de ${link.title}`, 'link-menu', link.id, 'more', 'aria-haspopup="true" data-collection="' + html(collection.id) + '"')}</div></td>
    </tr>`).join('');
  return `${intro}<section class="table-panel${current ? ' collection-table' : ''}" ${current ? `data-collection-card="${html(current.collection.id)}" data-color="${Object.hasOwn(colors, current.collection.color) ? current.collection.color : 'neutral'}"` : ''} aria-label="Enlaces guardados">
    <div class="table-titlebar"><h2>Enlaces guardados</h2></div>
    <table class="link-table"><thead><tr><th scope="col">Enlace</th><th scope="col" class="domain">Dominio</th>
    ${showPath ? '<th scope="col" class="path">Ubicación</th>' : ''}<th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
    <tbody>${rows}</tbody></table>
    ${items.length > limit ? `<footer class="collection-foot"><span>Mostrando ${count.format(limit)} de ${quantity(items.length, 'enlace')}</span>
      ${action('Mostrar más enlaces', 'more-links', { small: true })}</footer>` : ''}
  </section>`;
}

export function tagsPage(library, query = '', filter = 'all', limit = 60) {
  const index = tagIndex(library);
  const tags = [...index.tags.values()].filter((tag) => (!query.trim() || matches(query, tag.name)) && (filter !== 'unused' || !tag.links.length))
    .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
  const intro = heading('Etiquetas', `${quantity(library.tags?.length || 0, 'etiqueta')} · En esta organización`, action('Crear etiqueta', 'create-tag', { image: 'plus', style: 'primary' }));
  const filters = `<div class="tag-toolbar"><button class="button small" type="button" data-action="tag-filter" data-id="all" aria-pressed="${filter === 'all'}">Todas</button>
    <button class="button small" type="button" data-action="tag-filter" data-id="unused" aria-pressed="${filter === 'unused'}">Sin usar</button>
    <a class="button small" href="${organizationRoute(library.id, 'untagged')}">Enlaces sin etiqueta (${count.format(index.untagged.length)})</a></div>`;
  if (!tags.length) return intro + filters + empty(query || filter === 'unused' ? 'No hay coincidencias' : 'Todavía no hay etiquetas',
    query || filter === 'unused' ? 'Prueba otro nombre o cambia el filtro.' : 'Crea una etiqueta aquí o al guardar un enlace.',
    action('Crear etiqueta', 'create-tag', { image: 'plus' }), 'tags');
  return intro + filters + `<section class="tags-catalog" aria-label="Catálogo de etiquetas">${tags.slice(0, limit).map((tag) => `<div class="tag-catalog-row">
    <a href="${organizationRoute(library.id, 'tag', tag.id)}">${icon('tags')}<strong>${html(tag.name)}</strong><span>${tag.links.length ? quantity(tag.links.length, 'enlace') : 'Sin usar'}</span></a>
    ${iconButton(`Renombrar ${tag.name}`, 'rename-tag', tag.id, 'pencil')}${iconButton(`Eliminar ${tag.name}`, 'delete-tag', tag.id, 'trash')}</div>`).join('')}</section>` +
    (tags.length > limit ? `<footer class="collection-pagination"><p>Mostrando ${count.format(limit)} de ${quantity(tags.length, 'etiqueta')}</p>${action('Mostrar más etiquetas', 'more-links')}</footer>` : '');
}

export function importPage(selected, error, pending, organizations) {
  const picker = `<label for="import-file" class="button ${selected ? '' : 'primary'}">${icon('upload')}${selected ? 'Cambiar archivo' : 'Seleccionar archivo JSON'}</label>
    <input id="import-file" class="sr-only file-input" type="file" accept=".json,application/json">`;
  const notice = `<p class="error" role="alert" ${error ? '' : 'hidden'}>${html(error)}</p>`;
  const intro = heading('Importar JSON', 'Revisa dónde se guardarán los enlaces del archivo.');
  if (!selected) return `${intro}<div class="import-panel">
    <div class="import-select"><span class="empty-icon">${icon('file')}</span><h2>Selecciona un archivo</h2>
    <p>Usa un JSON de Toby o un respaldo de Enlaces, de hasta 20 MB. El archivo se lee en este dispositivo y se guarda solo al confirmar.</p>${picker}
    ${pending ? '<p role="status">Leyendo archivo…</p>' : ''}${notice}</div></div>`;
  const { total, preview, omitted, destinations, warnings = [] } = selected.plan;
  const bulk = Boolean(selected.contents.organizations);
  const allowed = total.organizations || total.spaces || total.collections || total.links || total.metadata;
  return `${intro}<section class="import-panel" aria-label="Revisión de importación">
    <header class="import-banner">${icon('file')}<div><strong>${html(selected.name)}</strong>
      <small>${html(selected.contents.kind)}</small></div>${picker}</header>
    <div class="import-destination">${bulk
      ? `<p><strong>Organizaciones en el respaldo</strong></p><p>${html(new Intl.ListFormat('es').format(destinations))}</p>`
      : `<label class="field"><span>Organización de destino</span>
          <select id="import-organization" aria-describedby="import-scope">${organizations.map((org) => option(org.id, org.name, selected.targetId)).join('')}</select></label>
        <small id="import-scope">Solo se añadirán datos a la organización seleccionada.</small>`}</div>
    <div class="import-content">
      ${pending ? '<p role="status">Leyendo archivo…</p>' : ''}${notice}
      <h2>${bulk ? `${quantity(total.organizations, 'organización nueva', 'organizaciones nuevas')} · ` : ''}${quantity(total.spaces, 'espacio')} · ${quantity(total.collections, 'colección', 'colecciones')} · ${quantity(total.links, 'enlace nuevo', 'enlaces nuevos')}</h2>
      ${total.tags || total.tagAssignments ? `<p>${quantity(total.tags || 0, 'etiqueta nueva', 'etiquetas nuevas')} · ${quantity(total.tagAssignments || 0, 'asignación de etiqueta', 'asignaciones de etiquetas')}</p>` : ''}
      ${warnings.length ? `<details class="notice"><summary>${quantity(warnings.length, 'aviso de etiquetas', 'avisos de etiquetas')}. Los enlaces se conservarán.</summary><ul>${warnings.slice(0, 100).map((item) => `<li>${html(item.label)}: ${html(item.reason)}</li>`).join('')}</ul></details>` : ''}
      ${preview.length ? `<div class="import-tree">${preview.map(({ name, organization, collections }, spaceIndex) => `<div class="import-space">
        ${icon('folderOpen')}<strong>${html(bulk ? `${organization} / ${name}` : name)}</strong></div>${collections.map((collection, collectionIndex) => {
        const row = `${icon('folder')}<span>${html(collection.name)}</span><span>${quantity(collection.links, 'enlace nuevo', 'enlaces nuevos')}</span>`;
        return collection.links
          ? `<details data-preview="${spaceIndex}:${collectionIndex}"><summary class="import-collection">${row}${icon('down')}</summary>
              <div class="import-links"></div></details>`
          : `<div class="import-collection">${row}</div>`;
      }).join('')}`).join('')}</div>` : ''}
      ${total.duplicates || omitted.length ? `<div class="notice">
        ${total.duplicates ? `<p>${quantity(total.duplicates, 'copia omitida', 'copias omitidas')}.</p>` : ''}
        ${omitted.length ? `<details><summary>${quantity(omitted.length, 'registro omitido', 'registros omitidos')}. Ver detalles</summary>
          <ul>${omitted.slice(0, 100).map(({ label, reason }) => `<li>${html(label)}: ${html(reason)}</li>`).join('')}</ul>
          ${omitted.length > 100 ? '<p>Se muestran los primeros 100 registros omitidos.</p>' : ''}</details>` : ''}</div>` : ''}
      ${total.metadata && !total.links && !total.spaces && !total.collections ? '<p>Se conservarán notas o etiquetas nuevas del archivo.</p>' : ''}
      <p>${allowed ? 'Los enlaces existentes se conservarán. El archivo original no se modifica.' : 'No hay datos nuevos. Puedes seleccionar otro archivo.'}</p>
    </div><footer class="dialog-actions">${action('Cancelar importación', 'cancel-import')}${allowed ? action(
      total.links ? `Importar ${quantity(total.links, 'enlace')}` : 'Confirmar importación', 'commit-import', { style: 'primary' }) : ''}</footer>
  </section>`;
}

export const option = (value, label, selected) =>
  `<option value="${html(value)}"${value === selected ? ' selected' : ''}>${html(label)}</option>`;

export function dialogFrame(title, description, body, submit, { side = false, danger = false } = {}) {
  return `<form novalidate ${side ? 'class="side-form"' : ''}><header class="dialog-header">
    <div><h2 id="dialog-title">${html(title)}</h2><p>${html(description)}</p></div>
    ${iconButton('Cerrar', 'close-dialog', null, 'close')}</header>
    <div class="dialog-body">${body}<div class="form-error-slot"><p class="error" id="form-error" role="alert" hidden></p></div></div>
    <footer class="dialog-actions">${action('Cancelar', 'close-dialog')}
      <button type="submit" class="button ${danger ? 'danger' : 'primary'}">${html(submit)}</button></footer>
  </form>`;
}

export function textField(label, name, { value = '', placeholder = '', autofocus = false, type = 'text', hint = '' } = {}) {
  return `<label class="field"><span>${html(label)}</span>
    <input name="${name}" type="${type}" value="${html(value)}" placeholder="${html(placeholder)}"
    ${autofocus ? 'autofocus' : ''}${hint ? ` aria-describedby="hint-${name}"` : ''}>
    ${hint ? `<small id="hint-${name}">${html(hint)}</small>` : ''}</label>`;
}

export function destinationFields(library, space, collection, { onlySpace = false, searchable = false } = {}) {
  return `${searchable ? '<label class="field"><span>Buscar espacio</span><input type="search" data-destination-search="space" placeholder="Filtrar espacios…"></label>' : ''}<label class="field"><span>Espacio</span><select name="space">${library.spaces.map((item) => option(item.id, item.name, space.id)).join('')}</select></label>
    ${onlySpace ? '' : `${searchable ? '<label class="field"><span>Buscar colección</span><input type="search" data-destination-search="collection" placeholder="Filtrar colecciones…"></label>' : ''}<label class="field"><span>Colección</span><select name="collection">${collectionOptions(space, collection?.id)}</select></label>`}`;
}

export const collectionOptions = (space, id) => space.collections.map((item) => option(item.id, item.name, id)).join('');
