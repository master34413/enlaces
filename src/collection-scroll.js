import {uiFragment} from './ui-fragment.js';
import { findCollection } from './library.js';
import { collectionRows } from './views.js';

export function setupCollectionScroll(app, getLibrary) {
  const positions = new Map();
  const key = (element) => `${element.dataset.org}/${element.dataset.collection}`;
  function remember(element) {
    if (element.closest('[hidden]')) return;
    positions.set(key(element), { top: element.scrollTop, loaded: Number(element.dataset.loaded) });
  }
  function load(element, desired, focusNew = false) {
    const library = getLibrary();
    if (element.dataset.org !== library.id) return;
    const collection = findCollection(library, element.dataset.collection)?.collection;
    if (!collection) return;
    const start = Number(element.dataset.loaded);
    const end = Math.min(collection.links.length, desired || start + 20);
    if (end <= start) return;
    const button = element.querySelector('[data-action="more-card-links"]');
    const markup = collectionRows(library, collection, start, end);
    if (button) button.before(uiFragment(markup));
    else element.append(uiFragment(markup));
    element.dataset.loaded = end;
    if (end === collection.links.length && button) {
      if (focusNew) element.querySelectorAll('.preview-link')[start]?.focus({ preventScroll: true });
      button.remove();
    }
    remember(element);
  }
  app.addEventListener('scroll', (event) => {
    const element = event.target;
    if (!element.classList?.contains('card-links')) return;
    if (element.closest('[hidden]')) return;
    remember(element);
    if (element.scrollHeight - element.clientHeight - element.scrollTop < 80) load(element);
  }, true);
  return {
    load: (button) => load(button.closest('.card-links'), undefined, true),
    loadRegion: (element) => load(element),
    capture: () => app.querySelectorAll('.card-links').forEach(remember),
    restore: () => app.querySelectorAll('.card-links').forEach((element) => {
      if (element.closest('[hidden]')) return;
      const saved = positions.get(key(element));
      if (saved) { load(element, saved.loaded); element.scrollTop = saved.top; }
    }),
    reset: () => positions.clear(),
  };
}
