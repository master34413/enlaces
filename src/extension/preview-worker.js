import { tr } from '../i18n.js';
import { rememberIcons, bundledIcon } from '../local-icons.js';
import { extension as api } from './platform.js';
import { previewMetadata, publicPreviewUrl, videoCover } from '../preview-metadata.js';
import { readPreview, savePreview } from '../preview-cache.js';
const allowed = url => api.permissions.contains({origins:['https://' + new URL(url).hostname + '/*']});
const jobs = new Map();
async function limitedFetch(url, limit, signal, headOnly = false) {
  const response = await fetch(url, { redirect:'error', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', signal });
  if (!response.ok || !publicPreviewUrl(response.url)) throw new Error(tr("El sitio no permitió obtener la vista previa."));
  if (!headOnly && Number(response.headers.get('content-length')) > limit) throw new Error(tr("La vista previa es demasiado grande."));
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (headOnly && size + value.length >= limit) {
        chunks.push(value.slice(0, limit-size));
        break;
      }
      size += value.length;
      if (size > limit) throw new Error(tr("La vista previa es demasiado grande."));
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return { blob:new Blob(chunks, {type:response.headers.get('content-type') || ''}), url:response.url };
}
async function fetchPreview(url) {
  if (!publicPreviewUrl(url)) throw new Error(tr("No se pueden obtener imágenes de esta dirección."));
  if (!await allowed(url)) throw new Error(tr("Activa el permiso de vistas previas para consultar los sitios."));
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
  try {
    const fallback = videoCover(url);
    const page = await limitedFetch(publicPreviewUrl(url), 1024 * 1024, controller.signal, true)
      .catch(error => { if (!fallback) throw error; return {blob:new Blob([],{type:'text/html'}),url}; });
    if (!/text\/html|application\/xhtml\+xml/i.test(page.blob.type)) throw new Error(tr("El enlace no es una página con vista previa."));
    const meta = previewMetadata(await page.blob.text(), page.url);
    // Reuse only the approved origin. A missing icon must not delay the cover request.
    const iconJob = !bundledIcon(url) && cacheSiteIcon(url,meta.favicon || new URL('/favicon.ico',url).href,
      AbortSignal.any([controller.signal, AbortSignal.timeout(3000)])).catch(()=>{});
    const previous = await readPreview(url);
    const needsOrigin = meta.image && !await allowed(meta.image) ? new URL(meta.image).hostname : '';
    const cover = meta.image && !needsOrigin
      ? await fetchCover(meta.image, controller.signal).catch(() => null) : null;
    await iconJob;
    if (!cover && !meta.title && !meta.description && needsOrigin) return {ok:false,needsOrigin};
    if (!cover && !meta.title && !meta.description) throw new Error(tr("El sitio no permitió obtener la vista previa."));
    const record = {url, blob:cover || previous?.blob, title:meta.title || previous?.title, description:meta.description || previous?.description};
    await savePreview(record);
    const channel = new BroadcastChannel('enlaces-previews'); channel.postMessage({url}); channel.close();
    return {ok:true,title:record.title,hasImage:Boolean(record.blob),needsOrigin};
  } catch (error) {
    if (error.name === 'AbortError') throw new Error(tr("El sitio tardó demasiado. Puedes volver a intentarlo."));
    if (error instanceof TypeError) throw new Error(tr("No se pudo consultar el sitio. Puede requerir sesión o bloquear las vistas previas."));
    throw error;
  } finally { clearTimeout(timer); }
}
api.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== api.runtime.id || message?.type !== 'preview:fetch') return;
  const url = message.url;
  if (typeof url !== 'string' || url.length > 4096) { respond({ok:false,error:tr("Dirección no válida.")}); return; }
  if (!jobs.has(url)) {
    if (jobs.size >= 2) { respond({ok:false,error:tr("Ya hay vistas previas cargando. Vuelve a intentarlo en unos segundos.")}); return; }
    jobs.set(url, fetchPreview(url).finally(() => jobs.delete(url)));
  }
  jobs.get(url).then(respond, error => respond({ok:false,error:error.message || tr("No se pudo obtener la imagen.")}));
  return true;
});

async function fetchCover(url, signal) {
    const image = await limitedFetch(url, 5 * 1024 * 1024, signal);
    if (!/^image\/(png|jpe?g|webp|gif|avif)(;|$)/i.test(image.blob.type)) throw new Error(tr("El formato de imagen no es compatible."));
    const bitmap = await createImageBitmap(image.blob);
    try {
      if (bitmap.width * bitmap.height > 16000000) throw new Error(tr("La imagen tiene dimensiones demasiado grandes."));
      const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width*scale)), Math.max(1, Math.round(bitmap.height*scale)));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return await canvas.convertToBlob({type:'image/webp',quality:0.82});
    } finally { bitmap.close(); }
}

async function cacheSiteIcon(url, iconUrl, signal) {
  if (new URL(iconUrl).origin !== new URL(url).origin) iconUrl = new URL('/favicon.ico',url).href;
  const {blob} = await limitedFetch(iconUrl, 192 * 1024, signal);
  if (!/^image\/(png|jpe?g|webp|gif|avif|x-icon|vnd\.microsoft\.icon)(;|$)/i.test(blob.type)) return;
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = new OffscreenCanvas(32,32);
    canvas.getContext('2d').drawImage(bitmap,0,0,32,32);
    const png = await canvas.convertToBlob({type:'image/png'});
    const bytes = new Uint8Array(await png.arrayBuffer());
    await rememberIcons([{url,favIconUrl:'data:image/png;base64,' + btoa(String.fromCharCode(...bytes))}]);
  } finally { bitmap.close(); }
}
