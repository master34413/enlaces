import { tr } from './i18n.js';
import { allLinks, newId, text } from './library.js';
import { invalidateSearch } from './search-index.js';
import { tagColor } from './tag-colors.js';

export const tagName = (value) => text(value).normalize('NFC').replace(/\s+/gu, ' ');
export const tagKey = (value) => tagName(value).toLocaleLowerCase('es');
export const findTag = (organization, id) => organization.tags?.find((tag) => tag.id === id);
const indexes = new WeakMap();
const catalogs = new WeakMap();
export const invalidateTags = (organization) => { indexes.delete(organization); catalogs.delete(organization); invalidateSearch(organization); };

function fail(message) { throw Object.assign(new Error(message), { display: true }); }

export function checkedTagName(value) {
  const name = tagName(value);
  if (!name) fail(tr("Escribe un nombre para la etiqueta."));
  if (Array.from(name).length > 64) fail(tr("Usa un nombre de etiqueta de hasta 64 caracteres."));
  return name;
}

export function ensureTag(organization, value, preferredId) {
  const name = checkedTagName(value);
  organization.tags ||= [];
  let tag = organization.tags.find((entry) => tagKey(entry.name) === tagKey(name));
  if (!tag) {
    const safeId = typeof preferredId === 'string' && /^[\w-]{1,120}$/.test(preferredId) &&
      !organization.tags.some((entry) => entry.id === preferredId);
    tag = { id: safeId ? preferredId : newId(), name };
    tag.color = tagColor(tag);
    organization.tags.push(tag);
    invalidateTags(organization);
  }
  return tag;
}

export function createTag(organization, value) {
  const name = checkedTagName(value);
  if (organization.tags?.some((entry) => tagKey(entry.name) === tagKey(name))) fail(tr("Ya existe una etiqueta con ese nombre."));
  return ensureTag(organization, name);
}

export function assignTagNames(organization, link, names, { merge = false } = {}) {
  const ids = names.map((value) => {
    if (value && typeof value === 'object') {
      const tag = findTag(organization, value.id);
      if (!tag) fail(tr("La etiqueta «{0}» ya no existe. Quítala del formulario o elige otra.", value.name));
      return tag.id;
    }
    return ensureTag(organization, value).id;
  });
  link.tagIds = [...new Set([...(merge ? link.tagIds || [] : []), ...ids])];
  invalidateTags(organization);
}

export function renameTag(organization, id, value) {
  const tag = findTag(organization, id);
  if (!tag) fail(tr("La etiqueta ya no existe."));
  const name = checkedTagName(value);
  if (organization.tags.some((other) => other.id !== id && tagKey(other.name) === tagKey(name))) fail(tr("Ya existe una etiqueta con ese nombre."));
  tag.color = tagColor(tag);
  tag.name = name;
  invalidateTags(organization);
}

export function removeTag(organization, id) {
  const tag = findTag(organization, id);
  if (!tag) fail(tr("La etiqueta ya no existe."));
  const links = [];
  for (const { link } of allLinks(organization)) {
    if (link.tagIds?.includes(id)) {
      links.push(link.id);
      link.tagIds = link.tagIds.filter((entry) => entry !== id);
    }
  }
  organization.tags = organization.tags.filter((entry) => entry.id !== id);
  invalidateTags(organization);
  return { tag: { ...tag }, links };
}

export function restoreTag(organization, change) {
  if (findTag(organization, change.tag.id) || organization.tags.some((tag) => tagKey(tag.name) === tagKey(change.tag.name))) {
    fail(tr("Ya hay una etiqueta con ese nombre o identificador. Renómbrala antes de deshacer."));
  }
  organization.tags.push(change.tag);
  const links = new Set(change.links);
  for (const { link } of allLinks(organization)) {
    if (links.has(link.id)) link.tagIds = [...new Set([...(link.tagIds || []), change.tag.id])];
  }
  invalidateTags(organization);
}

export function readableTagNames(value) {
  return [...new Map((Array.isArray(value) ? value : [])
    .map((entry) => tagName(typeof entry === 'string' ? entry : entry?.name))
    .filter((name) => name && Array.from(name).length <= 64)
    .map((name) => [tagKey(name), name])).values()];
}

export function upgradeOrganizationTags(organization) {
  organization.tags ||= [];
  for (const space of organization.spaces) for (const collection of space.collections) for (const link of collection.links) {
    const names = readableTagNames(link.meta?.tags);
    if (names.length) assignTagNames(organization, link, names, { merge: true });
  }
  return organization;
}

export function tagIndex(organization) {
  if (indexes.has(organization)) return indexes.get(organization);
  const tags = new Map((organization.tags || []).map((tag) => [tag.id, { ...tag, links: [] }]));
  const untagged = [];
  for (const item of allLinks(organization)) {
    let found = false;
    for (const id of new Set(item.link.tagIds || [])) {
      if (tags.has(id)) { tags.get(id).links.push(item); found = true; }
    }
    if (!found) untagged.push(item);
  }
  const index = { tags, untagged };
  indexes.set(organization, index);
  return index;
}

export function linkTags(organization, link) {
  if (!link.tagIds?.length) return [];
  // Rendering one row needs the tag catalog, not every tagged/untagged link.
  let catalog = catalogs.get(organization);
  if (!catalog) { catalog = new Map((organization.tags || []).map((tag) => [tag.id, tag])); catalogs.set(organization, catalog); }
  return link.tagIds.map((id) => catalog.get(id)).filter(Boolean);
}
