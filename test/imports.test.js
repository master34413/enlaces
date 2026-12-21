import assert from 'node:assert/strict';
import test from 'node:test';
import { allLinks, emptyLibrary, inboxId, makeBackup, PERSONAL, webUrl } from '../src/library.js';
import { parseImport, planImport } from '../src/imports.js';

const parse = (value) => parseImport(JSON.stringify(value));
const currentToby = {
  product: 'Toby',
  data: {
    spaces: [{
      id: 'toby-chess',
      name: 'Aprender ajedrez',
      collections: [
        {
          id: 'tactics',
          name: 'Tácticas',
          tags: ['Entrenamiento'],
          resources: [
            { id: 'fork', resourceUrl: 'https://lichess.org/training/fork?source=toby#board', title: 'El tenedor', notes: 'Revisar' },
            { id: 'pin', url: 'https://lichess.org/training/pin', title: 'Clavadas' },
          ],
        },
        { id: 'empty', name: 'Club', resources: [] },
      ],
    }],
  },
};

test('previews current Toby data without modifying the library or flattening collections', () => {
  const library = emptyLibrary();
  const result = planImport(library, parse(currentToby));
  assert.equal(library.spaces.length, 1);
  assert.equal(result.total.spaces, 1);
  assert.equal(result.total.collections, 2);
  assert.equal(result.total.links, 2);
  assert.equal(result.preview[0].name, 'Aprender ajedrez');
  assert.deepEqual(result.preview[0].collections.map(({ name, links }) => [name, links]), [
    ['Tácticas', 2], ['Club', 0],
  ]);
  assert.deepEqual(result.preview[0].collections[0].entries[0], {
    title: 'El tenedor', url: 'https://lichess.org/training/fork?source=toby#board',
  });
  const [inbox, collection] = result.next.spaces[1].collections;
  assert.equal(inbox.id, inboxId(result.next.spaces[1].id));
  assert.deepEqual(collection.meta.tags, ['Entrenamiento']);
  assert.deepEqual(collection.links.map(({ title }) => title), ['El tenedor', 'Clavadas']);
  assert.equal(collection.links[0].meta.notes, 'Revisar');
});

test('imports legacy lists into Personal and reports invalid URLs and non-link cards', () => {
  const imported = parse({
    lists: [{ title: 'Lecturas', cards: [
      { customTitle: 'Análisis', link: 'https://example.com/articulo?q=1#p2' },
      { title: 'Nota', notes: 'Sin página' },
      { title: 'No web', url: 'chrome://settings' },
    ] }],
  });
  const result = planImport(emptyLibrary(), imported);
  assert.equal(result.total.spaces, 0);
  assert.equal(result.total.links, 1);
  assert.equal(result.next.spaces[0].id, PERSONAL);
  assert.equal(result.next.spaces[0].collections[1].links[0].url, 'https://example.com/articulo?q=1#p2');
  assert.deepEqual(result.omitted.map(({ reason }) => reason), ['Tarjeta sin URL', 'URL no válida']);
});

test('omits identical links only and does not re-add an imported link after moving it', () => {
  const file = parse({ lists: [
    { title: 'A', cards: [
      { url: 'https://example.com?x=1#first', title: 'A' },
      { url: 'https://example.com?x=1#first', title: 'A' },
      { url: 'https://example.com?x=1#first', title: 'A', note: 'Vista alternativa' },
      { url: 'https://example.com?x=1#second', title: 'A' },
    ] },
    { title: 'B', cards: [{ url: 'https://example.com?x=1#first', title: 'A' }] },
  ] });
  const result = planImport(emptyLibrary(), file);
  assert.equal(result.total.links, 4);
  assert.equal(result.total.duplicates, 1);
  const [inbox, movedFrom] = result.next.spaces[0].collections;
  inbox.links.push(movedFrom.links.shift());
  const repeated = planImport(result.next, file);
  assert.equal(repeated.total.links, 0);
  assert.equal(repeated.total.duplicates, 5);
});

test('keeps collections with different source IDs despite identical names', () => {
  const file = parse({ lists: [
    { id: 'one', title: 'Visual', cards: [{ url: 'https://example.com/1' }] },
    { id: 'two', title: 'Visual', cards: [{ url: 'https://example.com/2' }] },
  ] });
  const result = planImport(emptyLibrary(), file);
  assert.deepEqual(result.next.spaces[0].collections.map(({ name }) => name), ['Sin clasificar', 'Visual', 'Visual (2)']);
  assert.equal(planImport(result.next, file).total.links, 0);
  assert.equal(planImport(result.next, file).total.collections, 0);
});

test('round-trips IDs, locations and metadata with the Enlaces backup', () => {
  const populated = planImport(emptyLibrary(), parse(currentToby)).next;
  const backup = parse(makeBackup(populated));
  const restored = planImport(emptyLibrary(), backup);
  assert.equal(backup.kind, 'Enlaces');
  assert.deepEqual(allLinks(restored.next), allLinks(populated));
  assert.equal(planImport(restored.next, backup).total.links, 0);
});

test('rejects malformed JSON, unrecognized structures and unsafe web addresses', () => {
  assert.throws(() => parseImport('{'), /No se puede leer/);
  assert.throws(() => parse({ records: [] }), /no reconocido/i);
  assert.throws(() => parse({ format: 'enlaces', version: 99, spaces: [] }), /versión/);
  for (const url of ['javascript:alert(1)', 'file:///c:/private', 'https:/bad', 'https://user:pass@example.com', '']) {
    assert.equal(webUrl(url), '');
  }
});

test('preserves distinct URLs when a source reuses a link ID', () => {
  const file = parse({ lists: [{ id: 'collection', title: 'Lecturas', cards: [
    { id: 'reused', url: 'https://example.com/one', title: 'Uno' },
    { id: 'reused', url: 'https://example.com/two', title: 'Dos' },
  ] }] });
  const result = planImport(emptyLibrary(), file);
  assert.equal(result.total.links, 2);
  assert.equal(result.total.duplicates, 0);
  assert.equal(planImport(result.next, file).total.links, 0);
  const changed = parse({ lists: [{ id: 'collection', title: 'Lecturas', cards: [
    { id: 'reused', url: 'https://example.com/three', title: 'Tres' },
  ] }] });
  assert.equal(planImport(result.next, changed).total.links, 1);
});

test('preserves conflicting backup link IDs without dropping either URL', () => {
  const file = parse(makeBackup({ spaces: [{ id: 'personal', name: 'Personal', collections: [
    { id: 'one', name: 'Uno', links: [{ id: 'collision', url: 'https://example.com/one' }] },
    { id: 'two', name: 'Dos', links: [{ id: 'collision', url: 'https://example.com/two' }] },
  ] }] }));
  const result = planImport(emptyLibrary(), file);
  assert.equal(result.total.links, 2);
  const links = allLinks(result.next).map(({ link }) => link);
  assert.equal(new Set(links.map(({ id }) => id)).size, 2);
  assert.equal(planImport(result.next, file).total.links, 0);
});

test('keeps numeric source IDs and separate collections named Sin clasificar', () => {
  const file = parse({ lists: [
    { id: 11, title: 'Sin clasificar', cards: [{ id: 21, url: 'https://example.com/one' }] },
    { id: 12, title: 'Sin clasificar', cards: [{ id: 22, url: 'https://example.com/two' }] },
  ] });
  assert.equal(file.spaces[0].collections[0].id, '11');
  const result = planImport(emptyLibrary(), file);
  assert.equal(result.total.collections, 2);
  assert.deepEqual(result.next.spaces[0].collections.map(({ name }) => name),
    ['Sin clasificar', 'Sin clasificar (2)', 'Sin clasificar (3)']);
  const repeated = planImport(result.next, file);
  assert.equal(repeated.total.collections, 0);
  assert.equal(repeated.total.links, 0);
});

test('restores the reserved inbox by ID while preserving a separate same-name collection', () => {
  const file = parse(makeBackup({ spaces: [{ id: 'personal', name: 'Personal', collections: [
    { id: 'inbox:personal', name: 'Sin clasificar', links: [{ id: 'a', url: 'https://example.com/a' }] },
    { id: 'other', name: 'Sin clasificar', links: [{ id: 'b', url: 'https://example.com/b' }] },
  ] }] }));
  const result = planImport(emptyLibrary(), file);
  assert.equal(result.total.collections, 1);
  assert.equal(result.next.spaces[0].collections[0].links.length, 1);
  assert.equal(result.next.spaces[0].collections[1].links.length, 1);
});

test('allows valid documents over 20 MiB and rejects malformed or non-text input', () => {
  const padding = ' '.repeat(20 * 1024 * 1024 + 1);
  assert.equal(parseImport(padding + '{"spaces":[]}').spaces.length, 0);
  assert.throws(() => parseImport(padding), /JSON/);
  assert.throws(() => parseImport(null), /JSON de texto/);
});

test('reports malformed records and keeps safe links without mutating the destination', () => {
  const file = parseImport('\uFEFF' + JSON.stringify({ spaces: [null, {
    name: 'Revisión', collections: [null, { name: '<img src=x onerror=alert(1)>', resources: [
      null, { url: 'javascript:alert(1)', title: '<script>alert(1)</script>' },
      { url: 'https://example.org/safe', title: '<b>Literal</b>' },
    ] }],
  }] }));
  const destination = emptyLibrary();
  const before = structuredClone(destination);
  const result = planImport(destination, file);
  assert.deepEqual(destination, before);
  assert.equal(result.total.links, 1);
  assert.equal(result.omitted.length, 4);
  assert.equal(result.preview[0].collections[0].entries[0].title, '<b>Literal</b>');
});
