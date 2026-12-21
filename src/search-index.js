import { allLinks } from './library.js';

// One derived index per in-memory organization snapshot. Never cache search results.
// Mutations invalidate it; a newly read IndexedDB snapshot has a different identity.
const indexes = new WeakMap();
export const invalidateSearch = (organization) => indexes.delete(organization);
export const foldSearch = (value) => value.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');

function getIndex(organization) {
  let index = indexes.get(organization);
  if (!index) {
    index = { entries: null, texts: new WeakMap(), tags: new Map((organization.tags || []).map((tag) => [tag.id, tag.name])) };
    indexes.set(organization, index);
  }
  return index;
}
export const searchEntries = (organization) => getIndex(organization).entries ||= allLinks(organization);
function searchableText(index, { link, space, collection }) {
  let haystack = index.texts.get(link);
  if (haystack === undefined) {
    haystack = foldSearch([link.title, link.url, space.name, collection.name, link.meta?.note, link.meta?.notes,
      ...(link.tagIds || []).map((id) => index.tags.get(id))].filter((value) => typeof value === 'string').join(' '));
    index.texts.set(link, haystack);
  }
  return haystack;
}

// Warm outside rendering/input, in <=4 ms slices. A replaced/edited snapshot
// abandons its queued work. No persistent cache and no repeated warm jobs.
export function warmSearch(organization, schedule = (work) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: 1000 });
  else setTimeout(work, 16);
}, now = () => performance.now()) {
  const index = getIndex(organization);
  if (index.warming) return;
  index.warming = true;
  let cursor = 0;
  const step = () => {
    if (indexes.get(organization) !== index) return;
    const entries = index.entries ||= allLinks(organization), start = now();
    do {
      if (cursor >= entries.length) return;
      searchableText(index, entries[cursor++]);
    } while (now() - start < 4);
    schedule(step);
  };
  schedule(step);
}

export function searchLinks(organization, query, candidates) {
  const index = getIndex(organization);
  const terms = foldSearch(query.trim()).split(/\s+/);
  const entries = candidates || (index.entries ||= allLinks(organization));
  return entries.filter((item) => {
    const haystack = searchableText(index, item);
    return terms.every((term) => haystack.includes(term));
  });
}
