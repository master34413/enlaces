import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import { icon } from './icons.js';
import { domain, inboxId } from './library.js';
import { colors, orderedLinks, sortModes } from './collection-actions.js';
import { linkTags } from './tags.js';
import { searchLinks } from './search-index.js';
import { previewInfo, previewAvailable, previewOrigin } from './preview-client.js';
import { linkTint, action, dragHandle, heading, html, iconButton, outbound, quantity, siteIcon, tagChips } from './views.js';

const signatures = new WeakMap();
const retiredCards = new WeakMap();
const dates = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

function linkRow(library, collection, link) {
  const host = domain(link.url);
  return `<li class="link-card-item" data-link-id="${html(link.id)}" data-collection="${html(collection.id)}" data-link-card>
    <article class="link-card" ${linkTint(link)} aria-label="${html(link.title)}"><div class="link-card-content link-list-content">
      ${dragHandle('link', link.id, collection.id, tr("Mover {0}", link.title))}${siteIcon(link)}
      <div class="link-list-copy"><h3>${outbound(link, '', 'link-card-title', `title="${html(link.title)}"`)}${html(link.title)}</a></h3>
        <div class="gallery-list-meta"><span class="link-list-domain" title="${html(host)}">${html(host)}</span>${tagChips(library, link, collection.id)}</div></div>
      <div class="link-list-actions">${iconButton(tr("Copiar enlace de {0}", link.title), 'copy-link', link.id, 'copy', `data-collection="${html(collection.id)}"`)}
        ${outbound(link, tr("Abrir {0} en otra pestaña", link.title), 'icon-button')}${icon('arrow')}</a>
        ${iconButton(tr("Acciones de {0}", link.title), 'link-menu', link.id, 'more', `aria-haspopup="true" data-collection="${html(collection.id)}"`)}</div>
    </div></article></li>`;
}

function linkCard(library, collection, link, space) {
  const note = [link.meta?.note, link.meta?.notes, link.meta?.description]
    .find(value => typeof value === 'string' && value.trim())?.trim().slice(0, 600) || '';
  const host = domain(link.url);
  const image = previewInfo(link.url);
  const description = note || image?.description || '';
  const date = typeof link.createdAt === 'string' ? new Date(link.createdAt) : null;
  const timestamp = date && Number.isFinite(date.getTime())
    ? `<time datetime="${html(date.toISOString())}" title="${tr("Guardado el {0}", html(dates.format(date)))}">${html(dates.format(date))}</time>` : '';
  return `<li class="link-card-item" data-link-id="${html(link.id)}" data-collection="${html(collection.id)}" data-link-card>
    <article class="link-card" ${linkTint(link)} aria-label="${html(link.title)}">
      <div class="link-card-content link-card-refined">
        ${outbound(link, '', 'gallery-open', `title="${html(link.title)}"`)}
          <span class="gallery-cover" aria-hidden="true">
            ${siteIcon(link)}<span>${html(host)}</span>
            ${image?.hasImage ? `<img data-preview-url="${html(link.url)}" data-preview-version="${image.updatedAt}" alt="" loading="lazy" decoding="async">` : ''}
          </span>
          <span class="gallery-site">${siteIcon(link)}<span>${html(host)}</span></span>
          <span class="link-card-title">${html(link.title)}</span>
        </a>
        ${iconButton(tr("Acciones de {0}", link.title), 'link-menu', link.id, 'more', `aria-haspopup="true" data-collection="${html(collection.id)}"`)}
        ${description && description !== link.title ? `<p class="link-card-notes" title="${html(description)}">${html(description)}</p>` : ''}
        <div class="gallery-location-tags"><span class="gallery-location" tabindex="0" title="${html(space.name + ' / ' + collection.name)}" aria-label="${html(space.name + ' / ' + collection.name)}">${icon('folder')}<span>${html(space.name)} / ${html(collection.name)}</span></span>${tagChips(library, link, collection.id)}</div>
        <footer class="link-card-footer">${dragHandle('link', link.id, collection.id, tr("Mover {0}", link.title))}${timestamp}
          <div class="link-card-actions">${iconButton(tr("Copiar enlace de {0}", link.title), 'copy-link', link.id, 'copy', `data-collection="${html(collection.id)}"`)}
          ${outbound(link, tr("Abrir {0} en otra pestaña", link.title), 'icon-button')}${icon('arrow')}</a></div></footer>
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
  template.content.replaceChildren(uiFragment(heading(collection.name, `${quantity(items.length, tr("enlace"))}${filtered ? ` ${tr("de {0}", ordered.length)}` : ''} · ${space.name}`,
    (view === 'cards' && previewAvailable() && collection.links.some(l => !previewInfo(l.url)?.hasImage && previewOrigin(l.url))
      ? action(tr("Completar portadas"), 'preview-collection', {id:collection.id, image:'grid'}) : '') +
    action(tr("Añadir enlace"), 'quick-open', { id: collection.id, image: 'plus', style: 'primary' }) +
    (collection.id !== inboxId(space.id) ? iconButton(tr("Gestionar colección"), 'collection-menu', collection.id, 'more', 'aria-haspopup="true"') : '')) +
    `<section class="collection-detail" data-view="${view}"${filtered ? ' data-filtered' : ''} data-scope="${html(scope)}" data-collection-card="${html(collection.id)}" data-color="${Object.hasOwn(colors, collection.color) ? collection.color : 'neutral'}" aria-label="${tr("Enlaces de {0}", html(collection.name))}">
      <div class="collection-detail-toolbar" data-detail-part="toolbar">
      <label class="library-filter">${icon('search')}<input id="library-filter" type="search" aria-label="${tr("Filtrar en {0}", html(collection.name))}" placeholder="${tr("Filtrar en {0}…", html(collection.name))}" value="${html(query)}"></label>
      <div class="collection-detail-filters"><label class="detail-select">${icon('tags')}<span class="sr-only">${tr("Filtrar enlaces de esta colección por etiqueta")}</span><select id="collection-tag-filter"><option value="">${tr("Todas las etiquetas")}</option>${[...tags.values()].sort((a,b) => a.name.localeCompare(b.name, 'es')).map(tag => `<option value="${html(tag.id)}"${selected?.id === tag.id ? ' selected' : ''}>${html(tag.name)}</option>`).join('')}</select></label>
      ${action(sortModes[collection.sortMode] || sortModes.manual, 'sort-collection', { id: collection.id, image: 'sort', small: true })}
      <div class="detail-view-toggle" role="group" aria-label="${tr("Vista de enlaces")}">${['cards','list'].map(mode => `<button type="button" data-action="set-collection-view" data-id="${mode}" aria-label="${mode === 'cards' ? tr("Galería") : tr("Vista de lista")}" title="${mode === 'cards' ? tr("Galería") : tr("Lista")}" aria-pressed="${view === mode}">${icon(mode === 'cards' ? 'grid' : 'list')}</button>`).join('')}</div></div></div>
      <div data-detail-part="quick" data-quick-slot="${html(collection.id)}"></div>
      <div class="empty" data-detail-part="empty"${items.length ? ' hidden' : ''}>
        <span class="empty-icon">${icon('link')}</span><h2>${filtered ? tr("No hay coincidencias") : tr("Esta colección está lista para tus enlaces")}</h2>
        <p>${filtered ? tr("Prueba otra etiqueta o cambia la búsqueda.") : tr("Pega una dirección web para guardar el primer enlace.")}</p>
        ${filtered ? action(tr("Limpiar filtros"), 'clear-collection-filters') : action(tr("Añadir enlace"), 'quick-open', { id: collection.id, image: 'plus', style: 'primary' })}
      </div>
      <ul class="link-card-grid" data-detail-part="grid" aria-label="${tr("Enlaces guardados")}">${visible.map(link => view === 'list' ? linkRow(library, collection, link) : linkCard(library, collection, link, space)).join('')}</ul>
      <footer class="collection-detail-pagination" data-detail-part="pagination"${items.length ? '' : ' hidden'}><span>${tr("Mostrando {0} de {1}", visible.length, quantity(items.length, tr("enlace")))}</span>${items.length > limit ? action(tr("Mostrar más enlaces"), 'more-links', { small: true }) : ''}</footer>
      <p class="collection-detail-help" data-detail-part="help"${!items.length || filtered ? ' hidden' : ''}>${tr("Arrastra desde el asa para cambiar el orden. También puedes mover el enlace desde su menú.")}</p>
    </section>`));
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
