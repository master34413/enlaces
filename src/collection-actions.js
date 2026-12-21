import { tr, locale } from './i18n.js';
import { allLinks, domain, findCollection, findSpace, inboxId, makeSpace, nameKey, newId, text, webUrl } from './library.js';
import { assignTagNames } from './tags.js';
import { invalidateSearch } from './search-index.js';
import { undoCollectionOrder } from './space-order.js';

export const colors = { neutral: tr("Sin color"), violeta: tr("Violeta"), azul: tr("Azul"), turquesa: tr("Turquesa"), verde: tr("Verde"), ambar: tr("Amarillo"), naranja: tr("Naranja"), rosa: tr("Rosa") };
export const sortModes = { manual: 'Manual', newest: tr("Más recientes"), oldest: tr("Más antiguos"), title: tr("Título A–Z"), domain: tr("Dominio") };
export const fail = (message) => { throw Object.assign(new Error(message), { display: true }); };
export const findLink = (library, id) => allLinks(library).find((item) => item.link.id === id);
export function checkedName(value, siblings, id) {
  const name = text(value);
  if (!name || name.length > 120) fail(tr("Escribe un nombre de entre 1 y 120 caracteres."));
  if (siblings.some((item) => item.id !== id && nameKey(item.name) === nameKey(name))) fail(tr("Ya existe ese nombre. Escribe otro."));
  return name;
}
const alphabetic = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
export function orderedLinks(collection, limit=Infinity) {
  const mode=collection.sortMode||'manual';
  if(mode==='manual')return collection.links.slice(0,limit);
  const domains=new Map();
  function host(link){
    if(!domains.has(link))domains.set(link,domain(link.url));
    return domains.get(link);
  }
  const compare=(a,b)=>{
    if(mode==='title')return alphabetic.compare(a.title,b.title);
    if(mode==='domain')return alphabetic.compare(host(a),host(b));
    const x=Date.parse(a.createdAt),y=Date.parse(b.createdAt);
    if(!Number.isFinite(x))return Number.isFinite(y)?1:0;
    if(!Number.isFinite(y))return -1;
    return mode==='newest'?y-x:x-y;
  };
  if(limit>=collection.links.length)return [...collection.links].sort(compare);
  // Keep only the visible prefix. Equal values retain their original order.
  const best=[];
  for(const link of collection.links){
    let low=0,high=best.length;
    while(low<high){
      const middle=(low+high)>>1;
      if(compare(link,best[middle])<0)high=middle;else low=middle+1;
    }
    if(low<limit)best.splice(low,0,link);
    if(best.length>limit)domains.delete(best.pop());
    if(low>=limit)domains.delete(link);
  }
  return best;
}
function sequence(collection) { return { id: collection.id, ids: collection.links.map((link) => link.id), mode: collection.sortMode || 'manual' }; }
export function transferLink(library, id, destinationId, { beforeId, position, manual = false } = {}) {
  const from = findLink(library, id), to = findCollection(library, destinationId)?.collection;
  if (!from || !to) fail(tr("El enlace o su colección ya no están disponibles."));
  if (to.links.some((link) => link.id !== id && new URL(link.url).href === new URL(from.link.url).href)) fail(tr("Esta URL ya está en la colección de destino."));
  if (beforeId === id && to === from.collection) return null;
  if (beforeId && !to.links.some((link) => link.id === beforeId)) fail(tr("El punto de inserción cambió. Vuelve a intentarlo."));
  const collections = [...new Set([from.collection, to])];
  const before = collections.map(sequence);
  if ((position !== undefined || beforeId !== undefined) && to.sortMode && to.sortMode !== 'manual' && !manual) fail(tr("Cambia a orden Manual para elegir una posición."));
  if (position !== undefined && (!Number.isInteger(position) || position < 1 || position > to.links.length + (to === from.collection ? 0 : 1))) fail(tr("La posición está fuera de la colección."));
  from.collection.links.splice(from.collection.links.indexOf(from.link), 1);
  let index = position === undefined ? 0 : position - 1;
  if (beforeId !== undefined) {
    index = beforeId ? to.links.findIndex((link) => link.id === beforeId) : to.links.length;
    if (index < 0) fail(tr("El punto de inserción cambió. Vuelve a intentarlo."));
  }
  if (manual) to.sortMode = 'manual';
  to.links.splice(index, 0, from.link);
  invalidateSearch(library);
  return { kind: 'sequence', before, after: collections.map(sequence) };
}
export function moveCollection(library, id, spaceId, name) {
  const from = findCollection(library, id), to = findSpace(library, spaceId);
  if (!from || !to || id === inboxId(from.space.id)) fail(tr("La colección o el espacio ya no están disponibles."));
  if (from.space === to) fail(tr("Elige otro espacio."));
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
  if (!from || id === inboxId(from.space.id)) fail(tr("Sin clasificar no se puede convertir."));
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
export function quickUrl(value) {
  const raw = text(value);
  return webUrl(/^https?:\/\//i.test(raw) ? raw : /^[\w.-]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(raw) ? `https://${raw}` : '');
}

export function existingQuickLink(collection, url) {
  const href = new URL(url).href;
  return collection.links.find(link => new URL(link.url).href === href);
}

export function quickLink(library, collectionId, fields) {
  const target = findCollection(library, collectionId)?.collection;
  if (!target) fail(tr("Esta colección ya no está disponible."));
  const url = quickUrl(fields.url);
  if (!url) fail(tr("Escribe una dirección web válida, como ejemplo.com."));
  if (existingQuickLink(target, url)) fail(tr("Este enlace ya está en la colección."));
  const link = { id: newId(), url, title: text(fields.title) || domain(url), createdAt: new Date().toISOString(), dateSource: 'captured' };
  if (!text(fields.title)) link.autoTitle = true;
  assignTagNames(library, link, fields.tagNames || []);
  target.links.unshift(link);
  invalidateSearch(library);
  return { kind: 'quick-add', collectionId, id: link.id, expected: JSON.stringify(link) };
}
export function setLinkBackground(library, id, color) {
  const link = findLink(library, id)?.link;
  if (!link || !Object.hasOwn(colors, color)) fail(tr("El enlace ya no está disponible."));
  const previous = link.backgroundColor || 'neutral';
  if (color === previous) return;
  if (color === 'neutral') delete link.backgroundColor;
  else link.backgroundColor = color;
  return { kind: 'link-background', id, previous, color };
}

export function undoCollectionChange(library, change) {
  invalidateSearch(library);
  if (change.kind === 'link-background') {
    const link = findLink(library, change.id)?.link;
    if (!link || (link.backgroundColor || 'neutral') !== change.color) fail(tr("El fondo ha cambiado. No se modificó el enlace."));
    setLinkBackground(library, change.id, change.previous);
  } else if (change.kind === 'collection-sequence') {
    undoCollectionOrder(library, change);
  } else if (change.kind === 'sequence') {
    const collections = change.after.map((record) => findCollection(library, record.id)?.collection);
    if (collections.some((collection, i) => !collection || JSON.stringify(sequence(collection)) !== JSON.stringify(change.after[i]))) fail(tr("El orden cambió después. No se sobrescribirán esos cambios."));
    const links = new Map(collections.flatMap((collection) => collection.links).map((link) => [link.id, link]));
    change.before.forEach((record, i) => { collections[i].links = record.ids.map((id) => links.get(id)); collections[i].sortMode = record.mode; });
  } else if (change.kind === 'collection-move') {
    const current = findCollection(library, change.id), original = findSpace(library, change.original);
    if (!current || current.space.id !== change.destination || !original || current.collection.name !== change.nextName) fail(tr("La colección cambió después. No se puede deshacer este movimiento."));
    checkedName(change.name, original.collections);
    current.space.collections.splice(current.space.collections.indexOf(current.collection), 1);
    current.collection.name = change.name;
    original.collections.splice(change.index, 0, current.collection);
  } else if (change.kind === 'conversion') {
    const added = findSpace(library, change.addedId), original = findSpace(library, change.original);
    if (!added || !original || JSON.stringify(added) !== change.expected || findCollection(library, change.collection.id)) fail(tr("El nuevo espacio ya cambió. No se borrarán sus cambios."));
    checkedName(change.collection.name, original.collections);
    library.spaces.splice(library.spaces.indexOf(added), 1);
    original.collections.splice(change.index, 0, change.collection);
  } else if (change.kind === 'quick-add') {
    const current = findLink(library, change.id);
    if (!current || JSON.stringify(current.link) !== change.expected) fail(tr("El enlace cambió después. No se eliminarán sus cambios."));
    current.collection.links.splice(current.collection.links.indexOf(current.link), 1);
  } else fail(tr("Este cambio no se puede deshacer."));
}
