import { tr } from './i18n.js';
import { allLinks, domain, inboxId, makeSpace, newId, PERSONAL, webUrl } from './library.js';

export const MAX_PINNED = 9;
// Call inside writeLibrary so the link and capacity check share one transaction.
export function pinUrl(organization, value) {
  let raw = typeof value === 'string' ? value.trim() : '';
  if (raw && !/^[a-z][a-z\d+.-]*:/i.test(raw)) raw = `https://${raw}`;
  const valid = webUrl(raw);
  if (!valid || /\s/.test(raw)) throw Object.assign(new Error(tr("Introduce una dirección web válida.")), { display:true });
  const url = new URL(valid).href;
  const found = allLinks(organization).find(({link}) => new URL(link.url).href === url);
  if (found && pinnedEntries(organization).some(({link})=>link?.id===found.link.id)) return {id:found.link.id,alreadyPinned:true};
  if (pinnedEntries(organization).length >= MAX_PINNED) throw Object.assign(new Error(tr("Ya tienes 9 enlaces anclados. Quita uno para añadir otro.")), {display:true});
  let link=found?.link;
  if (!link) {
    let space=organization.spaces.find(s=>s.id===PERSONAL)||organization.spaces[0];
    if (!space) {space=makeSpace('Personal',PERSONAL);organization.spaces.push(space);}
    let inbox=space.collections.find(c=>c.id===inboxId(space.id));
    if (!inbox) {inbox={id:inboxId(space.id),name:tr("Sin clasificar"),links:[]};space.collections.unshift(inbox);}
    link={id:newId(),url,title:domain(url),createdAt:new Date().toISOString(),dateSource:'captured'};
    inbox.links.unshift(link);
  }
  setPinned(organization,link.id,true);
  return {id:link.id,alreadyPinned:false};
}

// Legacy link IDs remain a projection for consumers that only deal with URLs.
export function pinRefs(org) {
  if(Array.isArray(org.pinnedItems))return org.pinnedItems;
  return (Array.isArray(org.pinnedLinkIds)?org.pinnedLinkIds:[]).map(id=>({type:'link',id}));
}
export const pinKey=({type,id})=>JSON.stringify([type,id]);
export function pinnedEntries(org){
  const refs=pinRefs(org);
  if(!refs.length)return [];
  const targets=new Map(), result=[];
  const wanted=new Set(refs.filter(p=>p?.type==='link').map(p=>p.id));
  for(const space of org.spaces)for(const collection of space.collections){
    if(collection.id!==inboxId(space.id)&&collection.sourceKey!=='organum:organize-later'){
      targets.set(pinKey({type:'collection',id:collection.id}),{space,collection});
    }
    if(wanted.size)for(const link of collection.links)if(wanted.has(link.id)){
      targets.set(pinKey({type:'link',id:link.id}),{space,collection,link});
      wanted.delete(link.id);
    }
  }
  for(const ref of refs){
    if(typeof ref?.id!=='string')continue;
    const key=pinKey(ref), target=targets.get(key);
    if(!target)continue;
    targets.delete(key);
    result.push({...target,type:ref.type,id:ref.id,key});
    if(result.length===MAX_PINNED)break;
  }
  return result;
}
export function savePins(org,refs){
  const clean=pinnedEntries({...org,pinnedItems:refs}).map(({type,id})=>({type,id}));
  org.pinnedLinkIds=clean.filter(p=>p.type==='link').map(p=>p.id);
  if(clean.some(p=>p.type==='collection'))org.pinnedItems=clean;
  else delete org.pinnedItems;
}
export function cleanPins(org){
  if(org.pinnedItems || org.pinnedLinkIds)savePins(org,pinRefs(org));
}
export function setPinned(org,id,pinned,type='link'){
  const entries=pinnedEntries(org),ref={type,id},key=pinKey(ref);
  if(!pinned){savePins(org,entries.filter(p=>p.key!==key));return;}
  if(entries.some(p=>p.key===key))return;
  if(entries.length>=MAX_PINNED)throw Object.assign(new Error(org.pinnedItems?tr("Ya tienes 9 accesos. Desancla uno para continuar."):tr("Ya tienes 9 enlaces anclados. Desancla uno para continuar.")),{display:true});
  const updated=[...entries,ref];
  if(pinnedEntries({...org,pinnedItems:updated}).length!==updated.length)throw Object.assign(new Error(tr("El destino ya no está disponible.")),{display:true});
  savePins(org,updated);
}
export function reorderPin(org,id,beforeId,typed=false){
  const entries=pinnedEntries(org), key=value=>typed?value:pinKey({type:'link',id:value});
  const item=entries.find(p=>p.key===key(id));
  const before=beforeId&&entries.find(p=>p.key===key(beforeId));
  if(!item||beforeId&&!before||item===before)return;
  entries.splice(entries.indexOf(item),1);
  entries.splice(before?entries.indexOf(before):entries.length,0,item);
  savePins(org,entries);
}
