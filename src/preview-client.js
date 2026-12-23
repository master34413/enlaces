import { tr } from './i18n.js';
import { publicPreviewUrl } from './preview-metadata.js';
import { extension } from './extension/platform.js';
import { clearPreviews, previewCatalog, readPreview } from './preview-cache.js';
const catalog = new Map(), images = new Map();
export const previewAvailable = () => Boolean(extension);
export const previewInfo = url => catalog.get(url);
export async function refreshPreviewCatalog() {
  const rows = await previewCatalog().catch(() => []);
  catalog.clear(); for (const row of rows) catalog.set(row.url, row);
}
let observer, missing;
const queue=new Set(), attempts=new Map();
let running=0;
async function drain(){
  if(running>=3 || !queue.size)return;
  const url=queue.values().next().value;
  queue.delete(url);
  running++;
  try{
    if(catalog.get(url)?.hasImage || catalog.get(url)?.updatedAt>Date.now()-86400000 || attempts.get(url)>Date.now())return;
    if(attempts.size>=3000)attempts.delete(attempts.keys().next().value);
    attempts.set(url,Date.now()+86400000);
    for(let i=0;i<3;i++){
      const result=await requestPreview(url);
      if(result.skipped)attempts.delete(url);
      if(result.ok || result.skipped || result.needsOrigin)break;
      if(i<2)await new Promise(done=>setTimeout(done,1500*4**i));
    }
  }finally{running--;void drain()}
}
export async function bindPreviewOptions(root,confirmClear){
  const prefs=await extension.storage.local.get(['autoCovers','localShots']);
  const clear=root.querySelector('[data-clear-previews]');
  const hint=root.querySelector('[data-cover-hint]');
  function updateHint(){
    hint.textContent=root.querySelector('[data-cover-setting="autoCovers"]').checked
      ? tr('Portadas automáticas activadas.')
      : tr('Al activar esta opción, el navegador puede pedir acceso a sitios HTTPS.');
  }
  let pending=false;
  clear.disabled=false;
  clear.onclick=async()=>{
    if(pending || !await confirmClear())return;
    pending=true;clear.disabled=true;
    const status=root.querySelector('[data-cover-status]');
    try{
      await extension.storage.local.set({autoCovers:false});
      root.querySelector('[data-cover-setting="autoCovers"]').checked=false;
      updateHint();queue.clear();
      await clearPreviews();
      catalog.clear();attempts.clear();
      status.textContent=tr('Se borraron las vistas previas.');
    }catch{status.textContent=tr('No se pudo guardar. Vuelve a intentarlo.')}
    finally{pending=false;clear.disabled=false;clear.focus()}
  };
  for(const input of root.querySelectorAll('[data-cover-setting]')){
    const key=input.dataset.coverSetting;
    input.disabled=false;input.checked=Boolean(prefs[key]);
    input.onchange=async()=>{
      if(pending){input.checked=!input.checked;return}
      pending=true;clear.disabled=true;
      const status=root.querySelector('[data-cover-status]');
      try{
        if(key==='autoCovers' && input.checked && !await extension.permissions.request({origins:['https://*/*']})){
          input.checked=false;
          status.textContent=tr('Permite el acceso a sitios HTTPS para obtener portadas.');
          return;
        }
        await extension.storage.local.set({[key]:input.checked});
        updateHint();status.textContent=tr('Ajustes guardados.');
        attempts.clear();
        if(input.checked)hydratePreviews(document);
      }catch{input.checked=!input.checked;status.textContent=tr('No se pudo guardar. Vuelve a intentarlo.')}
      finally{pending=false;clear.disabled=false}
    };
  }
  updateHint();
}
async function loadCover(image) {
  if (images.has(image) || image.dataset.hydrating) return;
  image.dataset.hydrating = 'true';
  const record = await readPreview(image.dataset.previewUrl).catch(() => null);
  delete image.dataset.hydrating;
  if (!image.isConnected || !record?.blob) return;
  const source = URL.createObjectURL(record.blob);
  images.set(image, source);
  image.onload = () => image.classList.toggle('square-cover', image.naturalWidth / image.naturalHeight < 1.3);
  image.onerror = () => image.removeAttribute('src');
  image.src = source;
}

export function hydratePreviews(root = document) {
  if(extension && !extension.extension?.inIncognitoContext){
    missing ||= new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries)if(isIntersecting&&target.isConnected){
        missing.unobserve(target);
        const url=target.dataset.pendingCover;
        if(url && previewOrigin(url)){queue.add(url);void drain()}
      }
    },{rootMargin:'240px'});
    missing.disconnect();
    for(const node of root.querySelectorAll('[data-pending-cover]'))if(node.dataset.pendingCover)missing.observe(node);
  }
  observer ||= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      void loadCover(entry.target);
    }
  }, {rootMargin:'200px'});
  observer.disconnect();
  for (const [image, source] of images) if (!image.isConnected) {
    URL.revokeObjectURL(source);
    images.delete(image);
    image.removeAttribute('src');
  }
  for (const image of root.querySelectorAll('img[data-preview-url]')) if (!images.has(image)) observer.observe(image);
}
export function previewOrigin(url) {
  const safe = publicPreviewUrl(url);
  return safe && 'https://' + new URL(safe).hostname + '/*';
}

export async function allowPreviews(origins, automatic, extra = []) {
  if (!origins.length || !await extension.permissions.request({origins:[...new Set([...origins,...extra])]})) return false;
  await extension.storage.local.set(Object.fromEntries(origins.map(origin => ['preview:' + origin, automatic])));
  return true;
}

export async function requestPreview(url, {manual = false} = {}) {
  if (!previewAvailable()) return {ok:false,skipped:true};
  const origin = previewOrigin(url);
  if (!origin) return {ok:false,skipped:true};
  try {
    if (!manual) {
      const key = 'preview:' + origin;
      const prefs=await extension.storage.local.get([key,'autoCovers']);
      if (extension.extension?.inIncognitoContext || !(prefs.autoCovers ?? prefs[key])) return {ok:false,skipped:true};
    }
    if (!await extension.permissions.contains({origins:[origin]})) return {ok:false,skipped:true};
    return await extension.runtime.sendMessage({type:'preview:fetch',url}) || {ok:false,error:tr("La extensión no pudo completar la vista previa.")};
  }
  catch { return {ok:false,error:tr("No se pudo obtener la imagen. Puedes volver a intentarlo.")}; }
}
export function watchPreviews(onChange) {
  const channel = new BroadcastChannel('enlaces-previews');
  let refresh;
  channel.addEventListener('message', () => {
    clearTimeout(refresh);
    refresh=setTimeout(async()=>{await refreshPreviewCatalog();onChange()},120);
  });
  return channel;
}
