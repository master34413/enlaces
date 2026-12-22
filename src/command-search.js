import {uiFragment} from './ui-fragment.js';
import { tr, locale } from './i18n.js';
import { icon } from './icons.js';
import { html as h } from './views.js';
import { organizationRoute } from './organizations.js';
import { searchTypes, searchWorkspace } from './workspace-search.js';
import { pinnedEntries } from './pinned-links.js';

const glyph={link:'link',collection:'folder',tag:'tags',space:'folderOpen',organization:'layers'};
const verbs={link:tr("Abrir en otra pestaña"),collection:tr("Ver colección"),tag:tr("Ver etiqueta"),space:tr("Ver espacio"),organization:tr("Cambiar")};
const shortcuts=[['dashboard',tr("Resumen"),'dashboard'],['all',tr("Todos los enlaces"),'link'],['tags',tr("Etiquetas"),'tags'],['later',tr("Organizar después"),'bookmark']];
const format=n=>new Intl.NumberFormat(locale).format(n);
const total=n=>n===1?tr("1 resultado"):format(n)+` ${tr("resultados")}`;

export function setupCommandSearch({getWorkspace,getActiveId,navigate,activateOrganization,canOpen}){
  const panel=document.createElement('dialog');
  panel.className='command-search';
  panel.setAttribute('aria-label',tr("Buscar en tu biblioteca"));
  panel.replaceChildren(uiFragment(`<div class="command-input">${icon('search')}<input id="command-query" type="search" placeholder="${tr("Buscar en tu biblioteca…")}" aria-label="${tr("Buscar en tu biblioteca")}" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="command-results" autocomplete="off" autofocus>
    <button data-command="clear" aria-label="${tr("Borrar búsqueda")}" hidden>${icon('close')}</button>
    <button data-command="close" aria-label="${tr("Cerrar búsqueda")}"><kbd>Esc</kbd></button></div>
    <div class="command-scope"><select id="command-scope" aria-label="${tr("Buscar en")}"></select>
    <select id="command-type" aria-label="${tr("Tipo de resultado")}">${Object.entries(searchTypes).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></div>
    <div id="command-results" role="listbox" aria-label="${tr("Resultados de búsqueda")}"></div>
    <div class="command-extra"></div>
    <footer><span>${tr("↑↓ Navegar")}</span><span>${tr("↵ Elegir")}</span><span>${tr("Esc Cerrar")}</span><span class="command-count"></span></footer>
    <span class="sr-only command-status" role="status"></span>`));
  document.body.append(panel);
  const $=s=>panel.querySelector(s);
  const input=$('#command-query'), scope=$('#command-scope'), type=$('#command-type'), list=$('#command-results'),extra=$('.command-extra');
  let trigger,controller,timer,wait,active=-1,visible=[],results=[],limit=6,home=false;
  function select(index){
    list.children[active]?.setAttribute('aria-selected','false');
    active=index;
    const row=list.children[index];
    if(!row){input.removeAttribute('aria-activedescendant');return;}
    row.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',row.id);
    row.scrollIntoView({block:'nearest'});
  }
  function render(from=0){
    const group=type.value==='all'?results:results.filter(r=>r.type===type.value);
    visible=home?group:group.slice(0,limit);
    const org=getWorkspace().organizations.find(o=>o.id===scope.value);
    const counts={all:results.length};
    for(const row of results)counts[row.type]=(counts[row.type]||0)+1;
    for(const option of type.options)option.textContent=searchTypes[option.value]+(home?'':' · '+format(counts[option.value]||0));
    const previous=list.scrollTop;
    list.dataset.home=home?'true':'false';
    list.replaceChildren(uiFragment(visible.map((r,i)=>{
      const label=home?(r.url||r.type==='collection'?(i===0?tr("Anclados"):''):i===0||visible[i-1].url||visible[i-1].type==='collection'?tr("Ir a"):''):i===0&&group.length>1?tr("Mejor coincidencia"):i===1?tr("Otros resultados"):'';
      const action=verbs[r.type]||tr("Ir");
      const path=org&&r.path?.startsWith(org.name+' / ')?r.path.slice(org.name.length+3):r.path;
      const detail=[r.url?new URL(r.url).hostname:null,path].filter(Boolean).join(' · ');
      return `<div id="command-result-${i}" role="option" data-heading="${label}" aria-selected="false" data-search-result="${i}">
        ${icon(r.image||glyph[r.type])}<span><strong>${h(r.name)}</strong>${detail?'<small>'+h(detail)+'</small>':''}</span>
        <span class="command-result-action"><span>${action}</span>${icon(r.url?'arrow':'chevron')}</span></div>`;
    }).join('')));
    let message=home?'':total(group.length);
    extra.replaceChildren();
    if(!visible.length){
      const other=!!results.length, wider=org&&getWorkspace().organizations.length>1;
      const text=other?tr("Ver los resultados de otros tipos"):wider?tr("Buscar en todas las organizaciones"):tr("Borrar búsqueda y filtros");
      message=input.value.trim()?tr("Sin coincidencias para «{0}»",input.value.trim()):tr("No hay resultados de este tipo.");
      extra.replaceChildren(uiFragment(`<p>${h(message)}</p><button class="button" data-command="${other?'all':wider?'wider':'reset'}">${text}</button>`));
    }else if(!home&&visible.length<group.length){
      extra.replaceChildren(uiFragment(`<button class="button command-more" data-command="more">${tr("Mostrar más resultados")}</button>`));
      message=tr("{0} de {1}",format(visible.length),message);
    }
    $('.command-count').textContent=visible.length?message:'';
    $('.command-status').textContent=message;
    list.scrollTop=from?previous:0;
    select(visible.length?from:-1);
  }
  function initial(){
    const org=getWorkspace().organizations.find(o=>o.id===scope.value);
    if(!org)return getWorkspace().organizations.map(o=>({type:'organization',orgId:o.id,name:o.name,path:tr("Organización")}));
    const pins=pinnedEntries(org).map(({link,collection})=>link?
      {type:'link',url:link.url,name:link.title,path:tr("Anclado")}:
      {type:'collection',id:collection.id,name:collection.name,orgId:org.id,path:tr("Colección anclada")});
    return pins.concat(shortcuts.map(([type,name,image])=>({type,name,image,orgId:org.id})));
  }
  function stop(){clearTimeout(timer);clearTimeout(wait);controller?.abort();}
  function run(delay=0){
    stop();controller=new AbortController();
    const {signal}=controller;
    limit=6;select(-1);visible=[];results=[];
    list.replaceChildren();extra.replaceChildren();$('.command-count').textContent='';
    $('[data-command=clear]').hidden=!input.value;
    home=!input.value.trim()&&type.value==='all';
    list.setAttribute('aria-busy',String(!home));
    for(const o of type.options)o.textContent=searchTypes[o.value];
    if(home){results=initial();render();return;}
    wait=setTimeout(()=>{extra.textContent=tr("Buscando…");$('.command-status').textContent=tr("Buscando…");},180);
    timer=setTimeout(async()=>{
      try{
        const found=await searchWorkspace(getWorkspace(),input.value,{scope:scope.value,activeId:getActiveId(),signal});
        if(signal.aborted||!panel.open)return;
        results=found;render();
      }catch{
        if(signal.aborted)return;
        const message=tr("No se pudo completar la búsqueda.");
        extra.replaceChildren(uiFragment('<p>'+message+`</p><button class="button" data-command="retry">${tr("Volver a buscar")}</button>`));
        $('.command-status').textContent=message;
      }finally{if(!signal.aborted){clearTimeout(wait);list.setAttribute('aria-busy','false');}}
    },delay);
  }
  function execute(i){
    const r=visible[i];if(!r)return;
    panel.close();
    if(r.url)window.open(r.url,'_blank','noopener,noreferrer');
    else if(r.type==='organization')activateOrganization(r.orgId);
    else navigate(organizationRoute(r.orgId,r.type,r.id));
  }
  input.oninput=e=>{if(!e.isComposing)run(100);};
  input.oncompositionstart=()=>{stop();select(-1);visible=[];list.replaceChildren();extra.replaceChildren();};
  input.oncompositionend=()=>run(100);
  scope.onchange=()=>{input.focus();run();};
  type.onchange=()=>{
    input.focus();limit=6;
    if(!home&&input.value.trim()&&results.length)render();else run();
  };
  panel.onclick=e=>{
    const row=e.target.closest('[data-search-result]');
    if(row)return execute(Number(row.dataset.searchResult));
    const cmd=e.target.closest('[data-command]')?.dataset.command;
    if(e.target===panel){
      const b=panel.getBoundingClientRect();
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();
    }
    if(!cmd)return;
    if(cmd==='close')return panel.close();
    input.focus();
    if(cmd==='more'){limit+=40;render(visible.length);return;}
    if(cmd==='clear'||cmd==='reset')input.value='';
    if(cmd==='reset'||cmd==='all')type.value='all';
    if(cmd==='wider')scope.value='all';
    run();
  };
  panel.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&e.target.tagName!=='SELECT'){e.preventDefault();e.stopPropagation();panel.close();return;}
    if(e.target!==input)return;
    if(['ArrowUp','ArrowDown'].includes(e.key)&&visible.length){
      e.preventDefault();select((active+(e.key==='ArrowDown'?1:-1)+visible.length)%visible.length);
    }
    if(e.key==='Enter'){e.preventDefault();execute(active);}
  };
  panel.onclose=()=>{stop();if(trigger?.isConnected&&document.activeElement===document.body)trigger.focus({preventScroll:true});};
  return {open(source=document.activeElement){
    if(panel.open){input.focus();return;}
    if(!canOpen())return;
    trigger=source;
    scope.replaceChildren(new Option(tr("Todas las organizaciones"),'all'),...getWorkspace().organizations.map(o=>new Option(o.name,o.id)));
    scope.value=getActiveId();type.value='all';input.value='';
    panel.showModal();input.focus();run();
  }};
}
