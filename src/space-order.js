import { tr, locale } from './i18n.js';
import { findCollection, findSpace, inboxId } from './library.js';

export const spaceSortModes = Object.freeze({
  manual: 'Manual', 'name-asc': tr("Nombre: A–Z"), 'name-desc': tr("Nombre: Z–A"),
  'created-desc': tr("Creación: recientes primero"), 'created-asc': tr("Creación: antiguas primero"),
  'count-desc': tr("Enlaces: más primero"), 'count-asc': tr("Enlaces: menos primero"),
});
const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
const fail = message => { throw Object.assign(new Error(message), { display: true }); };
export const isDatedSort = mode => mode === 'created-asc' || mode === 'created-desc';
export function collectionDate(value) {
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)||!/(Z|[+-]\d\d:\d\d)$/i.test(value)||!Number.isFinite(Date.parse(value)))return null;
  const [year,month,day]=value.slice(0,10).split('-').map(Number),calendar=new Date(0);
  calendar.setUTCFullYear(year,month-1,day);calendar.setUTCHours(0,0,0,0);
  if(calendar.getUTCFullYear()!==year||calendar.getUTCMonth()!==month-1||calendar.getUTCDate()!==day)return null;
  return new Date(value).toISOString();
}
export const sortableCollections = space => space.collections.filter(c => c.id !== inboxId(space.id) && c.sourceKey !== 'organum:organize-later');
export const hasCollectionDates = space => sortableCollections(space).some(c => collectionDate(c.createdAt));
export function spaceSortMode(space) {
  const mode = Object.hasOwn(spaceSortModes, space.collectionSort) ? space.collectionSort : 'manual';
  return isDatedSort(mode) && !hasCollectionDates(space) ? 'manual' : mode;
}
export function orderedCollections(space) {
  const mode = spaceSortMode(space);
  const records = sortableCollections(space).map((collection, index) => ({ collection, index, date: isDatedSort(mode) ? Date.parse(collectionDate(collection.createdAt)) : NaN }));
  if (mode !== 'manual') records.sort((a, b) => {
    let difference = 0;
    if (mode.startsWith('name-')) difference = collator.compare(a.collection.name, b.collection.name) * (mode === 'name-desc' ? -1 : 1);
    else if (mode.startsWith('count-')) difference = (a.collection.links.length - b.collection.links.length) * (mode === 'count-desc' ? -1 : 1);
    else {
      const x = Number.isFinite(a.date), y = Number.isFinite(b.date);
      if (x !== y) return x ? -1 : 1;
      if (x) difference = (a.date - b.date) * (mode === 'created-desc' ? -1 : 1);
    }
    return difference || a.index - b.index;
  });
  const inbox = space.collections.find(c => c.id === inboxId(space.id) && c.links.length);
  return [...(inbox ? [inbox] : []), ...records.map(r => r.collection)];
}
export function setSpaceSort(space, mode) {
  if (!Object.hasOwn(spaceSortModes, mode)) fail(tr("Elige un orden de colecciones válido."));
  if (isDatedSort(mode) && !hasCollectionDates(space)) fail(tr("Sin fechas de creación. Puedes ordenar por nombre, enlaces o Manual."));
  space.collectionSort = mode;
}
export function normalizeSpaceOrders(workspace) {
  const changed = [];
  for (const org of workspace.organizations) for (const space of org.spaces) {
    if (isDatedSort(space.collectionSort) && !hasCollectionDates(space)) { space.collectionSort = 'manual'; changed.push(space.name); }
  }
  return changed;
}
const sequence = space => space.collections.map(c => c.id);
export function reorderCollection(library, id, { spaceId, beforeId, position } = {}) {
  const found = findCollection(library, id), space = found?.space;
  if (!space || (spaceId && spaceId !== space.id) || !sortableCollections(space).includes(found.collection)) fail(tr("La colección o su espacio ya no están disponibles."));
  if (spaceSortMode(space) !== 'manual') fail(tr("Selecciona Manual en Ordenar colecciones para elegir una posición."));
  const eligible = sortableCollections(space), oldIndex = eligible.indexOf(found.collection);
  let index;
  if (position !== undefined) {
    if (!Number.isInteger(position) || position < 1 || position > eligible.length) fail(tr("Elige una posición entre 1 y {0}.", eligible.length));
    index = position - 1;
  } else {
    if (beforeId === id) return null;
    const remaining = eligible.filter(c => c.id !== id);
    index = beforeId ? remaining.findIndex(c => c.id === beforeId) : remaining.length;
    if (index < 0) fail(tr("El punto de inserción cambió. Vuelve a intentarlo."));
  }
  if (index === oldIndex) return null;
  const before = sequence(space), remaining = eligible.filter(c => c.id !== id);
  remaining.splice(index, 0, found.collection);
  let at = 0;
  // System collections stay anchored; only user collections exchange slots.
  const ids = new Set(eligible.map(c => c.id));
  space.collections = space.collections.map(c => ids.has(c.id) ? remaining[at++] : c);
  return { kind: 'collection-sequence', spaceId: space.id, before, after: sequence(space) };
}
export function undoCollectionOrder(library, change) {
  const space = findSpace(library, change.spaceId);
  if (!space || spaceSortMode(space) !== 'manual' || JSON.stringify(sequence(space)) !== JSON.stringify(change.after)) fail(tr("Las colecciones cambiaron después. No se sobrescribirán esos cambios."));
  const byId = new Map(space.collections.map(c => [c.id, c]));
  space.collections = change.before.map(id => byId.get(id));
}
