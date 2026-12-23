import { tr } from './i18n.js';
import { exportWorkspace, makeOrganization } from './organizations.js';
import { makeCollection, makeSpace, nameKey, newId } from './library.js';
import { planWorkspaceImport } from './imports.js';

export function branches(data) {
  return data.organizations || [{name:data.kind, contents:data}];
}

// Only send names, paths and counts to the picker, never all the link records.
export function catalog(data) {
  return branches(data).map((org,i) => ({
    id:org.id, name:org.name, key:String(i),
    children:(org.contents || org).spaces.map((space,j) => ({
      id:space.id, name:space.name, key:i+'/'+j,
      children:space.collections.map((c,k) => ({
        id:c.id, name:c.name, key:i+'/'+j+'/'+k, count:c.links.length
      }))
    }))
  }));
}

function subset(source, i, keys) {
  if (!keys || keys.has(String(i))) return source;
  const parents=new Set([...keys].map(k=>k.split('/').slice(0,2).join('/')));
  const chosen = k => parents.has(k);
  const spaces = source.spaces.flatMap((s,j) => {
    const path=i+'/'+j;
    if (!chosen(path)) return [];
    return [{...s, collections:s.collections.filter((c,k)=>keys.has(path)||keys.has(path+'/'+k))}];
  });
  if (!spaces.length) return null;
  const links=new Set(), collections=new Set(), tags=new Set(), names=new Set();
  for(const s of spaces) for(const c of s.collections){
    collections.add(c.id);
    for(const l of c.links){
      links.add(l.id);
      l.tagIds?.forEach(id=>tags.add(id));
      l.tagNames?.forEach(n=>names.add(n));
    }
  }
  return {...source,archive:undefined,spaces,tags:(source.tags||[]).filter(t=>tags.has(t.id)||names.has(t.name)),
    pinnedLinkIds:source.pinnedLinkIds?.filter(id=>links.has(id)),
    pinnedItems:source.pinnedItems?.filter(p=>(p.type==='collection'?collections:links).has(p.id)),
    warnings:source.warnings?.filter(o=>!o.branch || keys.has(i+'/'+o.branch[0]) || keys.has(i+'/'+o.branch.join('/'))),
    omitted:source.omitted?.filter(o=>!o.branch || keys.has(i+'/'+o.branch[0]) || keys.has(i+'/'+o.branch.join('/')))};
}

export function selectionBackup(workspace, keys) {
  const organizations=workspace.organizations.map((o,i)=>subset(o,i,keys)).filter(Boolean);
  if (!organizations.length) throw new Error(tr("Selecciona al menos una organización, espacio o colección."));
  return exportWorkspace({organizations});
}

function target(items, id, name, create) {
  if (id !== '+') {
    const item=items.find(x=>x.id===id);
    if(!item) throw new Error(tr("El destino cambió. Vuelve a elegirlo."));
    return item;
  }
  const label=name?.trim();
  if(!label || label.length>120) throw new Error(tr("Escribe un nombre de entre 1 y 120 caracteres."));
  if(items.some(x=>nameKey(x.name)===nameKey(label))) throw new Error(tr("Ese nombre ya existe. Elige el destino existente o cambia el nombre."));
  const item=create(label);
  items.push(item);
  return item;
}

export function prepareImport(workspace, data, options) {
  const {keys,level,ids,names}=options;
  const sources=branches(data).map((org,i)=>({...org,contents:subset(org.contents,i,keys)})).filter(o=>o.contents);
  if(!sources.length) throw new Error(tr("Selecciona contenido para importar."));
  if(level==='original' && data.organizations) return planWorkspaceImport(workspace,{organizations:sources});
  const next={...workspace,organizations:[...workspace.organizations]};
  const original=target(next.organizations,ids[0],names[0],makeOrganization);
  const org={...original,spaces:[...original.spaces]};
  next.organizations[next.organizations.indexOf(original)]=org;
  let space, collection;
  if(level!=='organization'){
    const s=target(org.spaces,ids[1],names[1],makeSpace);
    space={...s,collections:[...s.collections]};
    org.spaces[org.spaces.indexOf(s)]=space;
    if(level==='collection') collection=target(space.collections,ids[2],names[2],makeCollection);
  }
  const flat=key=>sources.flatMap(o=>o.contents[key]||[]);
  let contents={own:true,direct:true,omitted:flat('omitted'),warnings:flat('warnings'),tags:flat('tags'),spaces:[]};
  if(!space && !data.organizations) contents=sources[0].contents;
  else {
    const groups=[];
    for(const source of sources) for(const s of source.contents.spaces){
      const makeKey=id=>JSON.stringify(['transfer',source.id||data.kind,s.id||s.name,id]);
      const mapped=s.collections.map(c=>({
        ...c,id:newId(),sourceKey:makeKey(c.id||c.name),convertedFrom:undefined,
        links:c.links.map(l=>({...l,origin:undefined}))
      }));
      if(space) groups.push(...mapped);
      else contents.spaces.push({name:s.name,id:newId(),folderColor:s.folderColor,sourceKey:makeKey(null),collections:mapped});
    }
    if(space) contents.spaces=[{id:space.id,name:space.name,collections:collection?
      [{id:collection.id,name:collection.name,links:groups.flatMap(g=>g.links)}]:groups}];
  }
  const plan=planWorkspaceImport(next,contents,org.id);
  if(ids[0]==='+')plan.total.organizations++;
  if(space && ids[1]==='+')plan.total.spaces++;
  if(collection && ids[2]==='+')plan.total.collections++;
  plan.destination={orgId:org.id,kind:collection?'collection':space?'space':'all',id:collection?.id||space?.id,
    label:[org.name,space?.name,collection?.name].filter(Boolean).join(' / ')};
  return plan;
}
