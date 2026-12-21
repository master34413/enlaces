import { gecko, extension } from './extension/platform.js';
import { bundledIcon, setupLocalIcons } from './local-icons.js';
import { webUrl } from './library.js';

export function faviconSource(url) {
  const local = extension && bundledIcon(url);
  if (gecko || local) return local || '';
  if (!webUrl(url)) return '';
  // Request only the site's icon, without its saved path, query, or fragment.
  return new URL('/favicon.ico', url).href;
}

// A single pixel stretched across the cover gives a solid tint. Drawing only
// (no pixel readback) also works with cross-origin favicons without CORS.
function tintGalleryCover(image) {
  const cover = image.closest('.gallery-cover');
  if (!cover) return;
  const photo = cover.querySelector('img[data-preview-url]');
  if (photo?.complete && photo.naturalWidth) return;
  const sample = document.createElement('canvas');
  sample.width = sample.height = 1;
  const ctx = sample.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, 1, 1);
  cover.querySelector('canvas')?.remove();
  cover.prepend(sample);
}

export function setupFavicons() {
  if (extension) setupLocalIcons();
  document.addEventListener('load', (event) => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.classList.contains('site-favicon')) {
      image.hidden = false;
      image.classList.add('loaded');
      tintGalleryCover(image);
    }
  }, true);
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.classList.contains('site-favicon')) {
      image.hidden = true;
      image.classList.remove('loaded');
      image.closest('.gallery-cover')?.querySelector('canvas')?.remove();
    }
  }, true);
}
