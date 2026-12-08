import '../style.css';
import './popup.css';
import { readLibrary, writeLibrary } from '../storage.js';
import { findSpace, makeSpace, newId, webUrl } from '../library.js';
import { findOrganization, makeOrganization, organizationRoute } from '../organizations.js';
import { checkedName } from '../collection-actions.js';
import { mountTagEditor } from '../tag-editor.js';
import { capturePage } from './capture.js';

const form = document.querySelector('#capture-form');
const status = document.querySelector('#capture-status');
const error = document.querySelector('#capture-error');
const search = document.querySelector('#capture-search');
const createPanel = document.querySelector('#capture-create');
let workspace, editor, createKind, busy = false, savedRoute;
const api = globalThis.chrome;
const sessionKey = new URLSearchParams(location.search).get('capture');
const channel = new BroadcastChannel('enlaces-library');
const field = name => form.elements.namedItem(name);
const organization = () => findOrganization(workspace, field('organization').value);
const space = () => findSpace(organization(), field('space').value);

function options(select, entries, selected) {
  select.replaceChildren(...entries.map(entry => new Option(entry.name, entry.id)));
  if (entries.some(entry => entry.id === selected)) select.value = selected;
}
function refreshCollections(selected = field('collection').value) {
  const needle = search.value.trim().toLocaleLowerCase('es');
  options(field('collection'), (space()?.collections || []).filter(col => !needle || col.id === selected || col.name.toLocaleLowerCase('es').includes(needle)), selected);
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

field('organization').addEventListener('change', () => {
  refreshSpaces();
  editor = mountTagEditor(document.querySelector('#capture-tags'), organization());
});
field('space').addEventListener('change', () => { search.value = ''; refreshCollections(); });
search.addEventListener('input', () => refreshCollections());
document.querySelectorAll('[data-create]').forEach(button => button.addEventListener('click', () => {
  createKind = button.dataset.create;
  document.querySelector('#create-label').textContent = `Nombre de ${ {organization:'la organización',space:'el espacio',collection:'la colección'}[createKind] }`;
  createPanel.hidden = false;
  document.querySelector('#create-name').value = '';
  document.querySelector('#create-name').focus();
}));
document.querySelector('#create-cancel').addEventListener('click', () => { createPanel.hidden = true; });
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
    workspace = await writeLibrary(current => {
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
    createPanel.hidden = true; broadcast();
    status.textContent = 'Destino creado. Ya puedes guardar el enlace.';
  } catch (problem) { showError(problem); }
  finally { lock(false); }
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const destination = { organizationId: field('organization').value, spaceId: field('space').value, collectionId: field('collection').value };
  let fields;
  try { fields = { ...destination, url: field('url').value.trim(), title: field('title').value.trim(), tagNames: editor.names() }; }
  catch (problem) { showError(problem); return; }
  lock(true); error.hidden = true;
  try {
    workspace = await writeLibrary(current => { capturePage(current, fields); });
    savedRoute = organizationRoute(destination.organizationId, 'collection', destination.collectionId);
    broadcast();
    // Optional preferences must never turn a successful save into a retry.
    await api.storage.local.set({ lastDestination: destination }).catch(() => {});
    if (sessionKey) await api.storage.session.remove(sessionKey).catch(() => {});
    form.hidden = true;
    status.textContent = 'Enlace guardado. Puedes abrir tu biblioteca o cerrar este panel.';
    status.focus({ preventScroll: true });
  } catch (problem) { showError(problem); }
  finally { lock(false); }
});
document.querySelector('#open-library').addEventListener('click', async () => {
  await api.tabs.create({ url: api.runtime.getURL('index.html') + (savedRoute || '') });
});

try {
  workspace = await readLibrary();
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
  if (!field('url').value) field('url').focus();
} catch {
  status.textContent = 'No se pudo abrir la biblioteca. Vuelve a abrir el panel o la extensión.';
}
