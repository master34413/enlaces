import {uiFragment} from '../ui-fragment.js';
import {mountTagEditor} from '../tag-editor.js';
import '../tag-colors.css';
import {tr,setBackgroundLanguage,locale} from '../i18n.js';
import {extension as api} from './platform.js';
import {mountCompactDestination} from './compact-destination.js';
import {html} from '../views.js';
import {icon} from '../icons.js';
import {captureInbox} from './capture.js';
import {recentCollections,collectionCatalog} from '../collection-access.js';
import {resolvedTheme} from '../themes.js';
import '../style.css';
import '../themes.css';
import './capture-overlay.css';

const id=new URLSearchParams(location.search).get('session'),root=document.querySelector('#overlay-root');
const request=async(type,extra={})=>{
  const response=await api.runtime.sendMessage({type:'organum:overlay-'+type,id,...extra});
  if(!response?.ok)throw Object.assign(new Error(response?.message||tr('No se confirmó el guardado. Reintenta para comprobarlo.')),response);
  return response;
};
let editor,data,picker,selected,busy=false,retryOnly=false,receipt=false;
const $=selector=>root.querySelector(selector);
function choose(row) {
  if(busy||retryOnly)return;
  if(selected.organizationId!==row.orgId)setupTags(row.orgId);
  selected={organizationId:row.orgId,spaceId:row.spaceId,collectionId:row.quick?'':row.id||'',quickSave:!row.empty&&(!row.id||row.quick)};
  $('#overlay-error').hidden=$('#overlay-existing').hidden=true;
  $('#overlay-submit span').textContent=tr('Guardar');
}
function setupTags(orgId,values=[]){
  const org=data.workspace.organizations.find(o=>o.id===orgId);
  editor=mountTagEditor($('#overlay-tags'),org,undefined,{selected:values});
  displayTags(orgId);
}
function displayTags(orgId){
  const names=editor.snapshot().selected;
  $('#tag-chips').replaceChildren(...names.map((entry,i)=>{
    const button=document.createElement('button');button.type='button';
    button.textContent=(entry.name||entry)+' ×';
    button.onclick=()=>setupTags(orgId,names.filter((_,j)=>i!==j));
    return button;
  }));
}
function size(){if(!receipt)void request('resize',{height:innerWidth<440?560:$('#overlay-error')?.hidden?480:526}).catch(()=>{});}
matchMedia('(max-width:440px)').addEventListener('change',size);
function showError(error) {
  const node=$('#overlay-error');if(!node)return;
  node.textContent=error.message;node.hidden=false;retryOnly=!!error.retryOnly;
  $('#overlay-existing').hidden=!error.existingDestination;
  $('#overlay-existing').onclick=()=>void request('view-existing',{orgId:error.existingDestination.organizationId,collectionId:error.existingDestination.collectionId}).catch(showError);
  $('#overlay-submit span').textContent=tr('Reintentar');size();
}
function lock(value) {
  busy=value;
  for(const node of root.querySelectorAll('input,select,button'))node.disabled=value;
  if(!value&&retryOnly)for(const node of root.querySelectorAll('input,select'))node.disabled=true;
  root.toggleAttribute('data-busy',value);$('#overlay-submit')?.setAttribute('aria-busy',String(value));
}
function showReceipt(result) {
  if(receipt)return;receipt=true;busy=false;document.body.className='overlay-receipt';
  root.replaceChildren(uiFragment(`<div class="receipt-icon">${icon('check')}</div><div><h1>${tr('Enlace guardado')}</h1><p>${html(result.path)}</p><button type="button" id="undo-save">${tr('Deshacer')}</button></div><button class="icon-button" type="button" data-overlay-close aria-label="${tr('Cerrar aviso')}">${icon('close')}</button><span class="sr-only" role="status"></span>`));
  $('#undo-save').onclick=async event=>{
    const button=event.currentTarget;button.disabled=true;busy=true;
    try{await request('undo');$('h1').textContent=tr('Guardado deshecho');$('.overlay-receipt p').textContent='';}
    catch(error){$('h1').textContent=error.message;}
    finally{busy=false;button.remove();}
  };
  queueMicrotask(()=>{root.querySelector('[role=status]').textContent=tr('Enlace guardado en {0}.',result.path);});
  if(data.mode==='fallback')root.append(uiFragment(`<button type="button" class="button" data-overlay-close>${tr('Cerrar')}</button>`));
  else setTimeout(()=>{if(!busy&&!document.hasFocus())void request('close').catch(()=>{});},5000);
}
function render() {
  document.documentElement.lang=locale;
  const theme=resolvedTheme(data.theme||'system',matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme=theme.id;
  if(data.result){showReceipt(data.result);return;}
  const catalog=collectionCatalog(data.workspace,'all'),recent=recentCollections(catalog,data.recents||[],1)[0];
  const org=data.workspace.organizations.find(org=>org.id===data.activeOrganizationId)||data.workspace.organizations.find(org=>org.id===recent?.orgId)||data.workspace.organizations[0];
  const last=recent?.orgId===org.id?recent:undefined;
  selected={organizationId:org.id,collectionId:last?.id||captureInbox(org).collection?.id||'',quickSave:!last};
  root.replaceChildren(uiFragment(`${data.mode==='fallback'?`<aside class="overlay-fallback">${icon('info')}<span>${tr('Este sitio no permite mostrar el selector sobre la página.')}<small>${tr('Puedes guardar su enlace desde esta ventana.')}</small></span></aside>`:''}
    <header class="overlay-header"><img src="./brand/organum-mark.svg" width="24" height="24" alt=""><h1>${tr('Guardar en')}</h1><button type="button" class="icon-button" id="overlay-library" title="${tr('Abrir Organum')}" aria-label="${tr('Abrir Organum')}">${icon('arrow')}</button><button type="button" class="icon-button" id="overlay-settings" aria-label="${tr('Atajos de teclado')}">${icon('settings')}</button><button type="button" class="icon-button" data-overlay-close aria-label="${tr('Cerrar guardado sin guardar')}">${icon('close')}</button></header>
    <section class="overlay-source" aria-label="${tr('Página actual')}"><span>${icon('link')}</span><div><strong>${html(data.source.title||data.source.url||tr('Nueva dirección web'))}</strong><div class="meta-row"><small>${html(data.source.url?new URL(data.source.url).hostname:tr('Pega un enlace para guardarlo'))}</small><div id="tag-chips"></div><button type="button" popovertarget="overlay-tag-panel">+ ${tr('Añadir etiquetas')}</button></div></div><button id="rename" type="button" aria-label="${tr('Editar título')}">${icon('pencil')}</button></section>
    <div popover id="overlay-tag-panel"><div id="overlay-tags" class="tag-editor"></div><button class="button small" type="button" popovertarget="overlay-tag-panel" popovertargetaction="hide">${tr('Listo')}</button></div>
    <form id="overlay-form" novalidate>${data.source.url?'':`<label class="field overlay-url"><span>${tr('Dirección web')}</span><input id="overlay-url" type="text" inputmode="url" autocomplete="url" placeholder="https://example.com" aria-describedby="overlay-error"></label>`}<div class="capture-destination" hidden></div><p id="overlay-error" class="error" role="alert" hidden></p><button type="button" class="button small" id="overlay-existing" hidden>${tr('Ver enlace guardado')}</button><span class="sr-only" id="overlay-destination" role="status"></span><button type="submit" id="overlay-submit" aria-describedby="overlay-destination">${icon('check')}<span>${tr('Guardar')}</span></button><p class="overlay-help sr-only" id="picker-help">${tr('Usa las flechas para recorrer las colecciones. Pulsa Enter para elegir y otra vez para guardar. Esc para cerrar.')}</p></form><span id="overlay-status" class="sr-only" role="status"></span>`));
  setupTags(org.id);
  $('#overlay-tag-panel').ontoggle=event=>{if(event.newState==='open')editor.focus();else displayTags(selected.organizationId);};
  $('#rename').onclick=()=>{
    const title=$('.overlay-source strong');
    if(!title)return;
    const input=document.createElement('input');input.value=data.source.title;input.maxLength=1000;
    input.setAttribute('aria-label',tr('Editar título'));title.replaceWith(input);input.select();
    input.onblur=()=>{data.source.title=input.value.trim();title.textContent=data.source.title||data.source.url;input.replaceWith(title);};
    input.onkeydown=e=>{if(['Enter','Escape'].includes(e.key)){e.stopPropagation();e.preventDefault();if(e.key==='Escape')input.value=data.source.title;input.blur();picker.focus();}};
  };
  picker=mountCompactDestination({form:$('#overlay-form'),getWorkspace:()=>data.workspace,getDestination:()=>selected,onSelect:choose,recents:data.recents||[],activeOrganizationId:org.id});
  $('#overlay-url')?.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();picker.focus();}
  });
  $('#overlay-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if(busy||event.submitter!==$('#overlay-submit')||$('#overlay-submit').hidden||!picker.canSubmit())return;
    lock(true);$('#overlay-error').hidden=true;
    try {
      const create=picker.creation();
      const saved=await request('save',{destination:{orgId:selected.organizationId,id:create?"":selected.collectionId,spaceId:create?create.spaceId:selected.spaceId,create,title:data.source.title,tagNames:editor.names(),quickSave:!create&&selected.quickSave,url:$('#overlay-url')?.value}});
      if(saved.result)showReceipt(saved.result);
    } catch(error){showError(error);if($('#overlay-url')&&!data.source.url){$('#overlay-url').setAttribute('aria-invalid','true');$('#overlay-url').focus();}}
    finally {if(!receipt)lock(false);}
  });
  $('#overlay-library').onclick=()=>void request('library',{orgId:$('.picker-scopes select')?.value}).catch(showError);
  $('#overlay-settings').onclick=()=>void request('shortcuts').catch(showError);
  $('#overlay-settings').title=tr('Atajos de teclado')+' · '+(data.shortcut||tr('Sin asignar'));
  if(data.issue)showError(data.issue);
  size();if($('#overlay-url'))$('#overlay-url').focus();else picker.focus();
}
root.addEventListener('click',event=>{if(event.target.closest('[data-overlay-close]')&&!busy)void request('close').catch(showError);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('#overlay-tag-panel')?.matches(':popover-open')){event.preventDefault();if(!busy)void request('close').catch(showError);}});
api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==api.runtime.id||message.type!=='organum:overlay-refresh'||message.id!==id)return;
  if(message.result)showReceipt(message.result);respond({ok:true});
});
async function initialize(){
  try {data=await request('ready');setBackgroundLanguage(data.language);render();}
  catch(error){root.replaceChildren(uiFragment(`<p role="alert">${html(error.message)}</p><button type="button" class="button" id="overlay-retry">${tr('Reintentar')}</button><button type="button" class="button" data-overlay-close>${tr('Cerrar')}</button>`));$('#overlay-retry').onclick=()=>void initialize();}
}
await initialize();
