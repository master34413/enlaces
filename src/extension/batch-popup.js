import {uiFragment} from '../ui-fragment.js';
import { tr } from '../i18n.js';
import { recordCollection } from '../collection-access.js';
import { gecko } from './platform.js';
import { bundledIcon, inlineIcon, rememberIcons } from '../local-icons.js';
import { icon } from '../icons.js';
import { prepareBatch, batchURLSet, queryBatchTabs } from './batch-capture.js';
import { webUrl, newId } from '../library.js';

const radioGroup = (name, legend, options) => `<fieldset class="capture-segments"><legend class="sr-only">${legend}</legend>${options.map(([value,label],i)=>`<label><input type="radio" name="${name}" value="${value}" ${i ? '' : 'checked'}><span class="segment-check" aria-hidden="true">✓</span><span>${label}</span></label>`).join('')}</fieldset>`;

export function mountBatchCapture({ api, demo, form, field, getWorkspace, getOrganization, resetDestination, reload, showError, editing, onModeChange = () => {} }) {
  let active = false, sourceWindowId, tabs = [], selected = new Set(), limit = 20, loading = false, sending = false;
  let pendingCommand, pageModeDestination, draft;
  const rowCache = new Map();
  let modeGeneration = 0;
  form.prepend(uiFragment(radioGroup('captureMode',tr("Qué guardar"), [['current',tr("Pestaña actual")],['window',tr("Guardar pestañas")]])));
  const page = form.querySelector('.capture-page');
  page.after(uiFragment(`<section id="batch-summary" class="capture-page" hidden aria-label="${tr("Pestañas abiertas")}"><div class="batch-summary-actions"><strong id="batch-count"></strong><button type="button" id="batch-choose" aria-expanded="false" aria-controls="batch-list">${tr("Elegir pestañas")}</button></div><div role="status"><div id="batch-selection"></div><small id="batch-skips"></small></div><button type="button" id="batch-view-existing" hidden>${tr("Ver enlaces guardados →")}</button><div id="batch-list" hidden aria-label="${tr("Elegir pestañas")}"><div class="batch-picker-header"><button type="button" id="batch-back" aria-label="${tr("Volver sin cambiar selección")}">${tr("← Volver")}</button><h2>${tr("Elegir pestañas")}</h2><label class="capture-search"><span class="batch-search-icon" aria-hidden="true">${icon('search')}</span><input id="batch-search" type="search" aria-label="${tr("Buscar pestañas")}" placeholder="${tr("Buscar por título o dominio…")}" autocomplete="off"></label><div class="batch-list-tools"><button type="button" id="batch-all">${tr("Quitar selección")}</button><small id="batch-draft-count" role="status"></small></div></div><div id="batch-scroll"><div id="batch-rows"></div><p id="batch-empty" hidden>${tr("No hay pestañas que coincidan.")}</p><button type="button" id="batch-more" hidden>${tr("Mostrar 20 más")}</button></div><div class="batch-picker-footer"><small id="batch-help"></small><button type="button" class="button primary" id="batch-done">${tr("Usar pestañas")}</button></div></div></section>`));
  const collection = field('collection').closest('.field');
  collection.before(uiFragment(`<div id="batch-destination-mode" hidden><span class="batch-field-label">${tr("Colección")}</span>${radioGroup('collectionMode',tr("Tipo de colección"),[['existing',tr("Existente")],['new',tr("Nueva colección")]])}</div>`));
  collection.after(uiFragment(`<label id="batch-new-name" class="field" hidden><span>${tr("Nombre de la colección")}</span><input name="newCollectionName" maxlength="120" placeholder="${tr("Inspiración web")}" autocomplete="off"></label>`));
  form.append(uiFragment(`<div id="batch-result" role="status" tabindex="-1" hidden><strong></strong><p></p><button type="button" class="button" id="batch-open">${tr("Ver colección")}</button></div>`));
  const $ = selector => form.querySelector(selector);
  const summary = $('#batch-summary'), list = $('#batch-list'), submit = $('#capture-submit');
  const rows = $('#batch-rows');
  let savedRoute;
  const chosen = () => tabs.filter(tab => selected.has(tab.id));
  const fold = value => String(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es');
  const filtered = () => { const needle=fold($('#batch-search').value); return tabs.filter(tab=>fold(`${tab.title} ${new URL(tab.url).hostname}`).includes(needle)); };
  const resetScroll=()=>{document.querySelector('#capture-main').scrollTop=0;document.scrollingElement.scrollTop=0;document.body.scrollTop=0;};
  function finishSelection(confirm) {
    if(confirm)selected=new Set(draft);
    draft=undefined;list.hidden=true;form.removeAttribute('data-selecting');
    $('#batch-choose').setAttribute('aria-expanded','false'); render(); resetScroll(); $('#batch-choose').focus({preventScroll:true});
  }

  const destinationKind = () => form.querySelector('[name=collectionMode]:checked').value;
  let indexedOrganization, indexedCollection, urlIndex;
  const preview = () => {
    const org=getOrganization();
    const collectionId = destinationKind() === 'existing' ? field('collection').value : undefined;
    if(org!==indexedOrganization || collectionId!==indexedCollection) { indexedOrganization=org; indexedCollection=collectionId; urlIndex=batchURLSet(org,collectionId); }
    return prepareBatch(org,chosen(),urlIndex);
  };
  // Older builds keyed drafts by window. New requests must survive a change
  // of window IDs across browser restarts and concurrent popup instances.
  let recoveryKey, recoveredSnapshot;
  const sessionSlot = () => `batch-window:${sourceWindowId}`;
  const key = () => recoveryKey || `organum:batch:${pendingCommand.requestId}`;
  function render() {
    form.dataset.captureMode = active ? 'window' : 'current';
    page.hidden = active; summary.hidden = !active;
    $('#batch-destination-mode').hidden = !active;
    const creating = active && destinationKind() === 'new';
    collection.hidden = creating; $('#batch-new-name').hidden = !creating;
    field('newCollectionName').disabled = !creating || sending;
    if (active) {
      const org = getOrganization(), space = org?.spaces.find(s=>s.id===field('space').value);
      const name = creating ? field('newCollectionName').value.trim() : space?.collections.find(c=>c.id===field('collection').value)?.name;
      $('#destination-path').textContent = name && org && space ? `${org.name} / ${space.name} / ${name}` : tr("Elige una colección o crea una nueva.");
      form.querySelector('.capture-footer small').textContent = tr("Las pestañas seguirán abiertas.");
    }
    onModeChange(active);
    if (!active) { submit.disabled = sending; form.querySelector('.capture-footer small').textContent=tr("Se guarda en este navegador."); return; }
    const count = chosen().length, info = preview();
    const kind = gecko ? (tabs.length === 1 ? tr("pestaña normal") : tr("pestañas normales"))
      : (tabs.length === 1 ? tr("pestaña web") : tr("pestañas web"));
    $('#batch-count').textContent = loading ? tr("Leyendo pestañas…") : tr("{0} {1} de esta ventana", tabs.length, kind);
    if (recoveredSnapshot) $('#batch-count').textContent = tr("Selección recuperada del lote anterior");
    const selectedLabel = count === 1 ? tr("1 seleccionada") : tr("{0} seleccionadas", count);
    const n = info.accepted.length;
    const known = !creating && Boolean(field('collection').value);
    const result = known ? (n === 1 ? tr("1 enlace nuevo") : tr("{0} enlaces nuevos", n))
      : (n === 1 ? tr("1 enlace único") : tr("{0} enlaces únicos", n));
    $('#batch-selection').textContent = loading ? '' : selectedLabel + ' · ' + result;
    $('#batch-skips').textContent = [
      info.skippedRepeated && (info.skippedRepeated === 1 ? tr("1 repetida") : tr("{0} repetidas",info.skippedRepeated)),
      info.skippedExisting && tr("{0} ya en la colección",info.skippedExisting),
      info.skippedInvalid && tr("{0} no válidas",info.skippedInvalid)
    ].filter(Boolean).join(' · ');
    $('#batch-help').textContent = draft?.size ? tr("Las pestañas seguirán abiertas.") : tr("Selecciona al menos una pestaña");
    submit.textContent = sending ? tr("Guardando pestañas…") : !info.accepted.length ? (count ? tr("Ya están en esta colección") : tr("Selecciona al menos una pestaña")) : creating ? tr("Crear colección y guardar") : info.accepted.length===1 ? tr("Guardar 1 enlace") : tr("Guardar {0} enlaces", info.accepted.length);
    submit.disabled = loading || sending || (!pendingCommand && (!info.accepted.length || (creating ? !field('newCollectionName').value.trim() : !field('collection').value)));
    if(draft){const visible=filtered(),all=visible.length>0&&visible.every(t=>draft.has(t.id));$('#batch-all').textContent=$('#batch-search').value ? (all?tr('Quitar selección de resultados'):tr('Seleccionar resultados')) : (all?tr('Quitar selección'):tr('Seleccionar todos'));$('#batch-all').disabled=!visible.length;$('#batch-draft-count').textContent=tr("{0} de {1} seleccionadas", draft.size, tabs.length);$('#batch-done').textContent=!draft.size ? tr('Usar selección') : tr("Usar {0} {1}", draft.size, draft.size===1?tr("pestaña"):tr("pestañas"));$('#batch-done').disabled=!draft.size;}
    $('#batch-choose').disabled = loading || sending;
    $('#batch-view-existing').hidden = !count || Boolean(info.accepted.length) || loading;
  }
  function renderRows() {
    const visible=filtered();
    const wanted=visible.slice(0,limit).map(tab => {
      let row=rowCache.get(tab.id);
      if(!row){
        row = document.createElement('label'); row.className = 'batch-tab-row';
        const check = document.createElement('input'); check.type = 'checkbox'; check.dataset.tabId = String(tab.id);
        const mark=document.createElement('span');mark.className='batch-tab-icon';mark.textContent=new URL(tab.url).hostname.slice(0,1).toUpperCase();
        const source = gecko ? bundledIcon(tab.url) || inlineIcon(tab.favIconUrl) : webUrl(tab.favIconUrl);
        if(source){const img=document.createElement('img');img.src=source;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove(),{once:true});mark.append(img);}
        const copy = document.createElement('span'), title = document.createElement('strong'), url = document.createElement('small');
        title.textContent = tab.title || new URL(tab.url).hostname; url.textContent = new URL(tab.url).hostname;
        row.title = `${tab.title || ''}\n${tab.url}`; copy.append(title,url); row.append(check,mark,copy);rowCache.set(tab.id,row);
      }
      row.querySelector('input').checked=(draft||selected).has(tab.id);return row;
    });
    wanted.forEach((row,index)=>{if(rows.children[index]!==row)rows.insertBefore(row,rows.children[index]||null);});
    while(rows.children.length>wanted.length)rows.lastElementChild.remove();
    $('#batch-empty').hidden=visible.length>0;
    $('#batch-more').hidden = limit >= visible.length;
    render();
  }
  async function changeMode() {
    const generation=++modeGeneration;
    $('#capture-error').hidden=true;
    const desired = form.querySelector('[name=captureMode]:checked').value === 'window';
    if (desired && !demo) {
      // Start the request directly in the change gesture; do not await another API first.
      const granted = await api.permissions.request({ permissions: ['tabs'] }).catch(() => false);
      if(generation!==modeGeneration)return;
      if (!granted) { form.querySelector('[name=captureMode][value=current]').checked = true;
        showError({ display:true, message:tr("No se concedió acceso a las pestañas. Puedes guardar la pestaña actual.") }); return; }
    }
    active = desired; loading = false; editing(false); $('#batch-result').hidden = true;
    if (!active) {
      recoveredSnapshot = undefined;
      if (pageModeDestination) resetDestination(pageModeDestination);
      render(); submit.textContent = tr("Guardar enlace"); return;
    }
    pageModeDestination = { organizationId: field('organization').value, spaceId: field('space').value, collectionId:field('collection').value };
    tabs = []; selected.clear(); rowCache.clear();
    resetDestination(); loading = true; render();
    try {
      if(!demo && !Number.isInteger(sourceWindowId)) throw new Error('Missing origin window');
      const result = await queryBatchTabs(api, sourceWindowId, gecko && !demo);
      if (generation !== modeGeneration) return;
      tabs = result;
      selected = new Set(tabs.filter(tab=>!tab.hidden).map(tab=>tab.id)); rowCache.clear(); limit = 20; renderRows();
      if (!tabs.length) showError({display:true,message:gecko
        ? tr("Abre una página web en una pestaña normal. Para guardar una anclada, usa «Pestaña actual».")
        : tr("Esta ventana no tiene páginas web para guardar. Abre una página y vuelve a intentarlo.")});
    } catch { if (generation === modeGeneration) showError({display:true,message:tr("No se pudo leer la ventana de origen. Reabre la extensión desde esa ventana.")}); }
    finally { if (generation === modeGeneration) { loading = false; render(); } }
  }
  form.addEventListener('change', event => {
    if (event.target.name === 'captureMode') void changeMode().catch(showError);
    if (event.target.name === 'collectionMode') render();
    if (event.target.dataset.tabId) { const id = Number(event.target.dataset.tabId); const selection=draft||selected;event.target.checked ? selection.add(id) : selection.delete(id); render(); }
    if (['organization','space'].includes(event.target.name) && active) { resetDestination(); render(); }
  });
  field('newCollectionName').addEventListener('input',render);
  $('#batch-choose').onclick = () => {draft=new Set(selected);$('#batch-search').value='';limit=20;list.hidden=false;form.setAttribute('data-selecting','');$('#batch-choose').setAttribute('aria-expanded','true');renderRows();resetScroll();$('#batch-search').focus({preventScroll:true});};
  $('#batch-back').onclick=()=>finishSelection(false);
  $('#batch-done').onclick=()=>finishSelection(true);
  $('#batch-search').addEventListener('input',()=>{limit=20;renderRows();});
  form.addEventListener('keydown',event=>{if(draft&&event.key==='Escape'){event.preventDefault();event.stopPropagation();finishSelection(false);}});
  $('#batch-all').onclick = () => {const visible=filtered(),all=visible.every(tab=>draft.has(tab.id));for(const tab of visible)all?draft.delete(tab.id):draft.add(tab.id);renderRows();};
  $('#batch-scroll').addEventListener('scroll',()=>{const scroller=$('#batch-scroll');if(scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-48&&!$('#batch-more').hidden){limit+=20;renderRows();}});
  $('#batch-more').onclick = () => { limit += 20; renderRows(); };
    $('#batch-view-existing').onclick=()=>api.tabs.create({url:api.runtime.getURL('index.html')+'#org/'+encodeURIComponent(getOrganization().id)+'/collection/'+encodeURIComponent(field('collection').value)});
  $('#batch-open').onclick = () => api.tabs.create({url:api.runtime.getURL('index.html')+savedRoute});
  async function send(command) {
    const response = await api.runtime.sendMessage({type:'organum:capture-batch',command});
    if (!response?.ok) throw Object.assign(new Error(response?.message || tr("No se confirmó el guardado. Reintenta para comprobarlo.")),{display:true,invalid:response?.invalid});
    return response.result;
  }
  async function save(command) {
    $('#capture-error').hidden=true;
    sending = true; render();
    for (const input of form.querySelectorAll('input,select,button')) input.disabled = true;
    try {
      pendingCommand = command;
      if (!recoveryKey) await api.storage.session.set({[sessionSlot()]:key()});
      await api.storage.local.set({[key()]:command});
      if (recoveredSnapshot) await api.storage.local.remove(recoveredSnapshot);
      const result = await send(command);
      if (!demo && !api.extension?.inIncognitoContext && result.insertedIds.length) void recordCollection(result.organizationId,result.collectionId);
      if (gecko && !demo) {
        const saved = new Set(command.pages.map(page => page.url));
        await rememberIcons(chosen().filter(tab => saved.has(tab.url)), api);
      }
      await reload();
      savedRoute = `#org/${result.organizationId}/collection/${result.collectionId}`;
      const notice = $('#batch-result');
      notice.querySelector('strong').textContent = result.insertedIds.length===1 ? tr("1 enlace guardado en {0}", result.collectionName) : tr("{0} enlaces guardados en {1}", result.insertedIds.length, result.collectionName);
      const skipped = result.skippedExisting + result.skippedRepeated;
      notice.querySelector('p').textContent = skipped===1 ? tr("Se omitió 1 enlace repetido en el lote o ya guardado en esta colección. Las pestañas siguen abiertas.") : skipped ? tr("Se omitieron {0} enlaces repetidos en el lote o ya guardados en esta colección. Las pestañas siguen abiertas.", skipped) : tr("Las pestañas siguen abiertas.");
      for(const el of form.children) if(el!==notice)el.hidden = true;
      notice.hidden = false; notice.focus({preventScroll:true});
      await api.storage.local.remove(key()).catch(()=>{}); pendingCommand = undefined;
    } catch (problem) {
      if(problem.invalid) {
        if (recoveryKey || recoveredSnapshot) {
          recoveredSnapshot = key();
          await api.storage.local.set({[recoveredSnapshot]:{...command,needsDestination:true}});
        } else await api.storage.local.remove(key()).catch(()=>{});
        pendingCommand=undefined; recoveryKey=undefined;
        await reload().catch(()=>{});
      }
      showError(problem);
    }
    finally {
      sending = false;
      for (const input of form.querySelectorAll('input,select,button')) input.disabled = false;
      render();
      // The result replaces the form; render must not reveal its sections again.
      if (!$('#batch-result').hidden) for(const el of form.children)if(el!==$('#batch-result'))el.hidden=true;
    }
  }
  return {
    get active() { return active; },
    refresh: render,
    async initialize(page) {
      sourceWindowId = page?.windowId;
      if (sourceWindowId == null) sourceWindowId = (await api.tabs.query({active:true,currentWindow:true}))[0]?.windowId;
      if (sourceWindowId == null && !demo) return;
      if (demo) return;
      const slot = sessionSlot();
      const current = (await api.storage.session.get(slot))[slot];
      const legacy = `organum:batch:${sourceWindowId}`;
      const records = await api.storage.local.get(null);
      const name = current && records[current] ? current : legacy;
      const stored = records[name];
      const failed = Object.keys(records).find(k => k.startsWith('organum:batch:') && records[k]?.needsDestination);
      if (failed && (!stored || stored.needsDestination)) {
        const snapshot = records[failed];
        showError({display:true, message:tr("El destino de un lote anterior ya no está disponible.")});
        const error = $('#capture-error');
        const action = (label, handler) => {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'button'; button.textContent = label;
          button.onclick = handler; error.append(' ', button);
        };
        action(tr("Elegir otro destino"), () => {
          error.hidden = true;
          recoveredSnapshot = failed;
          active = true; editing(false);
          form.querySelector('[name=captureMode][value=window]').checked = true;
          pageModeDestination = {organizationId:field('organization').value, spaceId:field('space').value, collectionId:field('collection').value};
          resetDestination();
          tabs = snapshot.pages.map((item,index)=>({...item,id:index,index}));
          selected = new Set(tabs.map(tab=>tab.id));
          rowCache.clear(); renderRows(); $('#batch-choose').focus();
        });
        action(tr("Descartar lote"), async () => {
          await api.storage.local.remove(failed); error.hidden = true;
        });
        return;
      }
      if (stored?.requestId && Array.isArray(stored.pages)) {
        recoveryKey = name;
        // Replay only this explicit, previously submitted snapshot. Never
        // query a different window to reconstruct a pending selection.
        active = true; editing(false); form.querySelector('[name=captureMode][value=window]').checked=true;
        resetDestination({organizationId:stored.organizationId,spaceId:stored.spaceId,collectionId:stored.destination.collectionId});
        form.querySelector(`[name=collectionMode][value=${stored.destination.kind==='new'?'new':'existing'}]`).checked=true;
        field('newCollectionName').value=stored.destination.name || '';
        tabs=stored.pages.map((page,index)=>({...page,id:index,index}));selected=new Set(tabs.map(tab=>tab.id));
        await save(stored);
        if (recoveredSnapshot) resetDestination();
      }
    },
    async submit() {
      if (sending) return;
      if(!pendingCommand&&!demo&&!recoveredSnapshot){
        if (gecko && !await api.permissions.contains({permissions:['tabs']}).catch(()=>false)) {
          showError({display:true,message:tr("Vuelve a elegir Guardar pestañas para conceder acceso a esta ventana.")});
          return;
        }
        try{
          const current=await queryBatchTabs(api, sourceWindowId, gecko);
          if(chosen().some(tab=>!current.some(item=>item.id===tab.id&&item.url===tab.url))){
            tabs=current;selected=new Set(current.filter(tab=>selected.has(tab.id)).map(tab=>tab.id));rowCache.clear();render();
            showError({display:true,message:tr("Algunas pestañas cambiaron o se cerraron. Revisa la selección antes de guardar.")});return;
          }
        }catch{showError({display:true,message:tr("No se pudo comprobar la ventana de origen. Reabre la extensión.")});return;}
      }
      const command = pendingCommand || { requestId:newId(), organizationId:field('organization').value, spaceId:field('space').value,
        destination:destinationKind()==='new' ? {kind:'new',name:field('newCollectionName').value} : {kind:'existing',collectionId:field('collection').value},
        pages:chosen().map(tab=>({url:tab.url,title:tab.title || ''})) };
      await save(command);
    },
  };
}
