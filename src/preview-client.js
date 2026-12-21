import { tr } from './i18n.js';
import { publicPreviewUrl } from './preview-metadata.js';
import { extension } from './extension/platform.js';
import { previewCatalog, readPreview } from './preview-cache.js';
const catalog = new Map(), images = new Map();
export const previewAvailable = () => Boolean(extension);
export const previewInfo = url => catalog.get(url);
export async function refreshPreviewCatalog() {
  const rows = await previewCatalog().catch(() => []);
  catalog.clear(); for (const row of rows) catalog.set(row.url, row);
}
let observer;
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
      if (!(await extension.storage.local.get(key))[key]) return {ok:false,skipped:true};
    }
    if (!await extension.permissions.contains({origins:[origin]})) return {ok:false,skipped:true};
    return await extension.runtime.sendMessage({type:'preview:fetch',url}) || {ok:false,error:tr("La extensión no pudo completar la vista previa.")};
  }
  catch { return {ok:false,error:tr("No se pudo obtener la imagen. Puedes volver a intentarlo.")}; }
}
export function watchPreviews(onChange) {
  const channel = new BroadcastChannel('enlaces-previews');
  channel.addEventListener('message', async () => { await refreshPreviewCatalog(); onChange(); });
  return channel;
}
