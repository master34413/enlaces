import { tr } from './i18n.js';
import {pinRefs,savePins} from './pinned-links.js';
import { allLinks, findCollection, makeCollection, makeSpace, PERSONAL } from './library.js';
import { findOrganization } from './organizations.js';
import { assignTagNames, invalidateTags, linkTags } from './tags.js';

export const captureInboxSource = 'organum:organize-later';
export const isLater = collection => collection?.sourceKey === captureInboxSource;
export function captureInbox(organization) {
  for (const space of organization.spaces) {
    const collection = space.collections.find(isLater);
    if (collection) return { space, collection };
  }
  return { space: organization.spaces.find(space => space.id === PERSONAL) || organization.spaces[0], collection: undefined };
}
export function ensureCaptureInbox(organization) {
  const found = captureInbox(organization);
  if (!found.space) { found.space = makeSpace('Personal', PERSONAL); organization.spaces.push(found.space); }
  if (!found.collection) {
    found.collection = { ...makeCollection(tr("Organizar después")), sourceKey: captureInboxSource };
    found.space.collections.unshift(found.collection);
  }
  return found;
}
const fail = message => { throw Object.assign(new Error(message), {display:true}); };
const snapshot = (org, col) => ({organizationId:org.id,collectionId:col.id,links:structuredClone(col.links)});

// Run inside writeLibrary: validation precedes mutation and IDB commits the whole batch.
export function movePending(workspace, organizationId, ids, destination) {
  const source = findOrganization(workspace, organizationId), from = source && captureInbox(source).collection;
  const target = findOrganization(workspace, destination.organizationId);
  const to = target && findCollection(target, destination.collectionId)?.collection;
  if (!from || !to || isLater(to)) fail(tr("Elige una colección de destino disponible fuera de Organizar después."));
  const unique = [...new Set(ids)], picked=new Set(unique);
  if (!unique.length) fail(tr("Selecciona al menos un enlace."));
  const catalog = new Map(from.links.map(link => [link.id, link]));
  const links = unique.map(id => catalog.get(id));
  if (links.some(link => !link)) fail(tr("La selección cambió. Revisa los enlaces que siguen pendientes."));
  const urls = new Set(to.links.map(link => new URL(link.url).href));
  const occupied = new Set(target === source ? [] : allLinks(target).map(({link}) => link.id));
  for (const link of links) {
    const url = new URL(link.url).href;
    if (urls.has(url)) fail(tr("«{0}» ya existe en {1}. No se movió ningún enlace.", link.title, to.name));
    if (occupied.has(link.id)) fail(tr("El identificador de un enlace ya existe en esa organización. No se movió ningún enlace."));
    urls.add(url);
  }
  const organizations = [...new Set([source, target])];
  const before = [snapshot(source,from),snapshot(target,to)];
  const pinsBefore = organizations.map(org=>({id:org.id,ids:pinRefs(org)}));
  const names = new Map(links.map(link=>[link.id,linkTags(source,link).map(tag=>tag.name)]));
  from.links = from.links.filter(link => !picked.has(link.id));
  if(source!==target){
    for(const link of links)assignTagNames(target,link,names.get(link.id));
    if(source.pinnedLinkIds)savePins(source,pinRefs(source).filter(p=>p.type!=='link'||!picked.has(p.id)));
  }
  to.links.unshift(...links);
  organizations.forEach(invalidateTags);
  return {kind:'pending-batch',before,after:[snapshot(source,from),snapshot(target,to)],pinsBefore,
    pinsAfter:organizations.map(org=>({id:org.id,ids:pinRefs(org)})),count:links.length};
}
export function undoPending(workspace, change) {
  const locate = record => {
    const org=findOrganization(workspace,record.organizationId);
    return org && findCollection(org,record.collectionId)?.collection;
  };
  for(const expected of change.after){
    const col=locate(expected);
    if(!col || JSON.stringify(col.links)!==JSON.stringify(expected.links))fail(tr("Los enlaces cambiaron después. No se sobrescribirán esos cambios."));
  }
  for(const expected of change.pinsAfter){
    const org=findOrganization(workspace,expected.id);
    if(!org || JSON.stringify(pinRefs(org))!==JSON.stringify(expected.ids))fail(tr("Los anclados cambiaron después. Revisa su estado antes de mover otra vez."));
  }
  for(const record of change.before)locate(record).links=structuredClone(record.links);
  for(const record of change.pinsBefore){const org=findOrganization(workspace,record.id);savePins(org,record.ids);invalidateTags(org);}
}
