import { allLinks, domain, findCollection, findSpace, inboxId, makeSpace, nameKey, newId, text, webUrl } from './library.js';
import { assignTagNames } from './tags.js';
import { invalidateSearch } from './search-index.js';

export const colors = { neutral: 'Sin color', violeta: 'Violeta', azul: 'Azul', turquesa: 'Turquesa', verde: 'Verde', ambar: 'Ámbar', naranja: 'Naranja', rosa: 'Rosa' };
export const sortModes = { manual: 'Manual', newest: 'Más recientes', oldest: 'Más antiguos', title: 'Título A–Z', domain: 'Dominio' };
export const fail = (message) => { throw Object.assign(new Error(message), { display: true }); };
export const findLink = (library, id) => allLinks(library).find((item) => item.link.id === id);
export function checkedName(value, siblings, id) {
  const name = text(value);
  if (!name || name.length > 120) fail('Escribe un nombre de entre 1 y 120 caracteres.');
  if (siblings.some((item) => item.id !== id && nameKey(item.name) === nameKey(name))) fail('Ya existe ese nombre. Escribe otro.');
  return name;
}
const alphabetic = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
export function orderedLinks(collection) {
  const links = [...collection.links];
  const mode = collection.sortMode || 'manual';
  if (mode === 'title') links.sort((a, b) => alphabetic.compare(a.title, b.title));
  else if (mode === 'domain') {
    const domains = new Map(links.map((link) => [link, domain(link.url)]));
    links.sort((a, b) => alphabetic.compare(domains.get(a), domains.get(b)));
  }
  else if (mode === 'newest' || mode === 'oldest') links.sort((a, b) => {
    const x = Date.parse(a.createdAt), y = Date.parse(b.createdAt);
    if (!Number.isFinite(x)) return Number.isFinite(y) ? 1 : 0;
    if (!Number.isFinite(y)) return -1;
    return mode === 'newest' ? y - x : x - y;
  });
  return links;
}
function sequence(collection) { return { id: collection.id, ids: collection.links.map((link) => link.id), mode: collection.sortMode || 'manual' }; }
export function transferLink(library, id, destinationId, { beforeId, position, manual = false } = {}) {
  const from = findLink(library, id), to = findCollection(library, destinationId)?.collection;
  if (!from || !to) fail('El enlace o su colección ya no están disponibles.');
  if (to.links.some((link) => link.id !== id && new URL(link.url).href === new URL(from.link.url).href)) fail('Esta URL ya está en la colección de destino.');
  if (beforeId === id && to === from.collection) return null;
  if (beforeId && !to.links.some((link) => link.id === beforeId)) fail('El punto de inserción cambió. Vuelve a intentarlo.');
  const collections = [...new Set([from.collection, to])];
  const before = collections.map(sequence);
  if ((position !== undefined || beforeId !== undefined) && to.sortMode && to.sortMode !== 'manual' && !manual) fail('Cambia a orden Manual para elegir una posición.');
  if (position !== undefined && (!Number.isInteger(position) || position < 1 || position > to.links.length + (to === from.collection ? 0 : 1))) fail('La posición está fuera de la colección.');
  from.collection.links.splice(from.collection.links.indexOf(from.link), 1);
  let index = position === undefined ? 0 : position - 1;
  if (beforeId !== undefined) {
    index = beforeId ? to.links.findIndex((link) => link.id === beforeId) : to.links.length;
    if (index < 0) fail('El punto de inserción cambió. Vuelve a intentarlo.');
  }
  if (manual) to.sortMode = 'manual';
  to.links.splice(index, 0, from.link);
  invalidateSearch(library);
  return { kind: 'sequence', before, after: collections.map(sequence) };
}
export function moveCollection(library, id, spaceId, name) {
  const from = findCollection(library, id), to = findSpace(library, spaceId);
  if (!from || !to || id === inboxId(from.space.id)) fail('La colección o el espacio ya no están disponibles.');
  if (from.space === to) fail('Elige otro espacio.');
  const nextName = checkedName(name || from.collection.name, to.collections);
  const change = { kind: 'collection-move', id, original: from.space.id, destination: to.id, index: from.space.collections.indexOf(from.collection), name: from.collection.name, nextName };
  from.space.collections.splice(change.index, 1);
  from.collection.name = nextName;
  to.collections.push(from.collection);
  invalidateSearch(library);
  return change;
}
export function convertCollection(library, id, name) {
  const from = findCollection(library, id);
  if (!from || id === inboxId(from.space.id)) fail('Sin clasificar no se puede convertir.');
  const added = makeSpace(checkedName(name || from.collection.name, library.spaces));
  const inbox = added.collections[0];
  if (from.collection.meta) inbox.meta = structuredClone(from.collection.meta);
  Object.assign(inbox, { links: from.collection.links, color: from.collection.color || 'neutral', sortMode: from.collection.sortMode || 'manual', convertedFrom: { id, sourceKey: from.collection.sourceKey || '', spaceId: from.space.id } });
  const change = { kind: 'conversion', original: from.space.id, index: from.space.collections.indexOf(from.collection), collection: structuredClone(from.collection), addedId: added.id, expected: JSON.stringify(added) };
  from.space.collections.splice(change.index, 1);
  library.spaces.push(added);
  invalidateSearch(library);
  return change;
}
export function quickLink(library, collectionId, fields) {
  const target = findCollection(library, collectionId)?.collection;
  if (!target) fail('Esta colección ya no está disponible.');
  const raw = text(fields.url);
  const url = webUrl(/^https?:\/\//i.test(raw) ? raw : /^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(raw) ? `https://${raw}` : '');
  if (!url) fail('Introduce una dirección web válida.');
  if (target.links.some((link) => new URL(link.url).href === new URL(url).href)) fail('Esta URL ya está en la colección. Puedes abrir el enlace guardado.');
  const link = { id: newId(), url, title: text(fields.title) || domain(url), createdAt: new Date().toISOString() };
  assignTagNames(library, link, fields.tagNames || []);
  target.links.unshift(link);
  invalidateSearch(library);
  return { kind: 'quick-add', collectionId, id: link.id, expected: JSON.stringify(link) };
}
export function undoCollectionChange(library, change) {
  invalidateSearch(library);
  if (change.kind === 'sequence') {
    const collections = change.after.map((record) => findCollection(library, record.id)?.collection);
    if (collections.some((collection, i) => !collection || JSON.stringify(sequence(collection)) !== JSON.stringify(change.after[i]))) fail('El orden cambió después. No se sobrescribirán esos cambios.');
    const links = new Map(collections.flatMap((collection) => collection.links).map((link) => [link.id, link]));
    change.before.forEach((record, i) => { collections[i].links = record.ids.map((id) => links.get(id)); collections[i].sortMode = record.mode; });
  } else if (change.kind === 'collection-move') {
    const current = findCollection(library, change.id), original = findSpace(library, change.original);
    if (!current || current.space.id !== change.destination || !original || current.collection.name !== change.nextName) fail('La colección cambió después. No se puede deshacer este movimiento.');
    checkedName(change.name, original.collections);
    current.space.collections.splice(current.space.collections.indexOf(current.collection), 1);
    current.collection.name = change.name;
    original.collections.splice(change.index, 0, current.collection);
  } else if (change.kind === 'conversion') {
    const added = findSpace(library, change.addedId), original = findSpace(library, change.original);
    if (!added || !original || JSON.stringify(added) !== change.expected || findCollection(library, change.collection.id)) fail('El nuevo espacio ya cambió. No se borrarán sus cambios.');
    checkedName(change.collection.name, original.collections);
    library.spaces.splice(library.spaces.indexOf(added), 1);
    original.collections.splice(change.index, 0, change.collection);
  } else if (change.kind === 'quick-add') {
    const current = findLink(library, change.id);
    if (!current || JSON.stringify(current.link) !== change.expected) fail('El enlace cambió después. No se eliminarán sus cambios.');
    current.collection.links.splice(current.collection.links.indexOf(current.link), 1);
  } else fail('Este cambio no se puede deshacer.');
}
