import { icon } from './icons.js';
import { domain, inboxId } from './library.js';
import { colors, orderedLinks, sortModes } from './collection-actions.js';
import { linkTags } from './tags.js';
import { searchLinks } from './search-index.js';
import { previewInfo } from './preview-client.js';
import { action, dragHandle, heading, html, iconButton, outbound, quantity, siteIcon, tagChips } from './views.js';

const signatures = new WeakMap();
const retiredCards = new WeakMap();
const dates = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' });

function linkCard(library, collection, link) {
  const note = [link.meta?.note, link.meta?.notes, link.meta?.description]
    .find(value => typeof value === 'string' && value.trim())?.trim().slice(0, 600) || '';
  const host = domain(link.url);
  const image = previewInfo(link.url);
  const description = note || image?.description || '';
  const date = typeof link.createdAt === 'string' ? new Date(link.createdAt) : null;
  const timestamp = date && Number.isFinite(date.getTime())
    ? `<time datetime="${html(date.toISOString())}">Guardado el ${html(dates.format(date))}</time>` : '';
  return `<li class="link-card-item" data-link-id="${html(link.id)}" data-collection="${html(collection.id)}" data-link-card>
    <article class="link-card" aria-label="${html(link.title)}">
      <div class="link-card-content">
        <header class="link-card-header"><div class="link-card-domain">${siteIcon(link)}<span title="${html(host)}">${html(host)}</span></div>
          <div class="link-card-actions">${dragHandle('link', link.id, collection.id, `Mover ${link.title}`)}${outbound(link, `Abrir ${link.title} en otra pestaña`, 'icon-button')}${icon('arrow')}</a>
          ${iconButton(`Acciones de ${link.title}`, 'link-menu', link.id, 'more', `aria-haspopup="true" data-collection="${html(collection.id)}"`)}</div></header>
        <div class="link-card-middle"><div class="link-card-copy"><h3>${outbound(link, '', 'link-card-title', `title="${html(link.title)}"`)}${html(link.title)}</a></h3>
        ${description ? `<p class="link-card-notes">${html(description)}</p>` : ''}</div>
        ${image ? `${outbound(link, '', 'link-card-preview', 'tabindex="-1" aria-hidden="true"')}<img data-preview-url="${html(link.url)}" data-preview-version="${image.updatedAt}" alt="" width="96" height="88" loading="lazy" decoding="async"></a>` : ''}</div>
        <footer class="link-card-footer">${tagChips(library, link, collection.id)}${timestamp}</footer>
      </div>
    </article>
  </li>`;
}

function reconcileGrid(grid, next) {
  const retired = retiredCards.get(grid) || new Map();
  retiredCards.set(grid, retired);
  const old = new Map([...grid.children].map(node => [node.dataset.linkId, node]));
  let cursor = grid.firstElementChild;
  for (const node of [...next.children]) {
    const markup = node.outerHTML;
    const previous = old.get(node.dataset.linkId) || retired.get(node.dataset.linkId);
    const item = previous && signatures.get(previous) === markup ? previous : node;
    signatures.set(item, markup);
    old.delete(node.dataset.linkId);
    retired.delete(node.dataset.linkId);
    if (item !== cursor) {
      if (grid.moveBefore && item.parentElement === grid) grid.moveBefore(item, cursor);
      else grid.insertBefore(item, cursor);
    }
    if (previous && previous !== item) previous.remove();
    cursor = item.nextElementSibling;
  }
  for (const node of old.values()) { node.remove(); retired.set(node.dataset.linkId, node); }
  // Retain only a small recent window for filter changes, never the entire library.
  while (retired.size > 120) retired.delete(retired.keys().next().value);
}

export function renderCollectionDetail(main, library, current, { limit, query = '', tagId = '', view = 'cards' }) {
  view = view === 'list' ? 'list' : 'cards';
  const { collection, space } = current;
  const ordered = orderedLinks(collection);
  const tags = new Map();
  for (const link of ordered) for (const tag of linkTags(library, link)) tags.set(tag.id, tag);
  const selected = library.tags?.find(tag => tag.id === tagId);
  if (selected) tags.set(selected.id, selected);
  const filtered = Boolean(query.trim() || selected);
  let items = selected ? ordered.filter(link => linkTags(library, link).some(tag => tag.id === selected.id)) : ordered;
  if (query.trim()) items = searchLinks(library, query, items.map(link => ({ link, space, collection }))).map(item => item.link);
  const visible = items.slice(0, limit);
  const scope = `${library.id}/${collection.id}`;
  const template = document.createElement('template');
  template.innerHTML = heading(collection.name, `${quantity(items.length, 'enlace')}${filtered ? ` de ${ordered.length}` : ''} · ${space.name}`,
    action('Añadir enlace', 'quick-open', { id: collection.id, image: 'plus', style: 'primary' }) +
    (collection.id !== inboxId(space.id) ? iconButton('Gestionar colección', 'collection-menu', collection.id, 'more', 'aria-haspopup="true"') : '')) +
    `<section class="collection-detail" data-view="${view}"${filtered ? ' data-filtered' : ''} data-scope="${html(scope)}" data-collection-card="${html(collection.id)}" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}" aria-label="Enlaces de ${html(collection.name)}">
      <div class="collection-detail-toolbar" data-detail-part="toolbar"><h2>Enlaces guardados</h2><div class="collection-detail-filters">
      <label class="detail-select detail-view"><span>Vista</span><select id="collection-view"><option value="cards"${view === 'cards' ? ' selected' : ''}>Tarjetas</option><option value="list"${view === 'list' ? ' selected' : ''}>Lista</option></select></label>
      <label class="detail-select"><span class="sr-only">Filtrar enlaces de esta colección por etiqueta</span><select id="collection-tag-filter"><option value="">Todas las etiquetas</option>${[...tags.values()].sort((a,b) => a.name.localeCompare(b.name, 'es')).map(tag => `<option value="${html(tag.id)}"${selected?.id === tag.id ? ' selected' : ''}>${html(tag.name)}</option>`).join('')}</select></label>
      ${action(`Orden: ${sortModes[collection.sortMode] || sortModes.manual}`, 'sort-collection', { id: collection.id, image: 'sort', small: true })}</div></div>
      <div data-detail-part="quick" data-quick-slot="${html(collection.id)}"></div>
      <div class="empty" data-detail-part="empty"${items.length ? ' hidden' : ''}>
        <span class="empty-icon">${icon('link')}</span><h2>${filtered ? 'No hay coincidencias' : 'Esta colección está lista para tus enlaces'}</h2>
        <p>${filtered ? 'Prueba otra etiqueta o cambia la búsqueda.' : 'Pega una dirección web para guardar el primer enlace.'}</p>
        ${filtered ? action('Limpiar filtros', 'clear-collection-filters') : action('Añadir enlace', 'quick-open', { id: collection.id, image: 'plus', style: 'primary' })}
      </div>
      <ul class="link-card-grid" data-detail-part="grid" aria-label="Enlaces guardados">${visible.map(link => linkCard(library, collection, link)).join('')}</ul>
      <footer class="collection-detail-pagination" data-detail-part="pagination"${items.length ? '' : ' hidden'}><span>Mostrando ${visible.length} de ${quantity(items.length, 'enlace')}</span>${items.length > limit ? action('Mostrar más enlaces', 'more-links', { small: true }) : ''}</footer>
      <p class="collection-detail-help" data-detail-part="help"${!items.length || filtered ? ' hidden' : ''}>Arrastra desde el asa para cambiar el orden. También puedes mover el enlace desde su menú.</p>
    </section>`;
  const next = template.content.querySelector('.collection-detail');
  const previous = main.querySelector('.collection-detail');
  if (previous?.dataset.scope === scope) {
    main.querySelector('.heading').replaceWith(template.content.querySelector('.heading'));
    previous.dataset.color = next.dataset.color;
    previous.dataset.view = view;
    previous.toggleAttribute('data-filtered', filtered);
    previous.setAttribute('aria-label', next.getAttribute('aria-label'));
    for (const part of [...next.children]) {
      const existing = previous.querySelector(`[data-detail-part="${part.dataset.detailPart}"]`);
      if (part.dataset.detailPart === 'grid') reconcileGrid(existing, part);
      else existing.replaceWith(part);
    }
  } else {
    main.replaceChildren(template.content);
    for (const node of main.querySelectorAll('[data-link-card]')) signatures.set(node, node.outerHTML);
  }
  return visible.length;
}
