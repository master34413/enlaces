import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import { html as h } from './views.js';
import { icon } from './icons.js';
import { catalog } from './backup-selection.js';
import { isLater } from './organize-later.js';
import { organizationRoute } from './organizations.js';

const button=(key,label,primary=false)=>`<button class="button ${primary?'primary':''}" data-step="${key}">${h(label)}</button>`;
const note=message=>`<p class="transfer-note">${h(message)}</p>`;
const count=n=>new Intl.NumberFormat(locale).format(n)+(n===1?` ${tr("enlace")}`:` ${tr("enlaces")}`);
const leaves=n=>n.children?.length?n.children.flatMap(leaves):[n];
const choice=(key,name,description,on)=>`<label class="transfer-choice"><input type="radio" name="scope" value="${key}" ${on?'checked':''}><span><strong>${h(name)}</strong>${note(description)}</span></label>`;

export function transfer({workspace,active,file,context,updated,navigate}){
  const panel=document.createElement('dialog');
  panel.className='transfer';
  panel.setAttribute('aria-labelledby','transfer-title');
  document.body.append(panel);
  const worker=new Worker(new URL('./backup-worker.js',import.meta.url),{type:'module'});
  const exporting=!file, revision=workspace.revision, selected=new Set(), expanded=new Set();
  let tree,bulk,plan,level='organization',mode=exporting?'current':'all',busy=false,stage,filter='',page=0;
  const ids=[active],names=[];
  const render=(title,content,actions='')=>{
    panel.replaceChildren(uiFragment(`<header>${icon(exporting?'download':'upload')}<h2 id="transfer-title" tabindex="-1">${h(title)}</h2>${busy?'':button('close',tr("Cerrar"))}</header>
      <section>${content}<p class="error" role="alert" hidden></p></section>
      ${actions?'<footer>'+actions+'</footer>':''}`));
    if(!panel.open)panel.showModal();
    panel.querySelector('h2').focus();
  };
  const error=message=>{
    const p=panel.querySelector('.error');p.hidden=false;p.textContent=message;p.scrollIntoView({block:'nearest'});
  };
  const all=()=>tree.flatMap(leaves);
  function initialize(){
    const org=tree.find(n=>n.id===active);
    const origin=context && org?.children.flatMap(s=>[s,...s.children]).find(n=>n.id===context);
    if(exporting && !(origin||org))throw new Error(tr("El origen ya no existe."));
    if(exporting && context && !origin)throw new Error(tr("El origen ya no existe."));
    if(origin){mode='custom';leaves(origin).forEach(n=>selected.add(n.key));expanded.add(origin.key.split('/').slice(0,2).join('/'));}
    expanded.add(org?.key||'0');
    if(bulk)level='original';
    picker();
  }
  function picker(){
    stage='pick';
    const org=tree.find(n=>n.id===active);
    const opts=exporting?choice('current',org.name,`${tr("Solo esta organización ·")} `+count(leaves(org).reduce((n,x)=>n+(x.count||0),0)),mode==='current'):note(file.name);
    render(exporting?tr("Exportar JSON"):tr("Importar JSON"),opts+
      choice('custom',tr("Elegir contenido"),tr("Selecciona organizaciones, espacios o colecciones."),mode==='custom')+
      choice('all',exporting?tr("Toda la biblioteca"):tr("Todo el archivo"),exporting?tr("Incluye todas las organizaciones de este navegador."):tr("Conserva la selección completa."),mode==='all')+
      (mode==='custom'?`<input type="search" aria-label="${tr("Buscar por nombre")}" placeholder="${tr("Buscar por nombre")}" value="`+h(filter)+'"><div class="transfer-tree"></div>':'')+
      '<strong role="status"></strong>'+note(exporting?tr("El archivo incluye notas y etiquetas. Revísalo antes de compartirlo."):tr("No se guardará nada hasta que confirmes.")),
      button('close',tr("Cancelar"))+button('next',exporting?tr("Descargar JSON"):tr("Elegir destino"),true));
    draw();
  }
  const selectedKeys=()=>mode==='all'?null:mode==='current'?new Set([tree.find(n=>n.id===active).key]):selected;
  function draw(){
    const keys=selectedKeys();
    const chosen=all().filter(n=>!keys||keys.has(n.key)||keys.has(n.key.split('/')[0]));
    panel.querySelector('[role=status]').textContent=count(chosen.reduce((sum,n)=>sum+(n.count||0),0))+' · '+chosen.length+(chosen.length===1?` ${tr("elemento seleccionado")}`:` ${tr("elementos seleccionados")}`);
    const target=panel.querySelector('.transfer-tree');
    if(!target)return;
    const visible=[],needle=filter.toLowerCase().trim();
    function visit(n,path){
      const match=!needle||n.name.toLowerCase().includes(needle);
      if(match)visible.push({n,path});
      if(needle||expanded.has(n.key))n.children?.forEach(c=>visit(c,[...path,n.name]));
    }
    tree.forEach(n=>visit(n,[]));
    target.replaceChildren(uiFragment(visible.slice(page*80,page*80+80).map(({n,path})=>{
      const children=leaves(n),num=children.filter(c=>selected.has(c.key)).length;
      const fold=n.children?.length&&!needle?`<button data-fold="${n.key}" aria-expanded="${expanded.has(n.key)}" aria-label="${tr("Desplegar {0}", h(n.name))}">${icon(expanded.has(n.key)?'down':'chevron')}</button>`:'';
      return `<div style="padding-inline-start:${needle?0:path.length*15}px">${fold}<label><input type="checkbox" data-node="${n.key}" ${num===children.length?'checked':num?'data-mixed':''}>${icon(['layers','folderOpen','folder'][path.length])}<span>${h(needle?[...path,n.name].join(' / '):n.name)}</span><small>${children.reduce((a,b)=>a+(b.count||0),0)}</small></label></div>`;
    }).join('')+(visible.length?'':note(tr("No hay coincidencias.")))+(page?button('prev',tr("Anterior")):'')+(visible.length>(page+1)*80?button('more',tr("Siguiente")):'')));
    target.querySelectorAll('[data-mixed]').forEach(el=>el.indeterminate=true);
  }
  function destination(){
    stage='destination';
    const levels=bulk?['original','organization','space','collection']:['organization','space','collection'];
    const labels={original:tr("Conservar las organizaciones del archivo"),organization:tr("Organización"),space:tr("Espacio"),collection:tr("Colección")};
    const desc={original:tr("Combina las organizaciones por identificador y crea las que falten."),organization:tr("Conserva los espacios y sus colecciones."),space:tr("Reúne las colecciones en el espacio elegido."),collection:tr("Guarda todos los enlaces juntos en una colección.")};
    let fields='',items=workspace.organizations;
    const depth=['original','organization','space','collection'].indexOf(level);
    for(let i=0;i<depth;i++){
      const name=[tr("Organización"),tr("Espacio"),tr("Colección")][i];
      if(ids[i]!=='+'&&!items.some(x=>x.id===ids[i]))ids[i]=items[0]?.id||'+';
      fields+=`<label class="field">${name}<select data-level="${i}">${[...items,{id:'+',name:`${tr("Crear")} `+name.toLowerCase()+'…'}].map(x=>`<option value="${h(x.id)}" ${x.id===ids[i]?'selected':''}>${h(x.name)}</option>`).join('')}</select></label>`;
      if(ids[i]==='+')fields+=`<label class="field">${tr("Nombre · {0}", name)}<input data-name="${i}" value="${h(names[i]||'')}" maxlength="120"></label>`;
      const parent=items.find(x=>x.id===ids[i]);
      items=parent?.spaces||parent?.collections?.filter(c=>!isLater(c))||[];
    }
    render(tr("Guardar en"),note(file.name)+`<label class="field">${tr("Destino")}<select id="transfer-mode">${levels.map(k=>`<option value="${k}" ${level===k?'selected':''}>${labels[k]}</option>`).join('')}</select></label>`+fields+note(desc[level]),button('pick',tr("Volver"))+button('review',tr("Revisar cambios"),true));
  }
  function run(action){
    busy=action==='save';
    render(({save:tr("Guardando…"),read:tr("Leyendo archivo…"),export:tr("Preparando JSON…"),review:tr("Revisando cambios…")})[action],'<p role="status"></p>',busy?'':button('close',tr("Cancelar")));
    worker.postMessage({action,file:action==='read'?file:null,revision,level,ids,names,keys:action==='read'?null:selectedKeys()});
  }
  function review(){
    stage='review';
    const {total:t,destination:d,duplicates,omitted,omittedCount,warnings,preview}=plan;
    const changed=t.links||t.metadata||t.spaces||t.collections||t.organizations;
    const rows=[[tr("Organizaciones nuevas"),t.organizations],[tr("Espacios nuevos"),t.spaces],[tr("Colecciones nuevas"),t.collections],[tr("Enlaces nuevos"),t.links],[tr("Copias omitidas"),t.duplicates],[tr("Registros no válidos"),omittedCount],[tr("Etiquetas nuevas"),t.tags],[tr("Cambios de metadatos"),t.metadata]];
    render(tr("Revisar importación"),'<strong>'+h(d?.label||plan.destinations.join(' · '))+'</strong>'+
      rows.filter(([,n])=>n).map(([label,n])=>`<div class="transfer-total">${label}<b>${n}</b></div>`).join('')+
      (preview.length?`<details><summary>${tr("Ver destinos (hasta 100 por nivel)")}</summary>`+preview.map(s=>note(s.organization+' / '+s.name)+s.collections.map(c=>note(c.name+' · '+count(c.links))).join('')).join('')+'</details>':'')+
      (duplicates.length?`<details><summary>${tr("Ver copias omitidas (primeras 100)")}</summary>`+duplicates.map(name=>note(name)).join('')+'</details>':'')+
      (omitted.length||warnings.length?`<details><summary>${tr("Revisar avisos y omisiones (primeros 100 por tipo)")}</summary>`+[...omitted,...warnings].map(o=>note(o.label+' · '+o.reason)).join('')+'</details>':'')+
      note(changed?tr("Se conservarán los enlaces que ya tienes."):tr("No hay cambios para guardar.")),
      button('destination',tr("Volver"))+(changed?button('save',t.links?`${tr("Importar")} `+count(t.links):tr("Aplicar cambios"),true):''));
  }
  worker.onmessage=async({data})=>{
    if(!panel.open)return;
    if(data.error){
      busy=false;
      if(!tree||stage==='review'||data.error.startsWith(tr("La biblioteca cambió")))render(tr("No se pudo completar la operación"),note(data.error),button('close',tr("Cerrar")));
      else{(exporting?picker:destination)();error(data.error);}
    }else if(data.loaded){
      panel.querySelector('[role=status]').textContent=data.loaded===data.size?tr("Validando contenido…"):Math.floor(data.loaded*100/data.size)+` ${tr("% leído")}`;
    }else if(data.tree){tree=data.tree;bulk=data.bulk;initialize();}
    else if(data.blob){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(data.blob);
      a.download='organum-'+(mode==='all'?'respaldo':'seleccion')+'-'+new Date().toISOString().slice(0,10)+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      panel.close();
    }else if(data.saved){
      const d=plan.destination;
      try{await updated();}finally{busy=false;}
      render(tr("Importación completada"),note(count(plan.total.links)+' · '+(d?.label||plan.destinations.join(', '))),button('close',tr("Cerrar"))+(d?button('visit',tr("Ver destino"),true):''));
    }else{plan=data;review();}
  };
  worker.onerror=()=>{busy=false;render(tr("No se pudo procesar el archivo"),note(tr("Vuelve a abrir la biblioteca y revisa los datos.")),button('close',tr("Cerrar")));};
  panel.oncancel=e=>{if(busy)e.preventDefault();};
  panel.onclose=()=>{worker.terminate();panel.remove();};
  panel.oninput=({target:e})=>{
    if(e.type==='search'){filter=e.value;page=0;draw();}
    if(e.hasAttribute('data-name'))names[e.dataset.name]=e.value;
  };
  panel.onchange=({target:e})=>{
    if(e.name==='scope'){mode=e.value;picker();panel.querySelector('input:checked')?.focus();}
    if(e.dataset.node){
      const n=e.dataset.node.split('/').reduce((p,i)=>p.children[i],{children:tree});
      leaves(n).forEach(x=>e.checked?selected.add(x.key):selected.delete(x.key));
      draw();panel.querySelector('[data-node="'+e.dataset.node+'"]')?.focus();
    }
    if(e.id==='transfer-mode'){level=e.value;destination();panel.querySelector('#transfer-mode').focus();}
    if(e.dataset.level){
      const i=Number(e.dataset.level);ids[i]=e.value;ids.length=i+1;names.length=i+1;
      destination();panel.querySelector('[data-level="'+i+'"]').focus();
    }
  };
  panel.onclick=e=>{
    const el=e.target.closest('button');if(!el||busy)return;
    const {step,fold}=el.dataset;
    if(fold){expanded.has(fold)?expanded.delete(fold):expanded.add(fold);draw();panel.querySelector('[data-fold="'+fold+'"]')?.focus();}
    if(step==='prev'||step==='more'){page+=step==='more'?1:-1;draw();panel.querySelector('.transfer-tree input')?.focus();}
    if(step==='close')panel.close();
    if(step==='next'){
      if(mode==='custom'&&!selected.size)return error(tr("Selecciona contenido para continuar."));
      if(exporting)run('export');else destination();
    }
    if(step==='pick')picker();
    if(step==='destination')destination();
    if(step==='review'||step==='save')run(step);
    if(step==='visit'){panel.close();const d=plan.destination;navigate(organizationRoute(d.orgId,d.kind,d.id));}
  };
  if(file)run('read');else{tree=catalog(workspace);initialize();}
}
