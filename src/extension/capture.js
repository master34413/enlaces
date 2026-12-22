import { tr } from '../i18n.js';
import { checkedName, colors, fail, quickLink, transferLink, undoCollectionChange } from '../collection-actions.js';
import { findOrganization } from '../organizations.js';
import { makeCollection, allLinks, findCollection, webUrl } from '../library.js';
import { assignTagNames, linkTags } from '../tags.js';
import { captureInbox, ensureCaptureInbox } from '../organize-later.js';
export { captureInbox, captureInboxSource } from '../organize-later.js';

// sourceKey already survives Organum backup export/import and collection moves.
export function captureLocations(organization, url) {
  if (!organization || !webUrl(url)) return [];
  const href = new URL(url).href;
  return allLinks(organization).filter(item => webUrl(item.link.url) && new URL(item.link.url).href === href);
}
function rejectDuplicate(organization, target, url, exceptId) {
  const href = new URL(url).href;
  const found = target?.collection?.links.find(link => link.id !== exceptId && webUrl(link.url) && new URL(link.url).href === href);
  if (found) throw Object.assign(new Error(tr("Este enlace ya está guardado en {0}.", target.collection.name)), {
    display: true, existingDestination: { organizationId: organization.id, collectionId: target.collection.id },
  });
}

export function capturePage(workspace, { organizationId, collectionId, url, title, tagNames = [], quickSave = false, create, spaceId }) {
  const organization = findOrganization(workspace, organizationId);
  if (create && organization) {
    const space=organization.spaces.find(s=>s.id===create.spaceId);
    if(!space || !Object.hasOwn(colors,create.color) || quickSave || collectionId) fail(tr('El destino ya no existe. Elige otra organización o colección.'));
    const collection=makeCollection(checkedName(create.name,space.collections));
    collection.color=create.color;
    space.collections.push(collection);
    collectionId=collection.id;
  }
  if (!organization || (!quickSave && !findCollection(organization, collectionId))) {
    throw Object.assign(new Error(tr("El destino ya no existe. Elige otra organización o colección.")), { display: true });
  }
  if (!webUrl(url)) throw Object.assign(new Error(tr("Solo se pueden guardar páginas y enlaces http o https.")), { display: true });
  rejectDuplicate(organization, quickSave ? captureInbox(organization) : findCollection(organization, collectionId), url);
  const target = quickSave ? ensureCaptureInbox(organization) : findCollection(organization, collectionId);
  if(spaceId && target.space.id!==spaceId) fail(tr('El destino ya no existe. Elige otra organización o colección.'));
  const result = quickLink(organization, target.collection.id, { url, title, tagNames });
  return { ...result, organizationId, spaceId: target.space.id };
}

export function organizeCapturedLink(workspace, saved, { organizationId, collectionId, tagNames, quickSave = false }) {
  const source = findOrganization(workspace, saved.organizationId);
  const from = source && allLinks(source).find(item => item.link.id === saved.id);
  const organization = findOrganization(workspace, organizationId);
  if (!from || !organization || (!quickSave && !findCollection(organization, collectionId))) fail(tr("El enlace o su destino ya no están disponibles."));
  if (quickSave) rejectDuplicate(organization, captureInbox(organization), from.link.url, source === organization ? from.link.id : undefined);
  const existing = !quickSave && findCollection(organization, collectionId).collection.links.find(link => link !== from.link && new URL(link.url).href === new URL(from.link.url).href);
  if (existing) fail(tr("Esta URL ya está en la colección de destino."));
  if (source !== organization && allLinks(organization).some(item => item.link.id === from.link.id)) fail(tr("El identificador del enlace ya existe en esa organización. Elige otro destino."));
  const names = tagNames ?? linkTags(source, from.link).map(tag => tag.name);
  const target = quickSave ? ensureCaptureInbox(organization) : findCollection(organization, collectionId);
  if (source === organization) transferLink(source, from.link.id, target.collection.id);
  else { from.collection.links.splice(from.collection.links.indexOf(from.link), 1); target.collection.links.unshift(from.link); }
  assignTagNames(organization, from.link, names);
  return { id: from.link.id, organizationId, spaceId: target.space.id, collectionId: target.collection.id };
}

// Revalidate identity and location inside the storage transaction, not only in the popup.
export function moveExistingCapture(workspace, { organizationId, sourceCollectionId, linkId, url, collectionId, quickSave = false }) {
  const org = findOrganization(workspace, organizationId);
  const source = org && findCollection(org, sourceCollectionId);
  const link = source?.collection.links.find(item => item.id === linkId);
  if (!link || !webUrl(url) || new URL(link.url).href !== new URL(url).href) fail(tr("El enlace cambió de ubicación. Vuelve a elegir desde dónde moverlo."));
  const destination = quickSave ? captureInbox(org) : findCollection(org, collectionId);
  if (!quickSave && !destination) fail(tr("El destino ya no existe. Elige otra colección."));
  if (destination?.collection?.id === sourceCollectionId) fail(tr("El enlace ya está en esta colección. Elige otra."));
  rejectDuplicate(org, destination, link.url);
  const target = quickSave ? ensureCaptureInbox(org) : destination;
  const change = transferLink(org, linkId, target.collection.id);
  return { id: link.id, url: link.url, title: link.title, organizationId: org.id,
    spaceId: target.space.id, collectionId: target.collection.id,
    undo: { organizationId: org.id, change, sourceCollectionId, linkId },
    sourceName: source.collection.name, destinationName: target.collection.name };
}

export function undoCaptureMove(workspace, receipt) {
  const org = findOrganization(workspace, receipt.organizationId);
  if (!org || !receipt.change) fail(tr("No se puede deshacer. Abre la biblioteca para revisar la ubicación del enlace."));
  undoCollectionChange(org, receipt.change);
  const source = findCollection(org, receipt.sourceCollectionId);
  const link = source.collection.links.find(item => item.id === receipt.linkId);
  return { id: link.id, url: link.url, title: link.title, organizationId: org.id,
    spaceId: source.space.id, collectionId: source.collection.id };
}
