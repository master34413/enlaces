import { spaceColor, spaceColors, validSpaceColor } from './space-colors.js';
import './space-colors.css';
import { tr, locale } from './i18n.js';
import { extension } from './extension/platform.js';
import { dashboardMatches } from './dashboard-data.js';
import { pinnedEntries } from './pinned-links.js';
import { allLinks, domain, findCollection, findSpace, inboxId, matches, PERSONAL } from './library.js';
import { icon } from './icons.js';
import { faviconSource } from './favicons.js';
import { organizationRoute } from './organizations.js';
import { findTag, linkTags, tagIndex } from './tags.js';
import { colors, orderedLinks, sortModes } from './collection-actions.js';
import { searchLinks } from './search-index.js';
import { tagColor } from './tag-colors.js';
import { captureInbox, isLater } from './organize-later.js';
import { orderedCollections, sortableCollections, spaceSortMode, spaceSortModes } from './space-order.js';

const count = new Intl.NumberFormat(locale);
const plural = new Intl.PluralRules(locale);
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

const nav = (label, href, image, active, badge, space) => `
  <a class="nav-link" ${space ? `data-drop-space="${html(space.id)}" data-folder-color="${spaceColor(space)}"` : `data-nav-icon="${image}"`} href="${href}" aria-label="${html(label)}" title="${html(label)}"${active ? ' aria-current="page"' : ''}>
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
      <span class="organization-choice-label"><strong>${html(org.name)}</strong><small>${quantity(org.spaces.length, tr("espacio"))} · ${quantity(org.spaces.reduce((n, s) => n + s.collections.reduce((m, c) => m + c.links.length, 0), 0), tr("enlace"))}</small></span>
      ${current ? `<span class="organization-status">${tr("{0}Activa", icon('check'))}</span>` : icon('chevron')}
    </button></li>`;
  }).join('');
  return `<header class="dialog-header"><div><span class="organization-eyebrow">${tr("TUS BIBLIOTECAS")}</span><h2 id="dialog-title">${tr("Organizaciones")}</h2>
    <p>${tr("Un lugar para cada proyecto.")}</p></div>${iconButton(tr("Cerrar diálogo"), 'close-dialog', null, 'close')}</header>
    <label class="organization-search">${icon('search')}<input type="search" id="organization-filter" placeholder="${tr("Buscar organización…")}" aria-label="${tr("Buscar organización")}"></label>
    <ul class="organization-options">${rows}</ul>
    <p class="organization-no-results" hidden>${tr("No hay organizaciones con ese nombre.")}</p>
    <footer class="dialog-actions"><small>${tr("Bibliotecas locales · En este dispositivo")}</small>${action(tr("Nueva organización"), 'create-org', { image: 'plus', style: 'primary' })}</footer>`;
}

export function shell(library, route, query, organizations) {
  const pins = pinnedEntries(library);
  const activeSpace = route.kind === 'collection' ? findCollection(library, route.id)?.space.id : route.id;
  const href = (kind, id) => organizationRoute(library.id, kind, id);
  const switchLabel = tr("Cambiar organización: {0}", library.name);
  const totalLinks = library.spaces.reduce((sum, space) => sum + space.collections.reduce((total, collection) => total + collection.links.length, 0), 0);
  const shortcuts = organizations.map((org) => `<button class="org-shortcut" data-folder-color="${validSpaceColor(org.railColor) ? org.railColor : 'gray'}" type="button" ${data('activate-org', org.id)}
    aria-label="${html(tr("Cambiar a {0}", org.name))}" title="${html(org.name)}"${org.id === library.id ? ' aria-current="true"' : ''}>
    <span aria-hidden="true">${html(initials(org.name))}</span></button>`).join('');
  return `<nav class="org-rail" aria-label="${tr("Organizaciones")}">
    <span class="org-rail-label" aria-hidden="true" title="${tr("Organizaciones")}">${icon('layers')}</span>
    <div class="org-shortcuts">${shortcuts}</div>
    ${iconButton(tr("Crear organización"), 'create-org', null, 'plus', 'aria-haspopup="dialog"')}
  </nav>
  <button type="button" class="nav-backdrop" data-action="toggle-nav" aria-label="${tr("Cerrar navegación")}" tabindex="-1"></button>
  <aside class="rail" id="navegacion" aria-label="${tr("Navegación de biblioteca")}">
    <header class="rail-header">
    <button type="button" class="brand" ${data('choose-org')} aria-label="${html(switchLabel)}" aria-haspopup="dialog">
      <img class="brand-mark" src="icons/icon-192.png" alt="" width="28" height="28">
      <span class="organization-label"><strong>${html(library.name)}</strong></span>${icon('switcher')}
    </button>
    ${iconButton(tr("Cerrar navegación"), 'toggle-nav', null, 'close', 'aria-controls="navegacion"')}
    </header>
    <nav class="navigation" aria-label="${html(tr("Espacios de {0}", library.name))}">
      <button type="button" class="searchbox search-trigger sidebar-search" id="search" data-action="open-search" aria-haspopup="dialog" aria-label="${tr("Buscar en tu biblioteca")}">${icon('search')}<span>${tr("Buscar…")}</span><kbd aria-hidden="true">Ctrl K</kbd></button>
      <section class="pinned-section" aria-label="${tr("Anclados")}">
        <div class="nav-head pinned-head"><span class="nav-section-label">${tr("Anclados")}</span><span class="pin-count">${pins.length}/9</span>${iconButton(tr("Añadir a anclados"), 'pin-picker', null, 'plus', 'aria-haspopup="dialog"')}</div>
        <div class="pinned-grid">${pins.map(({link,collection})=>!link?`<a class="pinned-shortcut" data-color="${Object.hasOwn(colors,collection.color)?collection.color:'neutral'}" href="${organizationRoute(library.id,'collection',collection.id)}" title="${tr("Abrir colección {0}", html(collection.name))}" aria-label="${tr("Abrir colección {0}", html(collection.name))}">${icon('folder')}</a>`:`<a class="pinned-shortcut" data-pin-link="${html(link.id)}" data-id="${html(link.id)}" data-collection="${html(collection.id)}" href="${html(link.url)}" target="_blank" rel="noopener noreferrer" title="${tr("{0} · {1} · Clic derecho para gestionar", html(link.title), html(domain(link.url)))}" aria-label="${html(link.title)} · ${html(domain(link.url))}">${siteIcon(link)}</a>`).join('')}</div>
        ${pins.length ? `<button class="pin-manage-access" type="button" data-action="pin-manage">${tr("Gestionar anclados")}</button>` : ''}
        ${pins.length?'':`<button type="button" class="pin-empty" data-action="pin-picker">${icon('pin')}<span>${tr("Añadir a anclados")}</span></button>`}
      </section>
      <p class="nav-section-label">${tr("Biblioteca")}</p>
      ${nav(tr("Resumen"), href('dashboard'), 'dashboard', route.kind === 'dashboard')}
      ${nav(tr("Todos los enlaces"), href('all'), 'link', route.kind === 'all', totalLinks)}
      ${nav(tr("Etiquetas"), href('tags'), 'tags', ['tags', 'tag', 'untagged'].includes(route.kind), library.tags?.length || 0)}
      ${nav(tr("Organizar después"), href('later'), 'bookmark', route.kind === 'later', captureInbox(library).collection?.links.length || 0)}
      <div class="nav-head spaces-head"><span class="nav-section-label">${tr("Espacios")}</span>${iconButton(tr("Crear espacio"), 'create-space', null, 'plus')}</div>
      <div class="space-links">${library.spaces.map((space) => `<div class="space-entry">
        ${nav(space.name, href('space', space.id), space.id === activeSpace ? 'folderOpen' : 'folder', space.id === activeSpace,
          space.collections.filter((collection) => !isLater(collection) && (collection.id !== inboxId(space.id) || collection.links.length)).length, space)}
        ${iconButton(tr("Acciones de {0}",space.name),'space-menu',space.id,'more','aria-haspopup="menu"')}
      </div>`).join('')}</div>
    </nav>
    <div class="rail-footer">
      <div class="local" title="${tr("Biblioteca local · En este dispositivo")}">${icon('disk')}<span class="local-copy"><strong>${tr("Biblioteca local")}</strong><small>${tr("En este dispositivo")}</small></span></div>
      <button type="button" class="icon-button theme-toggle" data-action="cycle-theme" aria-label="${tr("Cambiar apariencia")}" title="${tr("Cambiar apariencia")}">${icon('monitor')}<span class="nav-label sr-only">${tr("Apariencia: Automático")}</span></button>
      ${iconButton(tr("Importar, exportar y respaldo"), 'sidebar-tools', null, 'more', 'aria-haspopup="dialog"')}
    </div>
  </aside>
  <div class="workspace">
    <header class="topbar">
      ${iconButton(tr("Mostrar navegación"), 'toggle-nav', null, 'menu', 'aria-controls="navegacion" aria-expanded="false"')}
      <button class="button mobile-org" type="button" ${data('choose-org')} aria-haspopup="dialog" aria-label="${html(switchLabel)}">
        ${icon('layers')}<span>${html(library.name)}</span>${icon('switcher')}
      </button>
      <nav id="breadcrumb" class="breadcrumb" aria-label="${tr("Ruta")}">${breadcrumb(library, route)}</nav>
      ${iconButton(tr("Buscar en tu biblioteca"), 'open-search', null, 'search', 'aria-haspopup="dialog"')}
    </header>
    <main tabindex="-1" id="contenido"></main>
  </div>`;
}

function breadcrumb(library, route) {
  const current = route.kind === 'collection' ? findCollection(library, route.id) : null;
  const space = current?.space || (route.kind === 'space' ? findSpace(library, route.id) : null);
  const label = route.kind === 'archive'?tr('Archivados'):route.kind === 'dashboard' ? tr("Resumen") : route.kind === 'spaces' ? tr("Espacios") : route.kind === 'collections' ? tr("Colecciones") : route.kind === 'activity' ? tr("Guardados por fecha") : route.kind === 'later' ? tr("Organizar después") : route.kind === 'import' ? tr("Importar JSON") : route.kind === 'tag' ? findTag(library, route.id)?.name || tr("Etiquetas") : route.kind === 'tags' ? tr("Etiquetas") : route.kind === 'untagged' ? tr("Sin etiqueta") : tr("Todos los enlaces");
  const last = space ? `<a href="${organizationRoute(library.id, 'space', space.id)}">${html(space.name)}</a>` : html(label);
  return `<a href="${organizationRoute(library.id)}">${html(library.name)}</a>${icon('chevron')}${last}${current ? `${icon('chevron')}<span>${html(current.collection.name)}</span>` : ''}`;
}

export function heading(title, description, actions = '', image = '', folder = '') {
  return `<div class="heading"><div${image ? ' class="heading-identity"' : ''}>${image ? `<span class="heading-symbol"${folder ? ` data-folder-color="${folder}"` : ''}>${icon(image)}</span><div>` : ''}<h1 tabindex="-1">${html(title)}</h1>${description ? `<p>${html(description)}</p>` : ''}${image ? '</div>' : ''}</div>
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
  return `<div class="tag-chips compact-tags"><a class="tag-chip first-tag" data-tag-color="${tagColor(assigned[0])}" href="${organizationRoute(library.id, 'tag', assigned[0].id)}" title="${tr("Ver enlaces con {0}", html(assigned[0].name))}">${html(assigned[0].name)}</a>${assigned.length > 1
    ? `<button class="tag-chip more-tags" type="button" data-action="edit-tags" data-id="${html(link.id)}" data-collection="${html(collectionId)}" aria-label="${tr("Ver las {0} etiquetas de {1}", assigned.length, html(link.title))}">+${assigned.length - 1}</button>` : ''}<button class="tag-chip tag-count" type="button" data-action="edit-tags" data-id="${html(link.id)}" data-collection="${html(collectionId)}" aria-label="${tr("Ver las {0} etiquetas de {1}", assigned.length, html(link.title))}">${icon('tags')}${assigned.length}</button></div>`;
}

export function cardTags(library, collectionId, link) {
  const tags = linkTags(library, link);
  if (!tags.length) return '';
  const visible = tags.slice(0, 3);
  const links = visible.map(tag => `<a class="tag-chip" data-tag-color="${tagColor(tag)}" href="${organizationRoute(library.id, 'tag', tag.id)}" title="${tr("Ver enlaces con {0}", html(tag.name))}">${html(tag.name)}</a>`);
  // Each container width shows exactly one matching remainder, if needed.
  const counts = visible.map((_, i) => tags.length > i + 1 ? `<span data-after="${i+1}">+${tags.length-i-1}</span>` : '').join('');
  const more = counts ? `<button type="button" class="more-tags" data-action="edit-tags" data-id="${html(link.id)}" data-collection="${html(collectionId)}" aria-label="${tr("Ver las {0} etiquetas de {1}", tags.length, html(link.title))}">${counts}</button>` : '';
  return `<div class="card-tags">${links.join('')}${more}</div>`;
}

export function linkTint(link) {
  return Object.hasOwn(colors, link.backgroundColor) ? 'data-tint="' + link.backgroundColor + '"' : '';
}

function previewLink(library, collectionId, link) {
  return `<div class="card-link-row" ${linkTint(link)} data-link-id="${html(link.id)}" data-collection="${html(collectionId)}">${dragHandle('link', link.id, collectionId, tr("Mover {0}", link.title))}<div class="card-link-copy">${outbound(link, '', 'preview-link')}
    ${siteIcon(link)}<span class="preview-link-text"><strong title="${html(link.title)}">${html(link.title)}</strong>
    <span class="domain" title="${html(domain(link.url))}">${html(domain(link.url))}</span></span></a>${cardTags(library, collectionId, link)}</div>
    ${iconButton(tr("Copiar enlace: {0}", link.title), 'copy-link', link.id, 'copy', `data-collection="${html(collectionId)}"`)}
    ${iconButton(tr("Acciones de {0}", link.title), 'link-menu', link.id, 'more', `aria-haspopup="true" data-collection="${html(collectionId)}"`)}</div>`;
}

export const collectionRows = (library, collection, start = 0, end = 20) =>
  orderedLinks(collection).slice(start, end).map((link) => previewLink(library, collection.id, link)).join('');

export function dragHandle(kind, id, collectionId, label) {
  return `<button type="button" class="drag-handle" draggable="false" data-drag-kind="${kind}" data-id="${html(id)}" data-collection="${html(collectionId)}" aria-label="${html(label)}" title="${tr("Arrastrar o pulsar para mover")}" data-action="${kind === 'link' ? 'move-link' : 'move-collection'}">${icon('grip')}</button>`;
}

export function siteIcon(link) {
  const source = faviconSource(link.url);
  const initial = domain(link.url).charAt(0).toLocaleUpperCase('es');
  if (extension && !source.startsWith('/site-icons/') && /^https?:\/\//i.test(link.url) && URL.canParse(link.url)) {
    return `<local-site-icon class="link-symbol" aria-hidden="true" data-origin="${html(new URL(link.url).origin)}" data-fallback="${html(source)}"><span class="favicon-fallback">${html(initial)}</span></local-site-icon>`;
  }
  return `<span class="link-symbol" aria-hidden="true"><span class="favicon-fallback">${html(initial)}</span>${source
    ? `<img class="site-favicon" src="${html(source)}" alt="" width="16" height="16" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
    : ''}</span>`;
}

export const spaceViews = [
  {key:'cards', label:tr("Tarjetas")},
  {key:'rows', label:tr("Filas")},
  {key:'header', label:tr("Cabecera")}
];

function addToCollection(collection) {
  const label = collection.links.length ? tr("Añadir enlace") : tr("Añadir el primer enlace");
  return action(label, 'quick-open', {image:'plus', id:collection.id, style:'quiet', small:true});
}

function card(library, space, collection, collapsed, manual, view) {
  const header = view === 'header';
  const id = escapedId(collection.id);
  const length = collection.links.length;
  const url = organizationRoute(library.id, 'collection', collection.id);
  const isInbox = collection.id === inboxId(space.id);
  return `<article class="collection-card${length ? '' : ' is-empty'}${collapsed ? ' collapsed' : ''}" data-collection-card="${html(collection.id)}" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}">
    <header class="collection-head">
      ${!isInbox && manual ? dragHandle('collection', collection.id, collection.id, tr("Mover colección {0}", collection.name)) : ''}
      <span class="folder-symbol">${icon(isInbox ? 'inbox' : 'collection')}</span>
      <div class="collection-label"><a href="${url}">${html(collection.name)}</a>
        <span>${header && length > 12 ? `<span class="header-prefix">${tr("12 de")} </span>` : ''}${quantity(length, tr("enlace"))}</span></div>
      ${header && length > 12 ? `<a class="header-all" href="${url}" aria-label="${tr("Ver los {0} enlaces de {1}", count.format(length), html(collection.name))}">${tr("Ver los {0} enlaces {1}", count.format(length), icon('chevron'))}</a>` : ''}
      ${header ? addToCollection(collection) : ''}
      ${length && extension?.runtime?.id && extension?.tabs?.create ? iconButton(tr("Abrir {0} de {1} en pestañas nuevas", quantity(length,tr("enlace")), collection.name), 'open-collection-links', collection.id, 'arrow') : ''}
      ${iconButton(`${collapsed ? tr("Expandir") : tr("Contraer")} ${collection.name}`, 'toggle-collection', collection.id, 'down', `data-motion-chevron aria-expanded="${!collapsed}" aria-controls="${id}"`)}
      ${length > 1 ? iconButton(tr("Orden: {0}. Ordenar {1}", sortModes[collection.sortMode] || 'Manual', collection.name), 'sort-collection', collection.id, 'sort') : ''}
      ${!isInbox ? iconButton(tr("Acciones de {0}", collection.name), 'collection-menu', collection.id, 'more', 'aria-haspopup="true"') : ''}
    </header>
    <div id="${id}" class="card-body" ${collapsed ? 'hidden' : ''}>
      ${collapsed ? '' : view === 'cards' ? collectionCardBody(library, collection) : rowBody(collection, library, header)}
    </div>
  </article>`;
}

export function collectionCardBody(library, collection, desired = 20) {
  const length = collection.links.length;
  const slot = `<div data-quick-slot="${html(collection.id)}"></div>`;
  if (!length) return slot + addToCollection(collection);
  const loaded = Math.min(desired, length);
  const url = organizationRoute(library.id, 'collection', collection.id);
  const label = length > 2 ? tr("Ver los {0} enlaces", count.format(length)) : tr("Ver colección");
  return `${slot}<div class="card-links" data-org="${html(library.id)}" data-collection="${html(collection.id)}" data-loaded="${loaded}" role="region" aria-label="${tr("Enlaces de {0}", html(collection.name))}" tabindex="0">${collectionRows(library, collection, 0, loaded)}${length > loaded ? action(tr("Cargar más enlaces"), 'more-card-links', { id: collection.id, style: 'card-load quiet', small: true }) : ''}</div>
    <footer class="collection-foot"><a href="${url}">${label}</a>
      ${action(tr("Añadir enlace"), 'quick-open', { image: 'plus', id: collection.id, style: 'quiet', small: true })}</footer>`;
}

function escapedId(id) {
  return `collection-body-${html(encodeURIComponent(id))}`;
}

export function rowBody(collection, library, header = false) {
  const slot = `<div data-quick-slot="${html(collection.id)}"></div>`;
  if (!collection.links.length) return header ? slot : slot + addToCollection(collection);
  const shown=orderedLinks(collection,12);
  const left=collection.links.length-shown.length;
  const label=left?tr("Ver los {0} enlaces", count.format(collection.links.length)):tr("Ver colección");
  const attrs = `data-collection="${html(collection.id)}"`;
  const links = `<div class="row-links">${shown.map(link => `
    <div class="row-entry" ${linkTint(link)}>
      <div class="row-copy">
      ${outbound(link, '', 'row-preview', `title="${html(link.title)}"`)}
        ${siteIcon(link)}
        <span class="row-title">${html(link.title)}</span>
        <span class="row-domain" title="${html(domain(link.url))}">${html(domain(link.url))}</span>
      </a>
      ${cardTags(library, collection.id, link)}
      </div>
      ${iconButton(tr("Copiar enlace: {0}", link.title), 'copy-link', link.id, 'copy', attrs)}
      ${iconButton(tr("Acciones de {0}", link.title), 'link-menu', link.id, 'more', `aria-haspopup="true" ${attrs}`)}
    </div>`).join('')}</div>`;
  if (header) return slot + links;
  return `${slot}${links}<footer class="collection-foot">${left?`<small>${left===1?tr("Queda 1 enlace"):`${tr("Quedan")} `+count.format(left)+` ${tr("enlaces")}`}</small>`:''}
    <a href="${organizationRoute(library.id,"collection",collection.id)}" aria-label="${tr("{0} de {1}", label, html(collection.name))}">${label}</a>
    ${action(tr("Añadir enlace"),'quick-open',{image:'plus',id:collection.id,style:'quiet',small:true})}</footer>`;
}

export function spacePage(space, collapsed, orgId, limit = 60, library = { id: orgId, tags: [], spaces: [space] }, view='cards', page=0) {
  const rows = view !== 'cards';
  const collections = orderedCollections(space);
  page=Math.max(0,Math.min(page,Math.ceil(collections.length/12)-1));
  const collectionMode = spaceSortMode(space);
  const linkCount = space.collections.reduce((total, collection) => total + collection.links.length, 0);
  const allCollapsed = collections.length > 0 && collections.every((item) => collapsed.has(item.id));
  const add = action(tr("Añadir enlace"), 'add-link', { id: inboxId(space.id), image: 'plus', style: 'quiet' });
  const create = action(tr("Crear colección"), 'create-collection', { id: space.id, image: 'plus', style: 'primary' });
  const collapse = action(allCollapsed ? tr("Expandir todo") : tr("Contraer todo"), 'toggle-all', { id:space.id, image:allCollapsed?'expand':'collapse', style:'quiet', small:true });
  return `${heading(space.name, `${quantity(collections.length, tr("colección"), tr("colecciones"))} · ${quantity(linkCount, tr("enlace"))}`,
    collections.length ? `${create}${add}${iconButton(tr("Acciones de {0}", space.name), 'space-menu', space.id, 'more', 'aria-haspopup="true"')}` : '', 'folderOpen', spaceColor(space))}
    ${collections.length ? `<section aria-label="${tr("Colecciones")}">
      <div class="space-toolbar"><h2 tabindex="-1">${tr("Colecciones")}</h2><div class="space-toolbar-actions"><div class="view-choice" role="group" aria-label="${tr("Vista de colecciones")}">${spaceViews.map(({key,label},i)=>`<button type="button" data-action="space-view" data-id="${i}" aria-pressed="${key===view}">${label}</button>`).join('')}</div>${sortableCollections(space).length > 1 ? `<button type="button" class="button small space-sort-trigger" data-space-order="${html(space.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${tr("Ordenar colecciones. {0}", html(spaceSortModes[collectionMode]))}">${icon('sort')}<span>${html(spaceSortModes[collectionMode])}</span>${icon('down')}</button>` : ''}${collapse}</div></div>
      <div class="collections${rows?' space-rows':''}${view==='header'?' space-header':''}" data-space-collections="${html(space.id)}" data-space-sort="${collectionMode}">${collections.slice(rows?page*12:0,rows?page*12+12:limit).map((item) => card(library, space, item, collapsed.has(item.id),collectionMode==='manual',view)).join('')}</div>
      ${rows ? (collections.length>12?`<footer class="collection-pagination">${page?action(tr("Anterior"),'row-page',{id:String(page-1)}):''}<span>${tr("Página {0} de {1}", page+1, Math.ceil(collections.length/12))}</span>${(page+1)*12<collections.length?action(tr("Siguiente"),'row-page',{id:String(page+1)}):''}</footer>`:'') : collections.length > limit ? `<footer class="collection-pagination"><p>${tr("Mostrando {0} de {1}", count.format(limit), quantity(collections.length, tr("colección"), tr("colecciones")))}</p>
        ${action(tr("Mostrar más colecciones"), 'more-collections')}</footer>` : ''}</section>` :
      empty(tr("Todavía no hay colecciones"), tr("Crea una colección para agrupar enlaces en este espacio."), create +
        action(tr("Añadir enlace"), 'add-link', { id: inboxId(space.id), image: 'plus' }), 'folder')}`;
}

export function listPage(library, route, query, limit) {
  const dateFilter = route.kind === 'activity';
  const filter = query.trim();
  const current = route.kind === 'collection' ? findCollection(library, route.id) : null;
  const selectedTag = route.kind === 'tag' ? findTag(library, route.id) : null;
  const candidates = selectedTag ? tagIndex(library).tags.get(selectedTag.id)?.links || []
    : route.kind === 'untagged' ? tagIndex(library).untagged
      : current && !filter ? orderedLinks(current.collection).map((link) => ({ ...current, link })) : filter ? undefined : allLinks(library).filter(({link}) => !dateFilter || (route.id ? dashboardMatches(link, route.id) : !dashboardMatches(link,'unknown')));
  const items = filter ? searchLinks(library, filter, candidates) : candidates;
  if(dateFilter)items.sort((a,b)=>Date.parse(b.link.createdAt)-Date.parse(a.link.createdAt));
  const add = action(tr("Añadir enlace"), 'add-link', { id: filter ? inboxId(PERSONAL) : current?.collection.id, image: 'plus', style: 'primary' });
  const manage = current && !filter ? action(tr("Ordenar enlaces"), 'sort-collection', { id: current.collection.id, image: 'sort' }) +
    (current.collection.id !== inboxId(current.space.id) ? action(tr("Gestionar colección"), 'collection-menu', { id: current.collection.id, image: 'more' }) : '') : '';
  const title = dateFilter ? route.id === 'unknown' ? tr("Enlaces sin fecha original") : tr("Enlaces por fecha de guardado") : selectedTag ? selectedTag.name : route.kind === 'untagged' ? tr("Sin etiqueta") : filter ? tr("Resultados de búsqueda") : current?.collection.name || tr("Todos los enlaces");
  const tagActions = selectedTag ? action(tr("Renombrar etiqueta"), 'rename-tag', { id: selectedTag.id, image: 'pencil' }) + action(tr("Eliminar etiqueta"), 'delete-tag', { id: selectedTag.id, image: 'trash' }) : '';
  const intro = heading(title, quantity(items.length, tr("enlace")), tagActions + (items.length ? manage + add : '')) +
    (selectedTag || route.kind === 'untagged' ? `<p class="tag-back"><a href="${organizationRoute(library.id, 'tags')}">${tr("← Todas las etiquetas")}</a></p>` : '');
  if (!items.length) {
    if (filter) return intro + empty(tr("No hay coincidencias"), tr("No hay enlaces para «{0}» en {1}.", filter, library.name), action(tr("Limpiar búsqueda"), 'clear-search'), 'search');
    if (selectedTag) return intro + empty(tr("Esta etiqueta aún no tiene enlaces"), tr("Añádela desde el editor de un enlace o guarda uno nuevo con esta etiqueta."), add, 'tags');
    if (current) return intro + empty(tr("Todavía no hay enlaces"), tr("Añade una dirección web a esta colección."), add + manage);
    return intro + empty(tr("Todavía no hay enlaces"), tr("Guarda una dirección web o importa los enlaces que ya tienes en Toby."),
      add + `<a class="button" href="${organizationRoute(library.id, 'import')}">${tr("{0}Importar JSON", icon('upload'))}</a>`);
  }
  const showPath = !current || Boolean(filter);
  const rows = items.slice(0, limit).map(({ link, space, collection }) => `
    <tr ${linkTint(link)} data-link-id="${html(link.id)}" data-collection="${html(collection.id)}">
      <td><div class="table-link-content">${current && !filter ? dragHandle('link', link.id, collection.id, tr("Mover {0}", link.title)) : ''}${outbound(link, '', 'table-title')}${siteIcon(link)}<span>${html(link.title)}</span></a>${tagChips(library, link, collection.id)}</div></td>
      <td class="domain">${html(domain(link.url))}</td>
      ${showPath ? `<td class="path"><a href="${organizationRoute(library.id, 'collection', collection.id)}">${html(space.name)} / ${html(collection.name)}</a></td>` : ''}
      <td><div class="row-actions">${outbound(link, tr("Abrir {0} en otra pestaña", link.title), 'icon-button')}${icon('arrow')}</a>
        ${iconButton(tr("Copiar enlace: {0}", link.title), 'copy-link', link.id, 'copy', `data-collection="${html(collection.id)}"`)}
        ${iconButton(tr("Acciones de {0}", link.title), 'link-menu', link.id, 'more', 'aria-haspopup="true" data-collection="' + html(collection.id) + '"')}</div></td>
    </tr>`).join('');
  return `${intro}${dateFilter ? `<p class="tag-back"><a href="${organizationRoute(library.id,'dashboard')}">${tr("← Volver al resumen")}</a> ${tr("· {0} · Fechas locales", html(route.id === 'unknown' ? tr("Sin fecha original utilizable") : route.id?.replace('~',' — ') || tr("Todas las fechas")))}</p>` : ''}<section class="table-panel${current ? ' collection-table' : ''}" ${current ? `data-collection-card="${html(current.collection.id)}" data-color="${Object.hasOwn(colors, current.collection.color) ? current.collection.color : 'neutral'}"` : ''} aria-label="${tr("Enlaces guardados")}">
    <div class="table-titlebar"><h2>${tr("Enlaces guardados")}</h2></div>
    <table class="link-table"><thead><tr><th scope="col">${tr("Enlace")}</th><th scope="col" class="domain">${tr("Dominio")}</th>
    ${showPath ? `<th scope="col" class="path">${tr("Ubicación")}</th>` : ''}<th scope="col"><span class="sr-only">${tr("Acciones")}</span></th></tr></thead>
    <tbody>${rows}</tbody></table>
    ${items.length > limit ? `<footer class="collection-foot"><span>${tr("Mostrando {0} de {1}", count.format(limit), quantity(items.length, tr("enlace")))}</span>
      ${action(tr("Mostrar más enlaces"), 'more-links', { small: true })}</footer>` : ''}
  </section>`;
}

export function tagsPage(library,query='',limit=60,state={}) {
  const index=tagIndex(library);
  const tags=[...index.tags.values()].filter(tag=>matches(query,tag.name))
    .sort((a,b)=>(state.alpha?0:b.links.length-a.links.length)||a.name.localeCompare(b.name,locale));
  const chosen=(state.ids || []).map(id=>index.tags.get(id)).filter(Boolean);
  const ids=new Set(chosen.map(tag=>tag.id));
  const results=chosen.length
    ? chosen[0].links.filter(({link})=>chosen.every(tag=>link.tagIds.includes(tag.id)))
    : allLinks(library).filter(({link})=>link.tagIds?.some(id=>index.tags.has(id)));
  const intro=heading(tr('Etiquetas'),quantity(index.tags.size,tr('etiqueta')),action(tr('Crear etiqueta'),'create-tag',{image:'plus',style:'primary'}));
  return intro+`<div class="tag-browser"><section class="tag-directory">
    <label class="library-filter">${icon('search')}<input id="library-filter" type="search" aria-label="${tr('Buscar etiquetas')}" placeholder="${tr('Buscar etiquetas')}" value="${html(query)}"></label>
    <div class="tag-toolbar">${action(state.alpha?tr('Nombre A–Z'):tr('Más usadas'),'tag-order',{small:true,image:'sort'})}</div>
    ${tags.slice(0,limit).map(tag=>`<label class="tag-catalog-row" data-tag-color="${tagColor(tag)}" data-current="${ids.has(tag.id)}">
      <input type="checkbox" data-combine="${html(tag.id)}" ${ids.has(tag.id)?'checked':''}>
      ${icon('tags')}<strong>${html(tag.name)}</strong><span>${tag.links.length}</span></label>`).join('')}
    ${!tags.length?'<p>'+tr(query?'No hay coincidencias':'Aún no hay etiquetas.')+'</p>':''}
    ${tags.length>limit?action(tr('Mostrar más etiquetas'),'more-links'):''}
    <a class="nav-link" href="${organizationRoute(library.id,'untagged')}">${tr("Enlaces sin etiqueta ({0})",index.untagged.length)}${icon('arrow')}</a>
    </section><section class="tag-results"><header><h2>${tr(ids.size>1?'Coinciden con todas':'Enlaces etiquetados')}</h2>
    <span role="status">${quantity(results.length,tr('enlace'))}</span>
    ${ids.size?action(tr('Limpiar filtros'),'tag-reset',{small:true}):''}</header>
    ${ids.size?`<div class="active-tags">${chosen.map(tag=>`<button type="button" data-tag-color="${tagColor(tag)}" data-action="remove-filter" data-id="${html(tag.id)}" aria-label="${html(tr('Quitar filtro {0}',tag.name))}">${html(tag.name)}${icon('close')}</button>`).join('')}
    ${ids.size===1?iconButton(tr('Renombrar {0}',chosen[0].name),'rename-tag',chosen[0].id,'pencil')+iconButton(tr('Eliminar {0}',chosen[0].name),'delete-tag',chosen[0].id,'trash'):''}</div>`:''}
    ${!results.length?'<p>'+tr(ids.size?'Ningún enlace coincide con estos filtros.':'Aún no hay enlaces etiquetados.')+'</p>':''}
    ${results.slice(0,limit).map(({link,collection})=>`<div class="directory-item">
      ${siteIcon(link)}<div>${outbound(link,'','tag-result-title')}${html(link.title)}</a><small>${html(domain(link.url))} · ${html(collection.name)}</small></div>
      ${iconButton(tr('Opciones de {0}',link.title),'link-menu',link.id,'more',`data-collection="${html(collection.id)}"`)}</div>`).join('')}
    ${results.length>limit?action(tr('Mostrar más enlaces'),'more-links'):''}
    </section></div>`;
}

export function importPage() {
  return heading(tr("Importar JSON"),tr("Elige qué importar y dónde guardarlo.")) + `<section class="import-panel"><div class="import-select">
    ${icon('file')}<h2>${tr("Selecciona un archivo")}</h2><p>${tr("Usa un respaldo de Organum, Enlaces o un JSON de Toby. El archivo se lee en este dispositivo y se guarda solo al confirmar.")}</p>
    <label for="import-file" class="button primary">${tr("Seleccionar archivo JSON")}</label><input id="import-file" class="sr-only file-input" type="file" accept=".json,application/json">
  </div></section>`;
}

export const option = (value, label, selected) =>
  `<option value="${html(value)}"${value === selected ? ' selected' : ''}>${html(label)}</option>`;

export function dialogFrame(title, description, body, submit, { side = false, danger = false } = {}) {
  return `<form novalidate ${side ? 'class="side-form"' : ''}><header class="dialog-header">
    <div><h2 id="dialog-title">${html(title)}</h2><p>${html(description)}</p></div>
    ${iconButton(tr("Cerrar"), 'close-dialog', null, 'close')}</header>
    <div class="dialog-body">${body}<div class="form-error-slot"><p class="error" id="form-error" role="alert" hidden></p></div></div>
    <footer class="dialog-actions">${action(tr("Cancelar"), 'close-dialog')}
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
  return `${searchable ? `<label class="field"><span>${tr("Buscar espacio")}</span><input type="search" data-destination-search="space" placeholder="${tr("Filtrar espacios…")}"></label>` : ''}<label class="field"><span>${tr("Espacio")}</span><select name="space">${library.spaces.map((item) => option(item.id, item.name, space.id)).join('')}</select></label>
    ${onlySpace ? '' : `${searchable ? `<label class="field"><span>${tr("Buscar colección")}</span><input type="search" data-destination-search="collection" placeholder="${tr("Filtrar colecciones…")}"></label>` : ''}<label class="field"><span>${tr("Colección")}</span><select name="collection">${collectionOptions(space, collection?.id)}</select></label>`}`;
}

export const collectionOptions = (space, id) => space.collections.map((item) => option(item.id, item.name, id)).join('');

export function folderPalette(space) {
  const selected = spaceColor(space);
  return `<fieldset class="folder-palette" aria-label="${tr('Color de la carpeta')}">
    <div class="folder-sample">${icon('folderOpen')}<strong>${html(space.name)}</strong></div>
    ${Object.entries(spaceColors).map(([value,label])=>`
      <label data-folder-color="${value}">${icon('folder')}${tr(label)}
        <input type="radio" name="folderColor" value="${value}"${selected===value?' checked autofocus':''}>
        ${icon('check')}
      </label>`).join('')}
  </fieldset>`;
}
