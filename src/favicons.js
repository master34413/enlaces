import { webUrl } from './library.js';

export function faviconSource(url) {
  if (!webUrl(url)) return '';
  // Request only the site's icon, without its saved path, query, or fragment.
  return new URL('/favicon.ico', url).href;
}

export function setupFavicons() {
  document.addEventListener('load', (event) => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.classList.contains('site-favicon')) {
      image.classList.add('loaded');
    }
  }, true);
  document.addEventListener('error', (event) => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.classList.contains('site-favicon')) {
      image.hidden = true;
    }
  }, true);
}
