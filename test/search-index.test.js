import test from 'node:test';
import assert from 'node:assert/strict';
import { allLinks, matches, makeSpace } from '../src/library.js';
import { invalidateSearch, searchLinks, warmSearch } from '../src/search-index.js';
import { assignTagNames, linkTags, renameTag, removeTag, restoreTag } from '../src/tags.js';
import { convertCollection, moveCollection, quickLink, transferLink, undoCollectionChange, orderedLinks } from '../src/collection-actions.js';

function fixture() {
  return { tags: [{ id: 't', name: 'Investigación' }], spaces: [
    { id: 'personal', name: 'Personal', collections: [
      { id: 'a', name: 'Diseño', links: [
        { id: 'x', title: 'Guía de interfaces 10', url: 'https://example.com/design', tagIds: ['t'], meta: { notes: 'Lectura pendiente' } },
        { id: 'y', title: 'Vídeo', url: 'https://youtube.com/watch?v=123', meta: { note: 'Accesibilidad' } },
      ] }, { id: 'b', name: 'Lectura', links: [] },
    ] }, makeSpace('Trabajo', 'work'),
  ] };
}
const ids = (items) => items.map(({ link }) => link.id);
test('cached search preserves accents, multiple terms, notes, URLs, tags, order and scoped candidates', () => {
  const org = fixture();
  for (let repeat = 0; repeat < 2; repeat++) for (const query of ['GUIA diseno', 'investigacion pendiente', 'youtube 123', 'accesibilidad', 'missing', '   ']) {
    const expected = allLinks(org).filter(({ link, space, collection }) => matches(query, link.title, link.url, space.name, collection.name, link.meta?.note, link.meta?.notes,
      ...(link.tagIds || []).map((id) => org.tags.find((tag) => tag.id === id)?.name)));
    assert.deepEqual(ids(searchLinks(org, query)), ids(expected));
  }
  assert.deepEqual(ids(searchLinks(org, 'personal', [allLinks(org)[1]])), ['y']);
  assert.deepEqual(searchLinks(org, 'personal', []), []);
});
test('tag assignment, rename, deletion and restoration invalidate previously searched text', () => {
  const org = fixture(), link = org.spaces[0].collections[0].links[0];
  assert.deepEqual(ids(searchLinks(org, 'investigacion')), ['x']);
  renameTag(org, 't', 'Favoritos');
  assert.deepEqual(ids(searchLinks(org, 'investigacion')), []);
  assert.deepEqual(ids(searchLinks(org, 'favoritos')), ['x']);
  const removed = removeTag(org, 't');
  assert.deepEqual(ids(searchLinks(org, 'favoritos')), []);
  restoreTag(org, removed);
  assert.deepEqual(ids(searchLinks(org, 'favoritos')), ['x']);
  assignTagNames(org, link, ['Nuevo']);
  assert.deepEqual(ids(searchLinks(org, 'favoritos')), []);
  assert.deepEqual(ids(searchLinks(org, 'nuevo')), ['x']);
});
test('moves, conversion, capture and undo refresh location text and search sequence', () => {
  const org = fixture();
  searchLinks(org, 'diseno');
  const transfer = transferLink(org, 'x', 'b');
  assert.deepEqual(ids(searchLinks(org, 'diseno')), ['y']);
  assert.deepEqual(ids(searchLinks(org, 'lectura')), ['x']);
  undoCollectionChange(org, transfer);
  assert.deepEqual(ids(searchLinks(org, 'diseno')), ['x', 'y']);
  const moved = moveCollection(org, 'a', 'work', 'Recursos');
  assert.deepEqual(ids(searchLinks(org, 'personal')), []);
  assert.deepEqual(ids(searchLinks(org, 'trabajo recursos')), ['x', 'y']);
  undoCollectionChange(org, moved);
  const converted = convertCollection(org, 'a', 'Nuevo espacio');
  assert.deepEqual(ids(searchLinks(org, 'nuevo espacio sin clasificar')), ['x', 'y']);
  undoCollectionChange(org, converted);
  const added = quickLink(org, 'a', { url: 'https://new.example/test' });
  assert.equal(searchLinks(org, 'new.example').length, 1);
  undoCollectionChange(org, added);
  assert.equal(searchLinks(org, 'new.example').length, 0);
});
test('snapshots and organizations are isolated; explicit invalidation updates edited title and URL', () => {
  const org = fixture(), other = structuredClone(org);
  searchLinks(org, 'guia');
  other.spaces[0].collections[0].links[0].title = 'Otro título';
  assert.equal(searchLinks(other, 'guia').length, 0);
  assert.equal(searchLinks(org, 'guia').length, 1);
  org.spaces[0].collections[0].links[0].title = 'Actualizado';
  org.spaces[0].collections[0].links[0].url = 'https://updated.example/';
  invalidateSearch(org);
  assert.equal(searchLinks(org, 'guia').length, 0);
  assert.equal(searchLinks(org, 'actualizado updated.example').length, 1);
});
test('row tag catalog reflects assignments, rename, removal and restoration without a full link index', () => {
  const org = fixture(), link = org.spaces[0].collections[0].links[0];
  assert.deepEqual(linkTags(org, {}).map((tag) => tag.name), []);
  assert.deepEqual(linkTags(org, link).map((tag) => tag.name), ['Investigación']);
  renameTag(org, 't', 'Nuevo nombre');
  assert.deepEqual(linkTags(org, link).map((tag) => tag.name), ['Nuevo nombre']);
  const removed = removeTag(org, 't');
  assert.deepEqual(linkTags(org, link), []);
  restoreTag(org, removed);
  assert.deepEqual(linkTags(org, link).map((tag) => tag.name), ['Nuevo nombre']);
});
test('background warming yields, coalesces jobs and abandons invalidated snapshots', () => {
  const org = fixture(), queue = [];
  let tick = 0;
  const schedule = (work) => queue.push(work), clock = () => tick += 3;
  warmSearch(org, schedule, clock);
  warmSearch(org, schedule, clock);
  assert.equal(queue.length, 1);
  queue.shift()();
  assert.equal(queue.length, 1, 'remaining records are deferred to another task');
  invalidateSearch(org);
  org.spaces[0].collections[0].links[0].title = 'Editado';
  queue.shift()();
  assert.equal(queue.length, 0, 'invalidated jobs stop instead of rebuilding old text');
  warmSearch(org, schedule, clock);
  let jobs = 0;
  while (queue.length) { queue.shift()(); assert.ok(++jobs < 10); }
  assert.equal(searchLinks(org, 'guia').length, 0);
  assert.equal(searchLinks(org, 'editado').length, 1);
});
test('optimized title/domain ordering preserves Spanish numeric ordering and stable ties', () => {
  const links = ['Árbol 10', 'arbol 2', 'ÁRBOL 2', 'Zeta', 'Ñandú'].map((title, i) => ({ id: i, title, url: `https://sitio${5 - i}.example/` }));
  for (const sortMode of ['title', 'domain']) {
    const value = (link) => sortMode === 'title' ? link.title : new URL(link.url).hostname;
    const expected = [...links].sort((a, b) => value(a).localeCompare(value(b), 'es', { sensitivity: 'base', numeric: true }));
    assert.deepEqual(orderedLinks({ links, sortMode }), expected);
    assert.deepEqual(links.map((link) => link.id), [0, 1, 2, 3, 4]);
  }
});
