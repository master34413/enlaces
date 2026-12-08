import '../style.css';
import './popup.css';
import { readLibrary, writeLibrary } from '../storage.js';
import { domain, findSpace, makeSpace, newId, webUrl } from '../library.js';
import { emptyWorkspace, findOrganization, makeOrganization, organizationRoute } from '../organizations.js';
import { checkedName } from '../collection-actions.js';
import { mountTagEditor } from '../tag-editor.js';
import { capturePage } from './capture.js';
import { icon } from '../icons.js';
import { previewAvailable, requestPreview, watchPreviews } from '../preview-client.js';
import { readPreview } from '../preview-cache.js';

const form = document.querySelector('#capture-form');
const status = document.querySelector('#capture-status');
const error = document.querySelector('#capture-error');
const search = document.querySelector('#capture-search');
const createPanel = document.querySelector('#capture-create');
let workspace, editor, createKind, busy = false, savedRoute, editDraft, imageSource, pageEpoch = 0;
let lastOrg, lastSpace;
const demo = !previewAvailable() && new URLSearchParams(location.search).get('demo') === '1';
let demoTheme = demo ? new URLSearchParams(location.search).get('appearance') : '';
const demoValues = {};
const api = demo ? {storage:{local:{get:async()=>demoValues,set:async value=>Object.assign(demoValues,value)},session:{get:async()=>({}),remove:async()=>{}}},tabs:{query:async()=>[{url:'https://www.genbeta.com/actualidad',title:'Herramientas que simplifican tu día a día'}],create:async()=>{}},runtime:{getURL:path=>path}} : globalThis.chrome;
const sessionKey = new URLSearchParams(location.search).get('capture');
const channel = new BroadcastChannel('enlaces-library');
const field = name => form.elements.namedItem(name);
const organization = () => findOrganization(workspace, field('organization').value);
const space = () => findSpace(organization(), field('space').value);
const mutate = change => demo ? Promise.resolve().then(() => { const next = structuredClone(workspace); change(next); return next; }) : writeLibrary(change);
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
function syncTheme() {
  const mode = demoTheme || localStorage.getItem('enlaces:theme');
  const dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  for (const button of document.querySelectorAll('[data-theme-choice]')) button.setAttribute('aria-pressed', String(button.dataset.themeChoice === (dark ? 'dark' : 'light')));
}
for (const button of document.querySelectorAll('[data-theme-choice]')) button.addEventListener('click', () => { if(demo)demoTheme=button.dataset.themeChoice;else localStorage.setItem('enlaces:theme', button.dataset.themeChoice); syncTheme(); });
window.addEventListener('storage', syncTheme);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
syncTheme();

function options(select, entries, selected) {
  select.replaceChildren(...entries.map(entry => new Option(entry.name, entry.id)));
  if (entries.some(entry => entry.id === selected)) select.value = selected;
  if (['organization','space'].includes(select.name)) select.append(new Option(select.name === 'organization' ? '+ Crear organización…' : '+ Crear espacio…', '__new__'));
}
function refreshCollections(selected = field('collection').value) {
  options(field('collection'), space()?.collections || [], selected);
  renderCollectionOptions();
  const current = space()?.collections.find(col => col.id === field('collection').value);
  document.querySelector('#collection-name').textContent = current?.name || 'Elige una colección';
  document.querySelector('#collection-count').textContent = current ? `${current.links.length} ${current.links.length===1?'enlace':'enlaces'}` : '';
}
function renderCollectionOptions() {
  const needle = search.value.trim().toLocaleLowerCase('es');
  const entries = (space()?.collections || []).filter(col => !needle || col.name.toLocaleLowerCase('es').includes(needle));
  const container = document.querySelector('#collection-options');
  container.replaceChildren(...entries.map(col => {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.collectionChoice = col.id;
    button.setAttribute('role','option'); button.setAttribute('aria-selected',String(col.id === field('collection').value));
    button.innerHTML = icon('folder');
    const label = document.createElement('span'); label.textContent = col.name;
    const count = document.createElement('small'); count.textContent = col.links.length;
    button.append(label,count); if (col.id === field('collection').value) button.insertAdjacentHTML('beforeend',icon('check'));
    return button;
  }));
  if (!entries.length) { const p = document.createElement('p'); p.className = 'capture-no-results'; p.textContent = 'No hay colecciones con ese nombre.'; container.append(p); }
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
  editor = mountTagEditor(document.querySelector('#capture-tags'), organization(), undefined, same ? draft : undefined);
  lastOrg = field('organization').value; lastSpace = field('space').value;
  renderTagSummary();
}
function showError(problem) {
  error.textContent = problem.display ? problem.message : 'No se pudo guardar el cambio. Tu enlace sigue en el formulario.';
  error.hidden = false;
}
function broadcast() { channel.postMessage('updated'); }
function lock(value) {
  busy = value;
  for (const element of form.querySelectorAll('button, input, select')) element.disabled = value;
}
function renderTagSummary() {
  const names = editor?.names() || [];
  document.querySelector('#capture-tag-summary').replaceChildren(...names.slice(0,3).map((name,index) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'capture-tag';
    const label = document.createElement('span'); label.textContent = name.name || name;
    button.setAttribute('aria-label',`Quitar etiqueta ${label.textContent}`); button.append(label); button.insertAdjacentHTML('beforeend',icon('close'));
    button.addEventListener('click',()=>{editor=mountTagEditor(document.querySelector('#capture-tags'),organization(),undefined,{selected:names.filter((_,i)=>i!==index)});renderTagSummary();});
    return button;
  }));
  document.querySelector('#tag-add').lastChild.textContent = names.length > 3 ? ` +${names.length-3} / Añadir` : 'Añadir';
}
async function renderPage() {
  const epoch = ++pageEpoch, url = field('url').value.trim(), valid = webUrl(url);
  document.querySelector('#page-title').textContent = field('title').value.trim() || (valid ? domain(url) : 'Nueva dirección web');
  document.querySelector('#page-domain').textContent = valid ? domain(url) : 'Pega un enlace para guardarlo';
  document.querySelector('#capture-preview').disabled = !valid;
  const image = document.querySelector('#page-image'); image.hidden = true;
  if (imageSource) { URL.revokeObjectURL(imageSource); imageSource = null; image.removeAttribute('src'); }
  if (!valid || demo) return;
  const record = await readPreview(url).catch(()=>null);
  if (epoch !== pageEpoch || !record?.blob) return;
  imageSource = URL.createObjectURL(record.blob); image.src = imageSource; image.hidden = false;
}
watchPreviews(()=>void renderPage());
function editing(open) {
  document.querySelector('#capture-edit').hidden = !open;
  form.toggleAttribute('data-editing',open);
}
function applyEdit() {
  if (!webUrl(field('url').value.trim())) { showError({display:true,message:'Escribe una dirección http o https válida.'}); field('url').focus(); return; }
  editing(false); error.hidden = true; void renderPage(); document.querySelector('#edit-page').focus();
}
document.querySelector('#edit-page').addEventListener('click',()=>{editDraft={url:field('url').value,title:field('title').value};editing(true);field('title').focus();});
document.querySelector('#edit-apply').addEventListener('click',applyEdit);
document.querySelector('#edit-cancel').addEventListener('click',()=>{if(editDraft){field('url').value=editDraft.url;field('title').value=editDraft.title;}editing(false);error.hidden=true;document.querySelector('#edit-page').focus();});
document.querySelector('#capture-preview').addEventListener('click', async () => {
  const button = document.querySelector('#capture-preview'), message = document.querySelector('#preview-status');
  const pending = requestPreview(field('url').value.trim(), {ask:true});
  button.disabled = true; message.hidden = false; message.textContent = 'Obteniendo imagen…';
  try { const result = await pending; message.textContent = result.ok ? 'Imagen guardada para usarla sin conexión.' : result.error; if (result.ok) await renderPage(); }
  finally { button.disabled = false; }
});
const collectionPopover = document.querySelector('#collection-popover');
function positionPopover(element, anchor) {
  const rect=anchor.getBoundingClientRect(), above=rect.top-12;
  if(above>=180){element.style.insetBlockStart='auto';element.style.insetBlockEnd=`${innerHeight-rect.top+6}px`;element.style.maxHeight=`${Math.min(320,above)}px`;}
  else {element.style.insetBlockStart=`${rect.bottom+6}px`;element.style.insetBlockEnd='auto';element.style.maxHeight=`${Math.max(100,innerHeight-rect.bottom-18)}px`;}
}
collectionPopover.addEventListener('toggle',event=>{if(event.newState==='open'){positionPopover(collectionPopover,document.querySelector('#collection-trigger'));search.value='';renderCollectionOptions();search.focus();}});
document.querySelector('#collection-options').addEventListener('click',event=>{const button=event.target.closest('[data-collection-choice]');if(!button)return;field('collection').value=button.dataset.collectionChoice;refreshCollections();collectionPopover.hidePopover();document.querySelector('#collection-trigger').focus();});
collectionPopover.addEventListener('keydown', event => {
  const choices=[...document.querySelectorAll('[data-collection-choice]')];
  if (['ArrowDown','ArrowUp'].includes(event.key)) {event.preventDefault(); const index=choices.indexOf(document.activeElement), next=event.key==='ArrowDown'?index+1:index-1; choices[(next+choices.length)%choices.length]?.focus();}
  if(event.key==='Enter'&&event.target===search){event.preventDefault();choices[0]?.click();}
});
document.querySelector('#tag-popover').addEventListener('toggle',event=>{if(event.newState==='open'){positionPopover(event.target,document.querySelector('#tag-add'));editor.focus();}else {try{renderTagSummary();}catch(problem){showError(problem);}}});

field('organization').addEventListener('change', () => {
  if(field('organization').value==='__new__'){field('organization').value=lastOrg;openCreate('organization');return;}
  refreshSpaces();
  editor = mountTagEditor(document.querySelector('#capture-tags'), organization());
  lastOrg=field('organization').value;lastSpace=field('space').value;renderTagSummary();
});
field('space').addEventListener('change', () => {if(field('space').value==='__new__'){field('space').value=lastSpace;openCreate('space');return;}lastSpace=field('space').value;search.value = '';refreshCollections();});
search.addEventListener('input', renderCollectionOptions);
function openCreate(kind) {
  createKind = kind;
  collectionPopover.hidePopover();
  document.querySelector('#create-label').textContent = `Crear ${ {organization:'organización',space:'espacio',collection:'colección'}[kind] }`;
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
  let created;
  lock(true); error.hidden = true;
  try {
    workspace = await mutate(current => {
      if (createKind === 'organization') {
        created = makeOrganization(checkedName(name, current.organizations));
        current.organizations.push(created);
      } else {
        const org = findOrganization(current, orgId);
        if (!org) throw Object.assign(new Error('La organización ya no existe.'), { display: true });
        if (createKind === 'space') {
          created = makeSpace(checkedName(name, org.spaces)); org.spaces.push(created);
        } else {
          const target = findSpace(org, spaceId);
          if (!target) throw Object.assign(new Error('El espacio ya no existe.'), { display: true });
          created = { id: newId(), name: checkedName(name, target.collections), links: [] }; target.collections.push(created);
        }
      }
    });
    refreshOrganizations(createKind === 'organization' ? created.id : orgId, createKind === 'space' ? created.id : spaceId, createKind === 'collection' ? created.id : collectionId);
    createPanel.close(); broadcast();
    status.textContent = 'Destino creado. Ya puedes guardar el enlace.';
  } catch (problem) {const message=document.querySelector('#create-error');message.hidden=false;message.textContent=problem.display?problem.message:'No se pudo crear el destino.';}
  finally { lock(false); }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  if(form.hasAttribute('data-editing')){applyEdit();return;}
  const destination = { organizationId: field('organization').value, spaceId: field('space').value, collectionId: field('collection').value };
  let fields;
  try { fields = { ...destination, url: field('url').value.trim(), title: field('title').value.trim(), tagNames: editor.names() }; }
  catch (problem) { showError(problem); return; }
  lock(true); error.hidden = true;
  try {
    workspace = await mutate(current => { capturePage(current, fields); });
    savedRoute = organizationRoute(destination.organizationId, 'collection', destination.collectionId);
    broadcast();
    // Optional preferences must never turn a successful save into a retry.
    await api.storage.local.set({ lastDestination: destination }).catch(() => {});
    if (sessionKey) await api.storage.session.remove(sessionKey).catch(() => {});
    form.hidden = true;
    document.querySelector('#capture-success').hidden=false;
    const target=space()?.collections.find(col=>col.id===destination.collectionId);
    document.querySelector('#saved-destination').textContent=`Ya está en tu colección ${target?.name || ''}.`;
    document.querySelector('#saved-path').textContent=`${organization().name} / ${space().name} / ${target?.name || ''}`;
    document.querySelector('#saved-title').textContent=fields.title || domain(fields.url);
    document.querySelector('#saved-domain').textContent=domain(fields.url);
    if (!demo) void requestPreview(fields.url).catch(()=>{});
    status.textContent = 'Enlace guardado. Puedes abrir tu biblioteca o cerrar este panel.';
    status.focus({ preventScroll: true });
  } catch (problem) { showError(problem); }
  finally { lock(false); }
});
document.querySelector('#open-saved').addEventListener('click',()=>api.tabs.create({url:api.runtime.getURL('index.html')+(savedRoute||'')}));
document.querySelector('#capture-another').addEventListener('click',()=>{document.querySelector('#capture-success').hidden=true;form.hidden=false;field('url').value='';field('title').value='';editDraft={url:'',title:''};editing(true);field('url').focus();});
document.querySelector('#open-library').addEventListener('click', async () => {
  await api.tabs.create({ url: api.runtime.getURL('index.html') + (savedRoute || '') });
});

try {
  if(!demo&&!previewAvailable())throw new Error('Extension context required');
  workspace = demo ? emptyWorkspace() : await readLibrary();
  const preferences = await api.storage.local.get('lastDestination');
  const destination = preferences.lastDestination || {};
  refreshOrganizations(destination.organizationId, destination.spaceId, destination.collectionId);
  let page;
  if (sessionKey?.startsWith('capture:')) page = (await api.storage.session.get(sessionKey))[sessionKey];
  else page = (await api.tabs.query({ active: true, currentWindow: true }))[0];
  if (webUrl(page?.url)) { field('url').value = page.url; field('title').value = page.title || ''; }
  status.textContent = field('url').value ? 'Elige dónde guardar esta página.' : 'Pega una URL. Las páginas internas del navegador no se pueden guardar.';
  status.tabIndex = -1;
  form.hidden = false;
  void renderPage();
  if (!field('url').value) {editDraft={url:'',title:''};editing(true);field('url').focus();}
} catch {
  status.classList.remove('sr-only');
  status.textContent = 'No se pudo abrir la biblioteca. Vuelve a abrir el panel o la extensión.';
}
