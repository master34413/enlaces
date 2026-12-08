import { previewMetadata, publicPreviewUrl } from '../preview-metadata.js';
import { savePreview } from '../preview-cache.js';
const origins = ['http://*/*', 'https://*/*'];
const jobs = new Map();
async function limitedFetch(url, limit, signal) {
  const response = await fetch(url, { credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store', signal });
  if (!response.ok || !publicPreviewUrl(response.url)) throw new Error('El sitio no permitió obtener la vista previa.');
  if (Number(response.headers.get('content-length')) > limit) throw new Error('La vista previa es demasiado grande.');
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw new Error('La vista previa es demasiado grande.');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return { blob:new Blob(chunks, {type:response.headers.get('content-type') || ''}), url:response.url };
}
async function fetchPreview(url) {
  if (!publicPreviewUrl(url)) throw new Error('No se pueden obtener imágenes de esta dirección.');
  if (!await chrome.permissions.contains({origins})) throw new Error('Activa el permiso de vistas previas para consultar los sitios.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
  try {
    const page = await limitedFetch(url, 1024 * 1024, controller.signal);
    if (!/text\/html|application\/xhtml\+xml/i.test(page.blob.type)) throw new Error('El enlace no es una página con vista previa.');
    const meta = previewMetadata(await page.blob.text(), page.url);
    if (!meta.image) throw new Error('Esta página no proporciona una imagen de vista previa.');
    const image = await limitedFetch(meta.image, 5 * 1024 * 1024, controller.signal);
    if (!/^image\/(png|jpe?g|webp|gif)(;|$)/i.test(image.blob.type)) throw new Error('El formato de imagen no es compatible.');
    const bitmap = await createImageBitmap(image.blob);
    try {
      if (bitmap.width * bitmap.height > 16000000) throw new Error('La imagen tiene dimensiones demasiado grandes.');
      const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
      const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width*scale)), Math.max(1, Math.round(bitmap.height*scale)));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await canvas.convertToBlob({type:'image/webp',quality:0.82});
      await savePreview({url,blob,description:meta.description});
    } finally { bitmap.close(); }
    const channel = new BroadcastChannel('enlaces-previews'); channel.postMessage({url}); channel.close();
    return {ok:true};
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('El sitio tardó demasiado. Puedes volver a intentarlo.');
    if (error instanceof TypeError) throw new Error('No se pudo consultar el sitio. Puede requerir sesión o bloquear las vistas previas.');
    throw error;
  } finally { clearTimeout(timer); }
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'preview:fetch') return;
  const url = message.url;
  if (typeof url !== 'string' || url.length > 4096) { respond({ok:false,error:'Dirección no válida.'}); return; }
  if (!jobs.has(url)) {
    if (jobs.size >= 2) { respond({ok:false,error:'Ya hay vistas previas cargando. Vuelve a intentarlo en unos segundos.'}); return; }
    jobs.set(url, fetchPreview(url).finally(() => jobs.delete(url)));
  }
  jobs.get(url).then(respond, error => respond({ok:false,error:error.message || 'No se pudo obtener la imagen.'}));
  return true;
});
