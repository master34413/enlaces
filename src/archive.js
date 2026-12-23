import {allLinks,findCollection,findSpace,inboxId,newId,nameKey,webUrl} from './library.js';
import {pinRefs,savePins} from './pinned-links.js';
import {isLater} from './organize-later.js';
import {tr} from './i18n.js';
const fail=()=>{throw Object.assign(new Error(tr('El destino cambió. Vuelve a elegirlo.')),{display:true})};
export function archiveItem(org,type,id){
  const found=type==='link'?allLinks(org).find(item=>item.link.id===id):findCollection(org,id);
  if(!found)fail();
  const {space,collection,link}=found;
  if(!link&&(isLater(collection)||collection.id===inboxId(space.id)))fail();
  const parent=link?collection.links:space.collections;
  const item=link||collection;
  const ids=new Set(link?[link.id]:[id,...collection.links.map(l=>l.id)]);
  const pins=pinRefs(org);
  const entry={key:newId(),type,item,position:parent.indexOf(item),spaceId:space.id,spaceName:space.name,
    collectionId:collection.id,collectionName:collection.name,at:new Date().toISOString()};
  parent.splice(entry.position,1);
  (org.archive??=[]).unshift(entry);
  if(pins.some(p=>ids.has(p.id)))savePins(org,pins.filter(p=>!ids.has(p.id)));
  return {kind:'archive',orgId:org.id,key:entry.key,pins,after:pinRefs(org)};
}
export function restoreItem(org,key,destination){
  const entry=org.archive?.find(e=>e.key===key);
  if(!entry)fail();
  const {type,item,position,collectionId,spaceId}=entry;
  const link=type==='link';
  const parent=link?findCollection(org,destination||collectionId)?.collection.links:findSpace(org,destination||spaceId)?.collections;
  if(!parent)fail();
  if(link&&parent.some(l=>l.url===item.url))throw Object.assign(new Error(tr('El enlace ya existe. Elige otra colección.')),{display:true});
  if(!link){
    const base=item.name;let i=2;
    while(parent.some(c=>nameKey(c.name)===nameKey(item.name)))item.name=base+' ('+(i++)+')';
  }
  const used=new Set(allLinks(org).map(l=>l.link.id));
  for(const l of link?[item]:item.links){
    if(used.has(l.id))l.id=newId();
    used.add(l.id);
    if(l.tagIds)l.tagIds=l.tagIds.filter(id=>org.tags?.some(t=>t.id===id));
  }
  if(!link&&findCollection(org,item.id))item.id=newId();
  parent.splice(destination?parent.length:position,0,item);
  org.archive=org.archive.filter(e=>e.key!==key);
}
export function importArchive(org,contents){
  if(!Array.isArray(contents.archive))return 0;
  const known=new Set(org.archive?.map(e=>e.key));
  const tagMap=new Map(contents.tags.map(t=>[t.id,org.tags.find(o=>nameKey(o.name)===nameKey(t.name))?.id]));
  const clean=l=>{
    if(!webUrl(l?.url)||typeof l.title!=='string')fail();
    return {id:newId(),url:webUrl(l.url),title:l.title,createdAt:typeof l.createdAt==='string'?l.createdAt:'',
      tagIds:Array.isArray(l.tagIds)?l.tagIds.map(id=>tagMap.get(id)).filter(Boolean):[],
      ...(typeof l.backgroundColor==='string'&&/^[a-z-]+$/.test(l.backgroundColor)?{backgroundColor:l.backgroundColor}:{})};
  };
  let count=0;
  for(const e of contents.archive){
    if(!e||!['link','collection'].includes(e.type)||!['key','spaceName','collectionName','at'].every(k=>typeof e[k]==='string')||!Number.isFinite(Date.parse(e.at)))fail();
    if(known.has(e.key))continue;
    const space=org.spaces.find(s=>s.name===e.spaceName);
    const col=space?.collections.find(c=>c.name===e.collectionName);
    if(e.type==='collection'&&!Array.isArray(e.item?.links))fail();
    const item=e.type==='link'?clean(e.item):{id:newId(),name:e.collectionName,links:e.item.links.map(clean),createdAt:typeof e.item.createdAt==='string'?e.item.createdAt:e.at,
      ...(typeof e.item.color==='string'&&/^[a-z-]+$/.test(e.item.color)?{color:e.item.color}:{})};
    (org.archive??=[]).push({key:e.key,type:e.type,spaceName:e.spaceName,spaceId:space?.id,collectionName:e.collectionName,
      collectionId:col?.id,item,at:e.at,position:Number.isSafeInteger(e.position)?e.position:0});
    known.add(e.key);count++;
  }
  return count;
}
