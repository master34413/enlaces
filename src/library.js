import { tr } from './i18n.js';
export const PERSONAL = 'personal';
export const backupFormat = 'enlaces';
export const inboxId = (spaceId) => `inbox:${spaceId}`;
export const newId = () => crypto.randomUUID();
export const text = (value) => typeof value === 'string' ? value.trim() : '';
export const nameKey = (value) => value.normalize('NFC').toLocaleLowerCase('es');

export function webUrl(value) {
  const raw = text(value);
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const url = new URL(raw);
    return url.hostname && !url.username && !url.password ? raw : '';
  } catch {
    return '';
  }
}

export const domain = (url) => new URL(url).hostname.replace(/^www\./, '');

export function makeCollection(name, id = newId()) {
  return { id, name, links: [], createdAt: new Date().toISOString() };
}
export function makeSpace(name, id = newId()) {
  return { id, name, collections: [makeCollection(tr("Sin clasificar"), inboxId(id))] };
}

export const emptyLibrary = () => ({ revision: 0, spaces: [makeSpace('Personal', PERSONAL)] });
export const findSpace = (library, id) => library.spaces.find((space) => space.id === id);
export const findCollection = (library, id) => {
  for (const space of library.spaces) {
    const collection = space.collections.find((item) => item.id === id);
    if (collection) return { space, collection };
  }
};

export function allLinks(library) {
  return library.spaces.flatMap((space) => space.collections.flatMap((collection) =>
    collection.links.map((link) => ({ space, collection, link }))));
}

export function matches(query, ...values) {
  const fold = (value) => value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
  const haystack = fold(values.filter((value) => typeof value === 'string').join(' '));
  return fold(query.trim()).split(/\s+/).every((term) => haystack.includes(term));
}

export function makeBackup(library) {
  return { format: backupFormat, version: 1, exportedAt: new Date().toISOString(), spaces: library.spaces };
}
