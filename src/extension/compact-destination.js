import {uiFragment} from '../ui-fragment.js';
import { foldSearch } from '../search-index.js';
import { tr } from '../i18n.js';
import { html } from '../views.js';
import { icon } from '../icons.js';
import { collectionCatalog, recentCollections } from '../collection-access.js';
import {captureInbox,isLater} from '../organize-later.js';
import {colorPicker,destinationIcon} from './destination-icon.js';
import './compact-destination.css';

export function mountCompactDestination({form,getWorkspace,getDestination,onSelect,recents,activeOrganizationId}) {
  const panel=document.createElement('section');panel.className='compact-destination';
  panel.setAttribute('aria-label',tr('Guardar en'));
  panel.replaceChildren(uiFragment(`<div class="picker-scopes"><select aria-label="${tr('Organización')}"></select><select aria-label="${tr('Espacio')}" id="picker-space"></select></div>
  <div class="compact-destination-tools search-tools"><label><span class="sr-only">${tr('Buscar colecciones')}</span>${icon('search')}<input type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="compact-collections" placeholder="${tr('Buscar colecciones…')}" autocomplete="off"></label><button type="button" class="button" id="picker-new"> + ${tr('Crear colección')}</button></div>
  <div id="picker-create" hidden><label class="field">${tr('Nueva colección')}<input type="text" maxlength="120"></label>${colorPicker()}<button type="button" class="button">${tr('Volver a colecciones')}</button></div><div class="picker-columns"><span class="compact-group"></span><span>${tr('Espacio')}</span><span>${tr('Enlaces')}</span></div><div class="picker-rows"><div id="compact-collections" role="listbox" aria-label="${tr('Colecciones')}"></div></div><div class="compact-empty" hidden>${tr('No hay colecciones con ese nombre.')}<button type="button">${tr('Borrar búsqueda')}</button></div><p class="sr-only" role="status"></p><p class="compact-chosen"></p>`));
  form.querySelector('.capture-destination').before(panel);
  const input=panel.querySelector('input'),scope=panel.querySelector('select'),list=panel.querySelector('[role=listbox]');

  const space=panel.querySelector('#picker-space'),create=panel.querySelector('#picker-create'),name=create.querySelector('input');
  const empty = panel.querySelector('.compact-empty'),details=form.querySelector('#overlay-destination');
  const submit=form.querySelector('#overlay-submit'),rows=list.parentElement;
  const scopes=panel.querySelector('.picker-scopes');
  form.parentElement.querySelector('#overlay-settings').before(scopes);
  rows.append(submit);
  function positionSave(){
    if(!create.hidden)return;
    const option=list.querySelector('[aria-selected=true]');
    const top=option?Number(option.dataset.destination)*rowHeight-list.scrollTop:-2;
    submit.hidden=!option||list.hidden||top< -1||top+rowHeight>list.clientHeight+1;
    if(!submit.hidden)submit.style.insetBlockStart=(top+2)+'px';
  }
  input.setAttribute('aria-describedby','picker-help');
  submit.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.repeat)event.preventDefault();
    if(create.hidden&&['ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();input.focus({preventScroll:true});
      select((active+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length,true);
    }
  });
  const motion=matchMedia('(pointer: coarse)');
  let rowHeight=motion.matches?40:29;
  let records=recents||[],visible=[],active=-1;
  let all=[],catalog=[],byId=new Map(),first=-1,last=-1,chosenId;
  // The pseudo-elements preserve the full scroll range without mounting offscreen options.
  function draw(force=false){
    const start=Math.max(0,Math.floor(list.scrollTop/rowHeight)-5);
    const end=Math.min(visible.length,start+Math.min(30,Math.max(14,Math.ceil(list.clientHeight/rowHeight)+11)));
    if(!force && start===first && end===last)return mark();
    first=start;last=end;
    list.style.setProperty('--before',start*rowHeight+'px');
    list.style.setProperty('--after',(visible.length-end)*rowHeight+'px');
    list.replaceChildren(uiFragment(visible.slice(start,end).map((row,offset)=>{
      const i=start+offset, chosen=chosenId===row.id;
      return `<div id="compact-option-${i}" role="option" aria-setsize="${visible.length}" aria-posinset="${i+1}" aria-selected="${chosen}" data-destination="${i}" title="${html(row.space+' / '+row.name)}">${destinationIcon(row,row,row.quick)}<span>${html(row.name)}</span><small>${html(row.space)}</small><small>${row.count}</small></div>`;
    }).join('')));
    mark();
  }
  function mark(){
    positionSave();
    list.querySelector('[data-active]')?.removeAttribute('data-active');
    const row=list.querySelector('[data-destination="'+active+'"]');
    if(row && active*rowHeight>=list.scrollTop-1 && (active+1)*rowHeight<=list.scrollTop+list.clientHeight+1){row.dataset.active='';input.setAttribute('aria-activedescendant',row.id);}
    else input.removeAttribute('aria-activedescendant');
  }
  function select(index,keyboard=false){
    active=index;
    const current=visible[index], group=panel.querySelector('.compact-group');
    group.textContent=group.dataset.count;
    input.title=keyboard && current?current.space+' / '+current.name:'';
    const top=index*rowHeight;
    if(top<list.scrollTop)list.scrollTop=top;
    else if(top+rowHeight>list.scrollTop+list.clientHeight)list.scrollTop=top+rowHeight-list.clientHeight;
    draw();mark();
  }
  function summary(){
    const selected=getDestination();
    if(!create.hidden){details.textContent=details.title=space.selectedOptions[0].text+' / '+(name.value.trim()||tr('Nueva colección'));return;}
    chosenId=selected.organizationId===scope.value?selected.collectionId || (selected.quickSave?all.find(r=>r.quick)?.id:undefined):undefined;
    const chosen=byId.get(chosenId);
    const value=chosen?chosen.space+' / '+chosen.name:selected.quickSave?tr('Organizar después'):tr('Elige una colección');
    details.textContent=details.title=value;
  }
  function filter(reset=false){
    const previous=reset?null:visible[active];
    const terms=foldSearch(input.value.trim()).split(/\s+/).filter(Boolean);
    const recent=terms.length?[]:recentCollections(catalog,records,3);
    visible=terms.length?catalog.filter(row=>terms.every(term=>row.key.includes(term))):
      recent.length?[...recent,...catalog.filter(row=>!recent.includes(row))]:catalog;
    const count=terms.length
      ? (visible.length===1?tr('1 resultado'):tr('{0} resultados',visible.length))
      : (visible.length===1?'1 '+tr('colección'):tr('{0} colecciones',visible.length));
    panel.querySelector('.compact-group').dataset.count=count+(recent.length?' · '+tr('Recientes primero'):'');
    panel.querySelector('[role=status]').textContent=count;
    rows.hidden=!visible.length;
    empty.hidden=!!visible.length;
    empty.querySelector('button').hidden=!input.value;
    list.hidden=!visible.length;
    input.setAttribute('aria-expanded',String(!!visible.length));
    active=visible.length?Math.max(0,visible.findIndex(row=>row.id===(previous?.id??(reset?null:chosenId)))):-1;
    list.scrollTop=0;
    draw(true);
    select(active);
  }
  function refresh(){
    const workspace=getWorkspace(),selected=getDestination();
    const org=workspace.organizations.find(o=>o.id===selected.organizationId)||
      workspace.organizations.find(o=>o.id===activeOrganizationId)||workspace.organizations[0];
    scope.replaceChildren(...workspace.organizations.map(o=>new Option(o.name,o.id)));
    scope.value=org.id;
    catalog=collectionCatalog(workspace,scope.value);
    space.replaceChildren(new Option(tr('Todos los espacios'),''),...org.spaces.map(s=>new Option(s.name,s.id)));
    const inbox=captureInbox(org);
    const lookup=new Map(org.spaces.flatMap(s=>s.collections.map(c=>[c.id,{color:c.color,folderColor:s.folderColor,quick:isLater(c)}])));
    for(const row of catalog)Object.assign(row,lookup.get(row.id));
    if(!inbox.collection && inbox.space)catalog.unshift({orgId:org.id,id:'__later__',quick:true,name:tr('Organizar después'),spaceId:inbox.space.id,space:inbox.space.name,count:0});
    all=catalog;
    for(const row of catalog)row.key=foldSearch(row.name+' '+row.space);
    byId=new Map(catalog.map(row=>[row.id,row]));
    active=-1;summary();filter();
  }
  function choose(index,keyboard=false) {
    const row=visible[index];if(!row||input.disabled)return;
    onSelect(row);summary();
    for(const node of list.children)node.setAttribute('aria-selected',String(visible[node.dataset.destination].id===chosenId));
    select(index);if(keyboard)submit.focus({preventScroll:true});else input.focus({preventScroll:true});
  }
  empty.querySelector('button').onclick=()=>{input.value='';filter();input.focus({preventScroll:true});};
  list.addEventListener('scroll',()=>draw(),{passive:true});
  new ResizeObserver(()=>draw()).observe(list);
  motion.onchange=()=>{rowHeight=motion.matches?40:29;draw(true);select(active);};
  input.addEventListener('input',()=>filter(true));
  input.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)&&visible.length){event.preventDefault();select(event.key==='Home'?0:event.key==='End'?visible.length-1:(active+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length,true);}
    if(event.key==='Enter'){event.preventDefault();mark();if(input.hasAttribute("aria-activedescendant"))choose(active,true);}
  });
  list.addEventListener('click',event=>{const row=event.target.closest('[data-destination]');if(row)choose(Number(row.dataset.destination));});

  function changeSpace(){
    catalog=all.filter(row=>!space.value||row.spaceId===space.value);
    input.value='';
    if(!catalog.some(r=>r.id===chosenId))onSelect(catalog[0]||{orgId:scope.value,empty:true});
    summary();filter();
  }
  space.onchange=()=>create.hidden?changeSpace():summary();
  function creating(value){
    create.hidden=!value;
    panel.toggleAttribute('data-creating',value);
    space.options[0].disabled=value;
    if(value){
      create.append(submit);submit.hidden=false;submit.querySelector('span').textContent=tr('Crear y guardar');
      if(!space.value)space.value=byId.get(chosenId)?.spaceId||space.options[1]?.value||'';
      name.value=input.value;summary();name.focus();
    }else{rows.append(submit);submit.querySelector('span').textContent=tr('Guardar');changeSpace();input.focus();}
  }
  panel.querySelector('#picker-new').onclick=()=>creating(true);
  create.querySelector('button').onclick=()=>creating(false);
  name.oninput=summary;
  scope.addEventListener('change',()=>{rows.append(submit);submit.querySelector('span').textContent=tr('Guardar');create.hidden=true;panel.removeAttribute('data-creating');input.value='';onSelect({orgId:scope.value});refresh();input.focus({preventScroll:true});});
  refresh();
  return {
    // A submit can arrive before the scroll event updates the virtual list.
    canSubmit(){
      if(!create.hidden)return true;
      positionSave();
      return !submit.hidden;
    },
    creation:()=>create.hidden?null:{name:name.value.trim(),spaceId:space.value,color:create.querySelector(':checked').value},focus(){input.focus({preventScroll:true});}};
}
