import test from 'node:test';
import assert from 'node:assert/strict';
import { colors, convertCollection, moveCollection, orderedLinks, quickLink, transferLink, undoCollectionChange } from '../src/collection-actions.js';
import { allLinks, inboxId, makeSpace } from '../src/library.js';
import { emptyWorkspace, exportWorkspace, migrateWorkspace, readOrganizationRoute } from '../src/organizations.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';

function fixture() {
  const workspace = emptyWorkspace(), org = workspace.organizations[0], personal = org.spaces[0];
  org.tags = [{ id: 't-design', name: 'Diseño' }];
  personal.collections.push({ id: 'one', name: 'Diseño', color: 'violeta', sortMode: 'manual', sourceKey: 'source-one', links: [
    { id: 'a', title: 'Zeta', url: 'https://example.com/a', tagIds: ['t-design'], meta: { notes: 'Conservar' }, createdAt: '2026-01-01' },
    { id: 'b', title: 'Alfa', url: 'https://example.com/b', createdAt: '2026-02-01' },
    { id: 'c', title: 'Alfa', url: 'https://example.com/c' },
  ] }, { id: 'two', name: 'Lectura', links: [] });
  org.spaces.push(makeSpace('Trabajo', 'work'));
  return { workspace, org, one: personal.collections[1], two: personal.collections[2] };
}
test('moving and reordering preserve identity and undo preserves later title edits', () => {
  const { org, one, two } = fixture();
  const original = structuredClone(one.links[0]);
  const reverse = transferLink(org, 'a', 'two');
  assert.deepEqual(two.links[0], original);
  assert.deepEqual(one.links.map((link) => link.id), ['b', 'c']);
  two.links[0].title = 'Nuevo título';
  undoCollectionChange(org, reverse);
  assert.deepEqual(one.links.map((link) => link.id), ['a', 'b', 'c']);
  assert.equal(one.links[0].title, 'Nuevo título');
  const order = transferLink(org, 'a', 'one', { position: 3, manual: true });
  assert.deepEqual(one.links.map((link) => link.id), ['b', 'c', 'a']);
  undoCollectionChange(org, order);
  assert.deepEqual(one.links.map((link) => link.id), ['a', 'b', 'c']);
});
test('move rejects duplicates, stale targets, invalid positions and undo conflicts without data loss', () => {
  const { org, one, two } = fixture();
  two.links.push({ id: 'duplicate', url: one.links[0].url, title: 'Otro' });
  const before = JSON.stringify(org);
  assert.throws(() => transferLink(org, 'a', 'two'), /ya está/);
  assert.throws(() => transferLink(org, 'a', 'one', { beforeId: 'gone' }), /inserción/);
  assert.throws(() => transferLink(org, 'a', 'one', { position: 0 }), /posición/);
  assert.equal(JSON.stringify(org), before);
  const reverse = transferLink(org, 'b', 'one', { position: 3, manual: true });
  one.links.reverse();
  assert.throws(() => undoCollectionChange(org, reverse), /orden cambió/);
});
test('display sorting is stable, leaves manual order intact and puts missing dates last', () => {
  const { org, one } = fixture();
  one.sortMode = 'title';
  assert.deepEqual(orderedLinks(one).map((link) => link.id), ['b', 'c', 'a']);
  assert.deepEqual(one.links.map((link) => link.id), ['a', 'b', 'c']);
  assert.throws(() => transferLink(org, 'a', 'one', { position: 2 }), /Manual/);
  one.sortMode = 'newest';
  assert.deepEqual(orderedLinks(one).map((link) => link.id), ['b', 'a', 'c']);
  one.sortMode = 'oldest';
  assert.deepEqual(orderedLinks(one).map((link) => link.id), ['a', 'b', 'c']);
});
test('collection moves keep IDs, colors and order and can be undone', () => {
  const { org, one } = fixture();
  const reverse = moveCollection(org, one.id, 'work');
  assert.equal(org.spaces[1].collections[1], one);
  assert.equal(one.color, 'violeta');
  undoCollectionChange(org, reverse);
  assert.equal(org.spaces[0].collections[1], one);
  assert.throws(() => moveCollection(org, inboxId('personal'), 'work'), /disponibles/);
});
test('conversion removes the original collection, routes old links and preserves all link data', () => {
  const { workspace, org, one } = fixture();
  const originalLinks = structuredClone(one.links);
  const change = convertCollection(org, 'one');
  const added = org.spaces.find((space) => space.id === change.addedId);
  assert.equal(org.spaces[0].collections.some((collection) => collection.id === 'one'), false);
  assert.deepEqual(added.collections[0].links, originalLinks);
  assert.equal(added.collections[0].color, 'violeta');
  assert.deepEqual(readOrganizationRoute('#org/biblioteca-personal/collection/one', workspace), { orgId: org.id, kind: 'space', id: added.id });
  undoCollectionChange(org, change);
  assert.equal(org.spaces.length, 2);
  assert.deepEqual(org.spaces[0].collections[1].links, originalLinks);
});
test('conversion cannot overwrite a modified new space when undone', () => {
  const { org } = fixture();
  const change = convertCollection(org, 'one');
  org.spaces.at(-1).collections[0].links[0].title = 'Editado';
  assert.throws(() => undoCollectionChange(org, change), /ya cambió/);
  assert.equal(allLinks(org).length, 3);
});
test('v4 backup preserves colors, sorting and conversion mapping; old-source reimport does not recreate it', () => {
  const { workspace, org } = fixture();
  const oldSource = parseImport(JSON.stringify(exportWorkspace(workspace)));
  convertCollection(org, 'one');
  org.spaces.at(-1).collections[0].sortMode = 'title';
  const backup = exportWorkspace(workspace);
  const restored = planWorkspaceImport(emptyWorkspace(), parseImport(JSON.stringify(backup))).next;
  const target = restored.organizations[0].spaces.find((space) => space.name === 'Diseño').collections[0];
  assert.equal(target.color, 'violeta'); assert.equal(target.sortMode, 'title');
  assert.equal(target.convertedFrom.id, 'one'); assert.equal(allLinks(restored.organizations[0]).length, 3);
  const repeated = planWorkspaceImport(restored, oldSource);
  assert.equal(repeated.total.links, 0);
  assert.equal(repeated.next.organizations[0].spaces[0].collections.some((collection) => collection.id === 'one'), false);
  assert.throws(() => parseImport(JSON.stringify({ ...backup, organizations: [{ ...org, spaces: [{ id: 'personal', name: 'Personal', collections: [{ id: 'bad', name: 'Bad', links: [], color: '<script>' }] }] }] })), /Color/);
});
test('quick capture normalizes URLs, preserves manual title/tags, rejects duplicates and supports undo', () => {
  const { org, two } = fixture();
  const change = quickLink(org, two.id, { url: 'example.org/read', tagNames: [{ id: 't-design', name: 'Diseño' }] });
  assert.equal(two.links[0].url, 'https://example.org/read');
  assert.equal(two.links[0].title, 'example.org');
  assert.deepEqual(two.links[0].tagIds, ['t-design']);
  assert.throws(() => quickLink(org, two.id, { url: 'https://example.org/read' }), /ya está/);
  undoCollectionChange(org, change); assert.equal(two.links.length, 0);
  assert.throws(() => quickLink(org, two.id, { url: 'javascript:alert(1)' }), /válida/);
  assert.ok(Object.hasOwn(colors, 'neutral'));
});
test('schema v3 migrates without changing existing IDs, titles, notes or tag assignments', () => {
  const { workspace } = fixture(); workspace.schemaVersion = 3;
  const migrated = migrateWorkspace(workspace);
  assert.equal(migrated.schemaVersion, 4);
  assert.deepEqual(migrated.organizations, workspace.organizations);
  assert.equal(workspace.schemaVersion, 3);
  assert.equal(migrateWorkspace(migrated), migrated);
});
