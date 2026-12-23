import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import { captureInbox, isLater, movePending } from './organize-later.js';
import { domain, findCollection, matches } from './library.js';
import { findOrganization, organizationRoute } from './organizations.js';
import { html, iconButton, siteIcon, cardTags } from './views.js';
import { icon } from './icons.js';

export function setupOrganizer(app, {getWorkspace,getLibrary,commit,notify}) {
  let orgId, query='', order='newest', page=0, selected=new Set(), rendered=[];
  let modalIds=[], modalOrg, trigger, busy=false, resultLimit=60, dialogSource;
  const dialog=document.createElement('dialog');dialog.className='organizer-dialog';dialog.setAttribute('aria-labelledby','organizer-title');document.body.append(dialog);
  const button=(label,action,extra='')=>`<button type="button" class="button" data-org-action="${action}" ${extra}>${label}</button>`;
  const links=()=>captureInbox(getLibrary()).collection?.links || [];
  let filters={};
  const day=l=>{
    const d=new Date(l.createdAt);
    return Number.isFinite(d.getTime())?[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'):'';
  };
  function filtered() {
    const since=new Date();
    since.setHours(0,0,0,0);
    since.setDate(since.getDate()-Number(filters.period||1)+1);
    const {host,tag,period,from,to}=filters;
    const result=links().filter(link=>matches(query,link.title,domain(link.url))
      && (!host||domain(link.url)===host)
      && (!period||(period==='range'?day(link)&&(!from||day(link)>=from)&&(!to||day(link)<=to):new Date(link.createdAt)>=since))
      && (!tag||(tag===':none'?!link.tagIds?.length:link.tagIds?.includes(tag))));
    const cmp=new Intl.Collator(locale,{numeric:true,sensitivity:'base'});
    return result.sort((a,b)=>order==='title'?cmp.compare(a.title,b.title):order==='domain'?cmp.compare(domain(a.url),domain(b.url)):(order==='oldest'?1:-1)*((Date.parse(a.createdAt)||0)-(Date.parse(b.createdAt)||0)));
  }
  function render(main) {
    const org=getLibrary();
    if(org.id!==orgId){filters={};orgId=org.id;query='';order='newest';page=0;selected.clear();}
    const records=links(), valid=new Set(records.map(link=>link.id));
    selected=new Set([...selected].filter(id=>valid.has(id)));
    if(records.length<=1){filters={};query='';selected.clear();}
    if(filters.host&&!records.some(l=>domain(l.url)===filters.host))filters.host='';
    if(filters.tag&&filters.tag!==':none'&&!org.tags?.some(t=>t.id===filters.tag))filters.tag='';
    const all=filtered();page=Math.max(0,Math.min(page,Math.ceil(all.length/10)-1));rendered=all.slice(page*10,page*10+10);
    let root=main.querySelector('.organizer');
    if(!root){
      main.replaceChildren(uiFragment(`<section class="organizer" aria-labelledby="organizer-heading"><header class="organizer-heading"><div><h1 id="organizer-heading" tabindex="-1">${tr("Organizar después")}</h1><p data-org-count></p></div></header>
        <div class="organizer-tools"><label>${icon('search')}<input data-org-query type="search" placeholder="${tr("Buscar por título o dominio…")}" aria-label="${tr("Buscar en Organizar después")}"></label><label data-slot="period"></label><label data-range hidden><input type="date" data-later="from" aria-label="${tr('Desde la fecha')}"></label><label data-range hidden><input type="date" data-later="to" aria-label="${tr('Hasta la fecha')}"></label><label data-slot="host"></label><label data-slot="tag"></label><label class="organizer-sort"><span class="sr-only">${tr("Orden de pendientes")}</span>${icon('sort')}<select data-org-order><option value="newest">${tr("Más recientes primero")}</option><option value="oldest">${tr("Más antiguos primero")}</option><option value="title">${tr("Título A–Z")}</option><option value="domain">${tr("Dominio")}</option></select></label></div>
        <div class="organizer-selection" role="group" aria-label="${tr("Seleccionar pendientes")}"><label><input type="checkbox" data-org-page><span data-org-selection-label></span></label><div class="organizer-selection-actions"></div></div>
        <div class="organizer-rows" role="list" aria-label="${tr("Enlaces pendientes")}"></div><div class="organizer-empty" hidden></div>
        <footer class="organizer-pagination"><p></p><div></div></footer><p class="sr-only" data-org-status role="status"></p></section>`));
      root=main.querySelector('.organizer');main.dataset.laterOrg=orgId;
    }
    const setFilter=(key,label,options)=>{
      const slot=root.querySelector('[data-slot="'+key+'"]');
      const markup='<select data-later="'+key+'" aria-label="'+label+'"><option value="">'+label+'</option>'+options.map(([v,n])=>'<option value="'+html(v)+'">'+html(n)+'</option>').join('')+'</select>';
      if(slot.dataset.options!==markup){slot.replaceChildren(uiFragment(markup));slot.dataset.options=markup}
      slot.firstElementChild.value=filters[key]||'';
    };
    setFilter('period',tr('Fecha'),[['1',tr('Hoy')],['7',tr('Últimos 7 días')],['30',tr('Últimos 30 días')],['range',tr('Elegir un intervalo')]]);
    setFilter('host',tr('Dominio'),[...new Set(records.map(l=>domain(l.url)))].sort().map(h=>[h,h]));
    setFilter('tag',tr('Etiqueta'),[[':none',tr('Sin etiqueta')],...(org.tags||[]).map(t=>[t.id,t.name])]);
    for(const slot of root.querySelectorAll('[data-range]')){
      slot.hidden=filters.period!=='range';
      const input=slot.firstElementChild;input.value=filters[input.dataset.later]||'';
    }
    root.dataset.count=records.length;
    root.querySelector('[data-org-count]').textContent=`${records.length} ${records.length===1?tr("enlace pendiente"):tr("enlaces pendientes")} · ${org.name}`;
    if(document.activeElement!==root.querySelector('[data-org-query]'))root.querySelector('[data-org-query]').value=query;
    root.querySelector('[data-org-order]').value=order;
    root.querySelector('.organizer-tools').hidden=records.length<=1;
    root.querySelector('.organizer-selection').hidden=!all.length || records.length===1;
    const pageBox=root.querySelector('[data-org-page]'), checked=rendered.filter(link=>selected.has(link.id)).length;
    pageBox.checked=Boolean(rendered.length&&checked===rendered.length);pageBox.indeterminate=checked>0&&checked<rendered.length;
    root.querySelector('[data-org-selection-label]').textContent=selected.size?tr("{0} seleccionados{1}", selected.size, selected.size>checked?` ${tr("· {0} en otras páginas", selected.size-checked)}`:''):all.length>10?tr("Seleccionar esta página"):tr("Seleccionar todos");
    const actions=root.querySelector('.organizer-selection-actions');
    actions.closest('.organizer-selection').classList.toggle('has-selection',selected.size>0);
    // Reserve the same footprint even when no action is available.
    const secondary=(title,op,image)=>button(icon(image)+'<span>'+title+'</span>',op,
      'aria-label="'+html(title)+'" title="'+html(title)+'"');
    const count=selected.size || 1;
    actions.replaceChildren(uiFragment(
      (all.length>10?secondary(tr("Seleccionar los {0} resultados",all.length),'select-all','check'):'')+
      secondary(tr("Ver selección"),'review','list')+
      secondary(tr("Limpiar selección"),'clear','close')+
      button(tr("Mover {0} {1}",count,count===1?tr("enlace"):tr("enlaces")),'move-selected')
    ));
    actions.inert=!selected.size;
    const selectAll=actions.querySelector('[data-org-action="select-all"]');
    if(selectAll)selectAll.disabled=checked!==rendered.length||selected.size>=all.length;
    actions.querySelector('[data-org-action="move-selected"]').classList.add('primary');
    const container=root.querySelector('.organizer-rows');
    container.querySelectorAll('.day-header').forEach(el=>el.remove());
    const grouped=['newest','oldest'].includes(order);
    const old=new Map([...container.children].map(row=>[row.dataset.pendingId,row]));let cursor=container.firstElementChild;
    const collectionId=captureInbox(org).collection?.id;
    for(const link of rendered){
      const previous=old.get(link.id);
      let row=previous;
      const tags=cardTags(org,collectionId,link);
      const signature=JSON.stringify([grouped,link.backgroundColor,link.title,link.url,link.createdAt,records.length===1,tags]);
      if(!row||row.dataset.signature!==signature){
        row=document.createElement('div');row.className='organizer-row';if(link.backgroundColor)row.dataset.tint=link.backgroundColor;row.role='listitem';row.dataset.pendingId=link.id;row.dataset.signature=signature;
        const date=Number.isFinite(Date.parse(link.createdAt))?new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(link.createdAt)):tr("Sin fecha");
        row.replaceChildren(uiFragment(`<label class="organizer-row-check"><input type="checkbox" data-org-select="${html(link.id)}" aria-label="${tr("Seleccionar {0}", html(link.title))}"></label>${siteIcon(link)}<div class="organizer-link-copy"><a href="${html(link.url)}" target="_blank" rel="noopener noreferrer">${html(link.title)}</a><div class="organizer-meta"><small>${html(domain(link.url))}</small>${tags}</div></div><time title="${html(date)}">${grouped&&day(link)?new Intl.DateTimeFormat(locale,{timeStyle:'short'}).format(new Date(link.createdAt)):html(date)}</time>${records.length===1?button(tr("Mover a colección…"),'move-one',`data-link="${html(link.id)}"`):''}${iconButton(tr("Opciones de {0}", link.title),'link-menu',link.id,'more',`data-collection="${html(collectionId)}" aria-haspopup="menu"`)}`));
      }
      row.querySelector('.organizer-row-check').hidden=records.length===1;
      row.querySelector('[data-org-select]').checked=selected.has(link.id);row.classList.toggle('selected',selected.has(link.id));
      if(row!==cursor){
        if(container.moveBefore&&row.parentElement===container)container.moveBefore(row,cursor);
        else container.insertBefore(row,cursor);
      }
      cursor=row.nextElementSibling;
      // A replacement shares its ID with the old row. Only keep reused nodes.
      if(row===previous)old.delete(link.id);
    }
    for(const row of old.values())row.remove();
    if(grouped){
      const groups=new Map();
      for(const item of all){const d=day(item);if(!groups.has(d))groups.set(d,[]);groups.get(d).push(item)}
      let last;
      [...container.children].forEach((row,i)=>{
        const key=day(rendered[i]);
        if(last===key)return;
        last=key;
        const items=groups.get(key);
        const label=document.createElement('label');
        label.className='day-header';
        const input=document.createElement('input');
        input.type='checkbox';input.dataset.day=key;
        const count=items.filter(item=>selected.has(item.id)).length;
        input.checked=count===items.length;input.indeterminate=count>0&&!input.checked;
        const date=key?new Intl.DateTimeFormat(locale,{dateStyle:'full'}).format(new Date(rendered[i].createdAt)):tr('Sin fecha');
        if(records.length>1)label.append(input);
        const today=new Date();
        const yesterday=new Date();yesterday.setDate(today.getDate()-1);
        const relative=key===day({createdAt:today})?tr('Hoy'):key===day({createdAt:yesterday})?tr('Ayer'):'';
        label.append((relative?relative+' · ':'')+date+' · '+items.length);
        row.before(label);
      });
    }
    const empty=root.querySelector('.organizer-empty');empty.hidden=Boolean(all.length);
    empty.replaceChildren(uiFragment(records.length?`<h2>${tr("No hay enlaces que coincidan")}</h2><p>${tr("Prueba otro título o dominio.")}</p>${button(tr("Limpiar filtros"),'reset-search')}`:`${icon('inbox')}<h2>${tr("Todo organizado")}</h2><p>${tr("Los enlaces que guardes sin elegir una colección aparecerán aquí.")}</p><a class="button" href="${organizationRoute(orgId)}">${tr("Ver todos los enlaces")}</a>`));
    const footer=root.querySelector('.organizer-pagination');footer.hidden=all.length<=10;
    footer.querySelector('p').textContent=all.length?tr("{0}–{1} de {2}{3} · Página {4} de {5}", page*10+1, page*10+rendered.length, all.length, query?` ${tr("resultados")}`:'', page+1, Math.ceil(all.length/10)):'';
    footer.querySelector('div').replaceChildren(uiFragment(all.length>10?`${button(tr("Anterior"),'prev',page===0?'disabled':'')}${button(tr("Siguiente"),'next',(page+1)*10>=all.length?'disabled':'')}`:''));
    // Selection updates replace only toolbar controls; preserve keyboard focus by role.
    return root;
  }
  function redraw(){const main=app.querySelector('#contenido');if(main?.querySelector('.organizer'))render(main);}
  app.addEventListener('input',event=>{
    if(event.target.matches('[data-org-query]')){query=event.target.value;page=0;const had=selected.size;selected.clear();redraw();if(had)app.querySelector('[data-org-status]').textContent=tr("Selección limpiada al cambiar la búsqueda.");}
  });
  app.addEventListener('change',event=>{
    if(event.target.matches('[data-later]')){
      filters[event.target.dataset.later]=event.target.value;page=0;selected.clear();redraw();
    }
    if(event.target.matches('[data-day]')){
      const key=event.target.dataset.day;
      for(const l of filtered())if(day(l)===key)event.target.checked?selected.add(l.id):selected.delete(l.id);
      redraw();app.querySelector('[data-day="'+key+'"]')?.focus({preventScroll:true});
    }
    if(event.target.matches('[data-org-order]')){order=event.target.value;page=0;redraw();}
    if(event.target.matches('[data-org-select]')){const id=event.target.dataset.orgSelect;event.target.checked?selected.add(id):selected.delete(id);redraw();}
    if(event.target.matches('[data-org-page]')){for(const link of rendered)event.target.checked?selected.add(link.id):selected.delete(link.id);redraw();}
  });
  app.addEventListener('click',event=>{
    const b=event.target.closest('[data-org-action]');if(!b)return;
    const op=b.dataset.orgAction;
    if(op==='next'||op==='prev'){page+=op==='next'?1:-1;redraw();app.querySelector('.organizer-rows')?.scrollTo(0,0);app.querySelector(`[data-org-action="${op}"]:not(:disabled)`)?.focus();}
    if(op==='clear'){selected.clear();redraw();app.querySelector('[data-org-page]')?.focus();}
    if(op==='reset-search'){filters={};query='';page=0;selected.clear();redraw();app.querySelector('[data-org-query]')?.focus();}
    if(op==='select-all'){selected=new Set(filtered().map(link=>link.id));redraw();app.querySelector('[data-org-action=move-selected]')?.focus();}
    if(op==='move-one')openMove([b.dataset.link],b);
    if(op==='move-selected')openMove([...selected],b);
    if(op==='review')openMove([...selected],b,true);
  });
  function openMove(ids,source,review=false) {
    if(busy)return;
    trigger=source;dialogSource=getLibrary().id;modalIds=[...ids];modalOrg=dialogSource;resultLimit=60;
    const catalog=new Map(links().map(link=>[link.id,link]));
    if(!ids.length||ids.some(id=>!catalog.has(id))){notify(tr("La selección cambió. Revisa los pendientes."));redraw();return;}
    const org=getLibrary();
    dialog.replaceChildren(uiFragment(`<header><div><h2 id="organizer-title">${tr("Mover {0}", ids.length===1?tr("enlace"):ids.length+` ${tr("enlaces")}`)}</h2><p>${tr("Desde {0} / Organizar después", html(org.name))}</p></div><button type="button" class="icon-button" data-move-close aria-label="${tr("Cerrar")}">${icon('close')}</button></header>
      <details ${review?'open':''}><summary>${ids.length===1?html(catalog.get(ids[0]).title):tr("Ver selección · {0} enlaces", ids.length)}</summary><ul class="organizer-review">${ids.map(id=>`<li>${html(catalog.get(id).title)}</li>`).join('')}</ul></details>
      <form class="organizer-move-form"><label class="field">${tr("Organización")}<select name="organization">${getWorkspace().organizations.map(o=>`<option value="${html(o.id)}" ${o.id===modalOrg?'selected':''}>${html(o.name)}</option>`).join('')}</select></label>
      <label class="field">${tr("Espacio")}<select name="space"></select></label><label class="field">${tr("Colección")}<input name="search" type="search" placeholder="${tr("Buscar colección…")}" autocomplete="off"></label>
      <div class="organizer-destinations" role="group" aria-label="${tr("Colecciones de destino")}"></div><button type="button" class="button small" data-move-more hidden>${tr("Mostrar más colecciones")}</button>
      <p class="organizer-move-note">${tr("Saldrán de Organizar después. Se conservarán título, etiquetas y enlace.")}</p><p class="error" role="alert" data-move-error hidden></p><a class="button" data-move-existing hidden target="_blank" rel="noopener noreferrer">${tr("Abrir colección de destino ↗")}</a>
      <footer><button type="button" class="button" data-move-close>${tr("Cancelar")}</button><button class="button primary" type="submit" disabled>${tr("Mover {0}", ids.length===1?tr("enlace"):ids.length+` ${tr("enlaces")}`)}</button></footer></form>`));
    refreshSpaces();dialog.showModal();dialog.querySelector('select').focus();
  }
  function refreshSpaces(){
    const org=findOrganization(getWorkspace(),modalOrg),select=dialog.querySelector('[name=space]');
    select.replaceChildren(...(org?.spaces||[]).map(space=>new Option(space.name,space.id)));
    dialog.querySelector('[name=search]').value='';resultLimit=60;renderDestinations();
  }
  function renderDestinations(){
    const org=findOrganization(getWorkspace(),modalOrg),space=org?.spaces.find(s=>s.id===dialog.querySelector('[name=space]').value),needle=dialog.querySelector('[name=search]').value;
    const candidates=(space?.collections||[]).filter(col=>!isLater(col)&&matches(needle,col.name));
    dialog.querySelector('[data-move-error]').hidden=true;dialog.querySelector('[data-move-existing]').hidden=true;
    const container=dialog.querySelector('.organizer-destinations');
    container.replaceChildren(uiFragment(candidates.slice(0,resultLimit).map(col=>`<label class="organizer-destination"><input type="radio" name="destination" value="${html(col.id)}" required>${icon('collection')}<span><strong>${html(col.name)}</strong><small>${html(org.name)} / ${html(space.name)} / ${html(col.name)}</small></span></label>`).join('') || `<p>${tr("No hay colecciones con ese nombre en este espacio. Elige otro espacio o cambia la búsqueda.")}</p>`));
    dialog.querySelector('[type=submit]').disabled=true;dialog.querySelector('[data-move-more]').hidden=candidates.length<=resultLimit;
    const pinned=getLibrary().pinnedLinkIds||[];
    dialog.querySelector('.organizer-move-note').textContent=modalOrg!==dialogSource&&modalIds.some(id=>pinned.includes(id))?tr("Se conservarán los enlaces y sus etiquetas. Los accesos anclados se retirarán de la organización de origen."):tr("Saldrán de Organizar después. Se conservarán título, etiquetas y enlace.");
  }
  dialog.addEventListener('input',event=>{if(event.target.name==='search'){resultLimit=60;renderDestinations();}});
  dialog.addEventListener('change',event=>{
    if(event.target.name==='organization'){modalOrg=event.target.value;refreshSpaces();}
    if(event.target.name==='space'){resultLimit=60;renderDestinations();}
    if(event.target.name==='destination')dialog.querySelector('[type=submit]').disabled=false;
  });
  dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-move-close]')&&!busy)dialog.close();
    if(event.target.closest('[data-move-more]')){resultLimit+=60;renderDestinations();}
  });
  dialog.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;
    const destination=dialog.querySelector('[name=destination]:checked')?.value;if(!destination)return;
    busy=true;const controls=[...dialog.querySelectorAll('button,input,select')];controls.forEach(el=>el.disabled=true);
    const message=dialog.querySelector('[data-move-error]');message.hidden=true;
    try{
      let change;
      const saved=await commit(workspace=>{change=movePending(workspace,dialogSource,modalIds,{organizationId:modalOrg,collectionId:destination});});
      if(!saved)throw new Error(tr("Espera a que termine el guardado y vuelve a intentarlo."));
      modalIds.forEach(id=>selected.delete(id));dialog.close();redraw();
      notify(`${change.count} ${change.count===1?tr("enlace organizado"):tr("enlaces organizados")}.`,change);
    }catch(problem){
      message.textContent=problem.display?problem.message:tr("No se pudo mover. Los enlaces siguen en la bandeja. Vuelve a intentarlo.");message.hidden=false;
      const existing=dialog.querySelector('[data-move-existing]');existing.hidden=!problem.message.includes(tr("ya existe"));existing.href=organizationRoute(modalOrg,'collection',destination);
    }
    finally{busy=false;controls.forEach(el=>el.disabled=false);}
  });
  dialog.addEventListener('cancel',event=>{event.stopPropagation();if(busy)event.preventDefault();});
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)dialog.close();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog&&!busy){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{const fallback=app.querySelector('.organizer-row .icon-button')||app.querySelector('#organizer-heading');(trigger?.isConnected?trigger:fallback)?.focus({preventScroll:true});});
  return {render,openMove};
}
