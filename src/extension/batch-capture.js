import { tr } from '../i18n.js';
import { domain, findCollection, findSpace, makeCollection, newId, text, webUrl } from '../library.js';
import { findOrganization } from '../organizations.js';
import { checkedName, fail } from '../collection-actions.js';
import { invalidateSearch } from '../search-index.js';

export async function queryBatchTabs(api, windowId, normalOnly) {
  const query = normalOnly ? { windowId, pinned: false, hidden: false } : { windowId };
  const tabs = await api.tabs.query(query);
  return tabs.filter(tab => webUrl(tab.url) &&
    (!normalOnly || (!tab.pinned && !tab.hidden && tab.windowId === windowId)))
    .sort((a, b) => a.index - b.index);
}

export function validateBatchCommand(value) {
  if (!value || typeof value.requestId !== 'string' || !/^[\w-]{8,100}$/.test(value.requestId) ||
      typeof value.organizationId !== 'string' || typeof value.spaceId !== 'string' ||
      !['existing', 'new'].includes(value.destination?.kind) || !Array.isArray(value.pages) || !value.pages.length) {
    fail(tr("La solicitud no es válida. Vuelve a elegir las pestañas."));
  }
  return {
    requestId: value.requestId, organizationId: value.organizationId, spaceId: value.spaceId,
    destination: value.destination.kind === 'new'
      ? { kind: 'new', name: text(value.destination.name) }
      : { kind: 'existing', collectionId: text(value.destination.collectionId) },
    pages: value.pages.map(page => ({ url: text(page?.url), title: text(page?.title).slice(0, 1000) })),
  };
}

export function batchURLSet(organization, collectionId) {
  const existing = new Set();
  for (const link of (organization && collectionId && findCollection(organization, collectionId)?.collection.links) || []) {
    if (webUrl(link.url)) existing.add(new URL(link.url).href);
  }
  return existing;
}

export function prepareBatch(organization, pages, existing = new Set()) {
  const seen = new Set(), accepted = [];
  let skippedInvalid = 0, skippedRepeated = 0, skippedExisting = 0;
  for (const page of pages) {
    if (!webUrl(page?.url)) { skippedInvalid++; continue; }
    const url = new URL(page.url).href;
    if (seen.has(url)) { skippedRepeated++; continue; }
    seen.add(url);
    if (existing.has(url)) { skippedExisting++; continue; }
    accepted.push({ url, title: text(page.title).slice(0, 1000) || domain(url) });
  }
  return { accepted, skippedInvalid, skippedRepeated, skippedExisting };
}

export function captureBatch(workspace, input) {
  const command = validateBatchCommand(input);
  const org = findOrganization(workspace, command.organizationId), space = org && findSpace(org, command.spaceId);
  if (!space) fail(tr("El espacio ya no existe. Elige otro destino."));
  let collection, name;
  if (command.destination.kind === 'existing') {
    const found = findCollection(org, command.destination.collectionId);
    if (!found || found.space.id !== space.id) fail(tr("La colección ya no está en este espacio. Elige otra."));
    collection = found.collection;
  } else name = checkedName(command.destination.name, space.collections);
  const { accepted, ...counts } = prepareBatch(org, command.pages, batchURLSet(org, collection?.id));
  if (!accepted.length) fail(tr("No hay enlaces nuevos para guardar en esta colección. Elige otras pestañas o cambia de colección."));
  const createdAt = new Date().toISOString();
  const links = accepted.map(page => ({ ...page, id: newId(), createdAt, dateSource: 'captured' }));
  if (!collection) { collection = makeCollection(name); space.collections.push(collection); }
  collection.links.push(...links);
  invalidateSearch(org);
  return { requestId: command.requestId, organizationId: org.id, spaceId: space.id, collectionId: collection.id,
    collectionName: collection.name, insertedIds: links.map(link => link.id), ...counts };
}
