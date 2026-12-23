import {snapshot,storeShot} from './shots.js';
import {uiFragment} from '../ui-fragment.js';
import { tr } from '../i18n.js';
import { setupShortcutSettings, launchCollections } from '../shortcut-settings.js';
import { recordCollection } from '../collection-access.js';
import './compact-destination.css';
import {colorPicker,destinationIcon} from './destination-icon.js';
import '../tag-colors.css';
import '../style.css';
import './popup.css';
import '../themes.css';
import { setupTheme } from '../theme.js';
import { readLibrary, writeLibrary } from '../storage.js';
import { domain, findSpace, makeCollection, makeSpace, newId, webUrl } from '../library.js';
import { emptyWorkspace, findOrganization, makeOrganization, organizationRoute } from '../organizations.js';
import { checkedName } from '../collection-actions.js';
import { mountTagEditor } from '../tag-editor.js';
import { captureInbox, capturePage } from './capture.js';
import { icon } from '../icons.js';
import keyboardIcon from 'lucide-static/icons/keyboard.svg';
import expandIcon from 'lucide-static/icons/maximize-2.svg';
import { extension, gecko } from './platform.js';
import { bundledIcon, inlineIcon, rememberIcons } from '../local-icons.js';
import { requestPreview } from '../preview-client.js';
import { mountBatchCapture } from './batch-popup.js';
import { mountCaptureDuplicates } from './capture-duplicates-ui.js';

const form = document.querySelector('#capture-form');
const status = document.querySelector('#capture-status');
const error = document.querySelector('#capture-error');
const search = document.querySelector('#capture-search');
const createPanel = document.querySelector('#capture-create');
let workspace, editor, createKind, busy = false, savedRoute, editDraft;
let lastOrg, lastSpace;
let quickSave = true, savedLink, activeOrganizationId, existingRoute;
const quickChoice = '__quick__';
let collectionLimit = 60;
let batch;

let duplicates;
const demo = !extension && new URLSearchParams(location.search).get('demo') === '1';
let demoTheme = demo ? new URLSearchParams(location.search).get('appearance') : '';
const demoValues = {};
const api = demo ? {storage:{local:{get:async()=>demoValues,set:async value=>Object.assign(demoValues,value)},session:{get:async()=>({}),remove:async()=>{}}},tabs:{query:async()=>[{url:'https://www.genbeta.com/actualidad',title:tr("Herramientas que simplifican tu día a día")}],create:async()=>{}},runtime:{getURL:path=>path}} : extension;
setupShortcutSettings();
for(const [selector,svg] of [['[data-shortcut-settings]',keyboardIcon],['[data-open-collections]',expandIcon]]){
  const button=form.querySelector(selector);
  const glyph=document.createElement('img');
  glyph.src=svg;
  glyph.alt='';
  button.prepend(glyph);
}
document.querySelector('[data-open-collections]').addEventListener('click',()=>void launchCollections(page?.id).then(()=>{if(!demo)window.close();}).catch(showError));
// A toolbar popup is autosized by Chrome. Bootstrap it with intrinsic dimensions,
// rather than vw/vh dimensions that recursively shrink the initial viewport.
if (!api?.extension?.getViews?.({type:'popup'})?.includes(window)) document.documentElement.classList.remove('capture-action-root');
const sessionKey = new URLSearchParams(location.search).get('capture');
let page;
const channel = new BroadcastChannel('enlaces-library');
const field = name => form.elements.namedItem(name);
const organization = () => findOrganization(workspace, field('organization').value);
const space = () => findSpace(organization(), field('space').value);
const mutate = change => demo ? Promise.resolve().then(() => { const next = structuredClone(workspace); change(next); return next; }) : writeLibrary(change);
for (const element of document.querySelectorAll('[data-icon]')) element.replaceChildren(uiFragment(icon(element.dataset.icon)));
document.querySelector('.capture-theme').replaceChildren(uiFragment(`<button type="button" data-action="cycle-theme" aria-label="${tr("Apariencia")}" aria-haspopup="dialog">${icon('palette')}</button>`));
setupTheme(document.body, (key, value) => {
  if(demo){if(value!==undefined)demoTheme=value;return demoTheme;}
  try {if(value!==undefined)localStorage.setItem(`enlaces:${key}`,value);return localStorage.getItem(`enlaces:${key}`);} catch {return undefined;}
});

function options(select, entries, selected) {
  select.replaceChildren(...entries.map(entry => new Option(entry.name, entry.id)));
  if (entries.some(entry => entry.id === selected)) select.value = selected;
  if (['organization','space'].includes(select.name)) select.append(new Option(select.name === 'organization' ? tr("+ Crear organización…") : tr("+ Crear espacio…"), '__new__'));
}
function refreshCollections(selected = field('collection').value) {
  const entries=space()?.collections || [];
  const current=batch?.active && selected==='__batch_none__' ? undefined : quickSave ? { id:quickChoice, name:captureInbox(organization()).collection?.name || tr("Organizar después"), links:captureInbox(organization()).collection?.links || [] } : entries.find(col=>col.id===selected)||entries[0];
  // The hidden select is the form's selected value, not a second full catalog.
  options(field('collection'), current ? [current] : [], current?.id);
  if(document.querySelector('#collection-popover').matches(':popover-open'))renderCollectionOptions();
  document.querySelector('#collection-name').textContent = current?.name || tr("Elige una colección");
  document.querySelector('#collection-count').textContent = current ? `${current.links.length} ${current.links.length===1?tr("enlace"):tr("enlaces")}` : '';
  document.querySelector('#collection-trigger > span:first-child').replaceChildren(uiFragment(destinationIcon(current,space(),quickSave && !batch?.active)));
  document.querySelector('#space-mark').replaceChildren(uiFragment(destinationIcon(null,space())));
  renderDestination();
  batch?.refresh();
}
function renderCollectionOptions() {
  const needle = search.value.trim().toLocaleLowerCase('es');
  const inbox = captureInbox(organization());
  const catalog = [...(!batch?.active && inbox.space?.id === space()?.id && !inbox.collection ? [{id:quickChoice,name:tr("Organizar después"),links:[]}] : []), ...(space()?.collections || [])];
  const entries = catalog.filter(col => !needle || col.name.toLocaleLowerCase('es').includes(needle));
  const container = document.querySelector('#collection-options');
  container.replaceChildren(...entries.slice(0,collectionLimit).map(col => {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.collectionChoice = col.id;
    const selected = col.id === field('collection').value || (quickSave && col.id === inbox.collection?.id);
    button.setAttribute('role','option'); button.setAttribute('aria-selected',String(selected));
    button.replaceChildren(uiFragment(destinationIcon(col,space(),col.id===quickChoice)));
    const label = document.createElement('span'); label.textContent = col.name;
    const count = document.createElement('small'); count.textContent = col.links.length;
    button.append(label,count); if (selected) button.append(uiFragment(icon('check')));
    return button;
  }));
  document.querySelector('[data-collection-more]')?.remove();
  if(entries.length>collectionLimit){const more=document.createElement('button');more.type='button';more.className='capture-create-link';more.dataset.collectionMore='true';more.textContent=tr("Mostrar {0} más · {1} de {2}", Math.min(60,entries.length-collectionLimit), collectionLimit, entries.length);container.after(more);}
  if (!entries.length) { const p = document.createElement('p'); p.className = 'capture-no-results'; p.textContent = tr("No hay colecciones con ese nombre."); container.append(p); }
}
function refreshSpaces(selectedSpace, selectedCollection) {
  options(field('space'), organization()?.spaces || [], selectedSpace);
  search.value = '';
  refreshCollections(selectedCollection);
}
function refreshOrganizations(selectedOrg, selectedSpace, selectedCollection) {
  const draft = editor?.snapshot();
  const same = field('organization').value === selectedOrg;
  options(field('organization'), workspace.organizations, selectedOrg);
  refreshSpaces(selectedSpace, selectedCollection);
  editor = mountTagEditor(document.querySelector('#capture-tags'), organization(), undefined, same ? draft : draft && {...draft, selected:draft.selected.map(value=>value.name || value)});
  lastOrg = field('organization').value; lastSpace = field('space').value;
  renderTagSummary();
}
function showError(problem) {
  error.textContent = problem.display ? problem.message : tr("No se pudo guardar el cambio. Tu enlace sigue en el formulario.");
  error.hidden = false;
  existingRoute = problem.existingDestination && organizationRoute(problem.existingDestination.organizationId,'collection',problem.existingDestination.collectionId);
  document.querySelector('#open-existing').hidden = !existingRoute;
}
document.querySelector('#open-existing').addEventListener('click',()=>{if(existingRoute)void api.tabs.create({url:api.runtime.getURL('index.html')+existingRoute});});
function broadcast() { channel.postMessage('updated'); }
function lock(value) {
  busy = value;
  for (const element of form.querySelectorAll('button, input, select, textarea')) element.disabled = value;
  document.querySelector('#capture-submit').textContent = value ? (tr("Guardando enlace…")) : (tr("Guardar enlace"));
  if (!value) duplicates?.refresh();
}
function renderDestination() {
  const org = organization();
  if (!org) return;
  const target = quickSave ? captureInbox(org) : { space:space(), collection:space()?.collections.find(col=>col.id===field('collection').value) };
  document.querySelector('#destination-name').textContent = target.collection?.name || (quickSave ? tr("Organizar después") : tr("Elige una colección"));
  document.querySelector('#destination-path').textContent = tr("Se guardará en {0} / {1} / {2}.", org.name, target.space?.name || 'Personal', target.collection?.name || tr("Organizar después"));
  duplicates?.refresh();
}
function useQuickDestination(orgId = field('organization').value) {
  quickSave = true;
  const org = findOrganization(workspace,orgId) || workspace.organizations[0];
  refreshOrganizations(org.id,captureInbox(org).space?.id,quickChoice);
}
function renderTagSummary() {
  const names = editor?.names() || [];
  document.querySelector('#capture-tag-summary').replaceChildren(...names.slice(0,3).map((name,index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'capture-tag';
    const label = document.createElement('span'); label.textContent = name.name || name;
    button.setAttribute('aria-label',tr("Quitar etiqueta {0}", label.textContent)); button.append(label); button.append(uiFragment(icon('close')));
    button.addEventListener('click',()=>{editor=mountTagEditor(document.querySelector('#capture-tags'),organization(),undefined,{selected:names.filter((_,i)=>i!==index)});renderTagSummary();});
    return button;
  }));
  document.querySelector('#tag-add').lastChild.textContent = names.length > 3 ? ` ${tr("+{0} / Añadir", names.length-3)}` : tr("Añadir etiquetas");
}
function renderPage() {
  const url=field('url').value.trim(), valid=webUrl(url);
  const mark = document.querySelector('.capture-page-mark');
  const source = valid && page?.url === url && !page.incognito
    ? inlineIcon(page.favIconUrl) || (gecko ? bundledIcon(url) : webUrl(page.favIconUrl)) : '';
  mark.querySelector('img')?.remove();
  if (source) {
    const image = new Image(18, 18);
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => image.remove();
    image.src = source;
    mark.append(image);
  }
  document.querySelector('#page-title').textContent=field('title').value.trim() || (valid?domain(url):tr("Nueva dirección web"));
  document.querySelector('#page-title').title=field('title').value.trim() || domain(url || 'https://example.org');
  document.querySelector('#page-domain').textContent=valid?domain(url):tr("Pega una dirección web para guardarla");
  duplicates?.refresh();
}
function editing(open) {
  document.querySelector('#capture-edit').hidden = !open;
  form.toggleAttribute('data-editing',open);
  duplicates?.refresh();
  document.querySelector('#edit-cancel').hidden=!webUrl(editDraft?.url);
}
function applyEdit() {
  if (!webUrl(field('url').value.trim())) { showError({display:true,message:tr("Escribe una dirección http o https válida.")}); field('url').focus(); return; }
  editing(false); error.hidden = true; void renderPage(); document.querySelector('#capture-submit').focus();
}
document.querySelector('#edit-apply').addEventListener('click',applyEdit);
document.querySelector('#rename-page').onclick=()=>{editDraft={url:field('url').value,title:field('title').value};editing(true);field('title').focus();};
document.querySelector('#edit-cancel').addEventListener('click',()=>{ if(editDraft){field('url').value=editDraft.url;field('title').value=editDraft.title;} editing(false);renderPage();document.querySelector('#capture-submit').focus(); });
const collectionPopover = document.querySelector('#collection-popover');
function positionPopover(element, anchor) {
  const rect=anchor.getBoundingClientRect(), above=rect.top-12;
  if(above>=180){element.style.insetBlockStart='auto';element.style.insetBlockEnd=`${innerHeight-rect.top+6}px`;element.style.maxHeight=`${Math.min(320,above)}px`;}
  else {element.style.insetBlockStart=`${rect.bottom+6}px`;element.style.insetBlockEnd='auto';element.style.maxHeight=`${Math.max(100,innerHeight-rect.bottom-18)}px`;}
}
collectionPopover.addEventListener('toggle',event=>{if(event.newState==='open'){positionPopover(collectionPopover,document.querySelector('#collection-trigger'));search.value='';collectionLimit=60;renderCollectionOptions();search.focus();}else{document.querySelector('#collection-options').replaceChildren();document.querySelector('[data-collection-more]')?.remove();}});
collectionPopover.addEventListener('click',event=>{
  if(event.target.closest('[data-collection-more]')){const start=collectionLimit;collectionLimit+=60;renderCollectionOptions();document.querySelectorAll('[data-collection-choice]')[start]?.focus();return;}
  const button=event.target.closest('[data-collection-choice]');if(!button)return;
  const id=button.dataset.collectionChoice, inbox=captureInbox(organization());
  quickSave=id===quickChoice || id===inbox.collection?.id;
  collectionPopover.hidePopover();refreshCollections(id);document.querySelector('#collection-trigger').focus();});
collectionPopover.addEventListener('keydown', event => {
  const choices=[...document.querySelectorAll('[data-collection-choice]')];
  if (['ArrowDown','ArrowUp'].includes(event.key)) {event.preventDefault(); const index=choices.indexOf(document.activeElement), next=event.key==='ArrowDown'?index+1:index-1; choices[(next+choices.length)%choices.length]?.focus();}
  if(event.key==='Enter'&&event.target===search){event.preventDefault();choices[0]?.click();}
});
document.querySelector('#tag-popover').addEventListener('toggle',event=>{if(event.newState==='open'){positionPopover(event.target,document.querySelector('#tag-add'));editor.focus();}else {try{renderTagSummary();}catch(problem){showError(problem);}}});

field('organization').addEventListener('change', () => {
  if(field('organization').value==='__new__'){field('organization').value=lastOrg;openCreate('organization');return;}
  const draft=editor.snapshot();
  quickSave=true;
  refreshSpaces(captureInbox(organization()).space?.id);
  editor = mountTagEditor(document.querySelector('#capture-tags'), organization(),undefined,{...draft,selected:draft.selected.map(value=>value.name||value)});
  lastOrg=field('organization').value;lastSpace=field('space').value;renderTagSummary();
});
field('space').addEventListener('change', () => {if(field('space').value==='__new__'){field('space').value=lastSpace;openCreate('space');return;}quickSave=false;lastSpace=field('space').value;search.value = '';refreshCollections();});
search.addEventListener('input', ()=>{collectionLimit=60;renderCollectionOptions();});
function openCreate(kind) {
  if(batch?.active && kind==='collection') {
    collectionPopover.hidePopover();
    const choice=form.querySelector('[name=collectionMode][value=new]');choice.checked=true;choice.dispatchEvent(new Event('change',{bubbles:true}));field('newCollectionName').focus();return;
  }
  createKind = kind;
  createPanel.querySelector('.folder-tones')?.remove();
  if(kind==='collection')createPanel.querySelector('#create-error').before(uiFragment(colorPicker()));
  collectionPopover.hidePopover();
  document.querySelector('#create-label').textContent = tr("Crear {0}", {organization:tr("organización"),space:tr("espacio"),collection:tr("colección")}[kind]);
  document.querySelector('#create-error').hidden=true;
  document.querySelector('#create-name').value = '';
  createPanel.showModal();
  document.querySelector('#create-name').focus();
}
document.querySelectorAll('[data-create]').forEach(button => button.addEventListener('click',()=>openCreate(button.dataset.create)));
document.querySelector('#create-cancel').addEventListener('click', () => createPanel.close());
document.querySelector('#create-name').addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); document.querySelector('#create-confirm').click(); }
});
document.querySelector('#create-confirm').addEventListener('click', async () => {
  if (busy) return;
  const orgId = field('organization').value, spaceId = field('space').value, collectionId = field('collection').value;
  const name = document.querySelector('#create-name').value;
  const color=createPanel.querySelector('[name=tone]:checked')?.value;
  let created;
  lock(true); error.hidden = true;
  try {
    workspace = await mutate(current => {
      if (createKind === 'organization') {
        created = makeOrganization(checkedName(name, current.organizations));
        current.organizations.push(created);
      } else {
        const org = findOrganization(current, orgId);
        if (!org) throw Object.assign(new Error(tr("La organización ya no existe.")), { display: true });
        if (createKind === 'space') {
          created = makeSpace(checkedName(name, org.spaces)); org.spaces.push(created);
        } else {
          const target = findSpace(org, spaceId);
          if (!target) throw Object.assign(new Error(tr("El espacio ya no existe.")), { display: true });
          created = makeCollection(checkedName(name, target.collections)); created.color=color;target.collections.push(created);
        }
      }
    });
    quickSave=createKind === 'organization';
    refreshOrganizations(createKind === 'organization' ? created.id : orgId, createKind === 'space' ? created.id : spaceId, createKind === 'collection' ? created.id : collectionId);
    createPanel.close(); broadcast();
    status.textContent = tr("Destino creado. Ya puedes guardar el enlace.");
  } catch (problem) {const message=document.querySelector('#create-error');message.hidden=false;message.textContent=problem.display?problem.message:tr("No se pudo crear el destino.");}
  finally { lock(false); }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  if (batch?.active) { await batch.submit(); return; }
  if(form.hasAttribute('data-editing')){applyEdit();return;}
  if (duplicates?.openIfExisting()) return;
  const savingAlso = duplicates?.hasOtherLocations;
  const destination = { organizationId: field('organization').value, spaceId: field('space').value, collectionId: field('collection').value, quickSave };
  let fields;
  try { fields = { ...destination, url: field('url').value.trim(), title: field('title').value.trim(), tagNames: editor.names() }; }
  catch (problem) { showError(problem); return; }
  lock(true); error.hidden = true;
  let result;
  document.querySelector('#open-existing').hidden = true;
  try {
    workspace = await mutate(current => { result = capturePage(current, fields); });
    if (gecko && !demo && fields.url === page?.url) await rememberIcons([page], api);
    savedLink={...result, url:fields.url, title:fields.title || domain(fields.url)};
    savedRoute = organizationRoute(result.organizationId, 'collection', result.collectionId);
    broadcast();
    // Optional preferences must never turn a successful save into a retry.
    await api.storage.local.set({ lastDestination: { organizationId:result.organizationId,spaceId:result.spaceId,collectionId:result.collectionId } }).catch(() => {});
    if (sessionKey) await api.storage.session.remove(sessionKey).catch(() => {});
    showSaved();
    if (savingAlso) document.querySelector('#saved-destination').textContent = tr("Guardado también aquí. El enlace sigue en sus otras colecciones.");
    if (!demo && !page?.incognito) {
      const shot=page?.url===fields.url?snapshot(page).catch(()=>null):null;
      void requestPreview(fields.url).then(async()=>storeShot(fields.url,await shot)).catch(()=>{});
    }
    if (!demo) void recordCollection(result.organizationId,result.collectionId,{privateContext:!!page?.incognito});
  } catch (problem) {
    showError(problem);
    if (!demo) { workspace = await readLibrary().catch(()=>workspace); duplicates?.refresh(); }
  }
  finally { lock(false); }
});

function showSaved(heading = tr("Enlace guardado")) {
  form.hidden=true;
  document.querySelector('#capture-success').hidden=false;
  const org=findOrganization(workspace,savedLink.organizationId), target=org.spaces.find(item=>item.id===savedLink.spaceId), collection=target?.collections.find(item=>item.id===savedLink.collectionId);
  document.querySelector('#saved-heading').textContent=heading;
  document.querySelector('#saved-destination').textContent=tr("En {0}.", collection?.name || tr("tu colección"));
  document.querySelector('#saved-path').textContent=`${org.name} / ${target?.name || ''}`;
  document.querySelector('#saved-title').textContent=savedLink.title;
  document.querySelector('#saved-domain').textContent=domain(savedLink.url);
  status.textContent=tr("{0}. Puedes seguir navegando.", heading);
  document.querySelector('#saved-heading').tabIndex=-1;
  document.querySelector('#saved-heading').focus({preventScroll:true});
}

document.querySelector('#open-saved').addEventListener('click',()=>api.tabs.create({url:api.runtime.getURL('index.html')+(savedRoute||'')}));
document.querySelector('#capture-another').addEventListener('click',()=>{
  duplicates?.reset();
  savedLink=undefined;savedRoute=undefined;
  editor=undefined;useQuickDestination(activeOrganizationId);
  document.querySelector('#capture-success').hidden=true;form.hidden=false;error.hidden=true;
  field('url').value='';field('title').value='';editDraft={url:'',title:''};editing(true);field('url').focus();
});

duplicates = mountCaptureDuplicates({
  form, field, api, getOrganization:organization,
  getDestination:()=>({ organizationId:field('organization').value, collectionId:field('collection').value, quickSave }),
  mutate, reload:async()=>{ if(!demo)workspace=await readLibrary(); },
  setWorkspace:value=>{workspace=value;}, showSaved, broadcast, status,
  setSaved:result=>{ savedLink=result; savedRoute=organizationRoute(result.organizationId,'collection',result.collectionId); },
});
field('url').addEventListener('input',()=>duplicates.refresh());
form.addEventListener('change',()=>queueMicrotask(()=>duplicates.refresh(batch?.active || false)));
channel.addEventListener('message', async () => {
  if(busy || demo || form.hidden || document.querySelector('#capture-locations').open)return;
  try { workspace=await readLibrary();duplicates.refresh();batch?.refresh(); } catch { /* Transactional validation remains authoritative. */ }
});
document.querySelector('#open-library').addEventListener('click', async () => {
  await api.tabs.create({ url: api.runtime.getURL('index.html') + (savedRoute || '') });
});

try {
  if(!demo&&!extension)throw new Error('Extension context required');
  workspace = demo ? emptyWorkspace() : await readLibrary();
  try { activeOrganizationId = localStorage.getItem('enlaces:organization'); } catch { /* Optional preference. */ }
  activeOrganizationId = findOrganization(workspace,activeOrganizationId)?.id || workspace.organizations[0].id;
  useQuickDestination(activeOrganizationId);

  if (sessionKey) {
    page = sessionKey.startsWith('capture:') && (await api.storage.session.get(sessionKey))[sessionKey];
    if (!page?.createdAt || Date.now() - page.createdAt > 3600000) {
      throw new Error('expired-capture');
    }
  }
  else page = (await api.tabs.query({ active: true, currentWindow: true }))[0];
  if (gecko && !demo && page?.id && !page.incognito && !inlineIcon(page.favIconUrl)) {
    const onIcon = (id, change, tab) => {
      if (id !== page.id || !change.favIconUrl || tab.url !== page.url || tab.incognito) return;
      const iconData = inlineIcon(change.favIconUrl);
      if (iconData) { page.favIconUrl = iconData; renderPage(); }
    };
    api.tabs.onUpdated.addListener(onIcon);
    window.addEventListener('pagehide', () => api.tabs.onUpdated.removeListener(onIcon), {once:true});
  }
  if (webUrl(page?.url)) { field('url').value = page.url; field('title').value = page.title || ''; }
  status.textContent = field('url').value ? tr("Guarda en Organizar después o cambia el destino.") : tr("Pega una URL. Las páginas internas del navegador no se pueden guardar.");
  status.tabIndex = -1;
  form.hidden = false;
  void renderPage();
  if (!field('url').value) {editDraft={url:'',title:''};editing(true);field('url').focus();}

  batch = mountBatchCapture({api,demo,form,field,getWorkspace:()=>workspace,getOrganization:organization,showError,editing,onModeChange:active=>{duplicates.refresh(active);},
    resetDestination: previous => {
      quickSave = previous?.collectionId === quickChoice;
      if(previous)refreshOrganizations(previous.organizationId,previous.spaceId,previous.collectionId);
      else refreshCollections('__batch_none__');
    }, reload:async()=>{workspace=await readLibrary();} });
  await batch.initialize(page);
} catch (problem) {
  status.classList.remove('sr-only');
  status.textContent = problem.message === 'expired-capture' ? tr("Vuelve a abrir Guardar en Organum desde la página original.") : tr("No se pudo abrir la biblioteca. Vuelve a abrir el panel o la extensión.");
}
