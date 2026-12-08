import { previewCatalog, readPreview } from './preview-cache.js';
const catalog = new Map(), images = new Map();
export const previewAvailable = () => location.protocol === 'chrome-extension:' && Boolean(globalThis.chrome?.runtime?.id);
export const previewInfo = url => catalog.get(url);
export async function refreshPreviewCatalog() {
  const rows = await previewCatalog().catch(() => []);
  catalog.clear(); for (const row of rows) catalog.set(row.url, row);
}
export async function hydratePreviews(root = document) {
  for (const [image, source] of images) if (!image.isConnected) { URL.revokeObjectURL(source); images.delete(image); }
  await Promise.all([...root.querySelectorAll('img[data-preview-url]')].map(async image => {
    if (image.dataset.hydrating) return;
    image.dataset.hydrating = 'true';
    const record = await readPreview(image.dataset.previewUrl).catch(() => null);
    if (!image.isConnected || !record?.blob) { delete image.dataset.hydrating; return; }
    const source = URL.createObjectURL(record.blob);
    const previous = images.get(image); if (previous) URL.revokeObjectURL(previous);
    images.set(image, source); image.src = source;
  }));
}
export async function requestPreview(url, { ask = false } = {}) {
  if (!previewAvailable()) return {ok:false,error:'Las vistas previas automáticas están disponibles en la extensión.'};
  const origins = ['http://*/*','https://*/*'];
  try {
    // Request first, before any asynchronous work, to retain the user gesture.
    if (ask) {
      if (!await chrome.permissions.request({origins})) return {ok:false,error:'No se concedió el permiso. Puedes guardar el enlace sin imagen.'};
      await chrome.storage.local.set({previewEnabled:true});
    } else {
      const {previewEnabled} = await chrome.storage.local.get('previewEnabled');
      if (!previewEnabled || !await chrome.permissions.contains({origins})) return {ok:false,skipped:true};
    }
    return await chrome.runtime.sendMessage({type:'preview:fetch',url}) || {ok:false,error:'La extensión no pudo completar la vista previa.'};
  }
  catch { return {ok:false,error:'No se pudo obtener la imagen. Puedes volver a intentarlo.'}; }
}
export function watchPreviews(onChange) {
  const channel = new BroadcastChannel('enlaces-previews');
  channel.addEventListener('message', async () => { await refreshPreviewCatalog(); onChange(); });
  return channel;
}
