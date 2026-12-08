import test from 'node:test';
import assert from 'node:assert/strict';
import { allLinks, makeSpace } from '../src/library.js';
import { emptyWorkspace, makeOrganization, migrateWorkspace, exportWorkspace, readOrganizationRoute, organizationRoute } from '../src/organizations.js';
import { assignTagNames, createTag, ensureTag, findTag, removeTag, renameTag, restoreTag, tagIndex } from '../src/tags.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';

function populated() {
  const workspace = emptyWorkspace();
  const org = workspace.organizations[0];
  org.spaces[0].collections[0].links.push({ id: 'one', url: 'https://example.org/one', title: 'Uno' });
  const extra = makeSpace('Trabajo', 'work');
  extra.collections[0].links.push({ id: 'two', url: 'https://example.org/two', title: 'Dos' });
  org.spaces.push(extra);
  return { workspace, org, links: allLinks(org).map(({ link }) => link) };
}

test('normalizes names, prevents duplicates and keeps organizations separate', () => {
  const { org, links } = populated();
  assignTagNames(org, links[0], ['  Diseño   UI ', 'diseño UI', 'Trabajo']);
  assert.equal(org.tags.length, 2);
  assert.equal(links[0].tagIds.length, 2);
  assert.throws(() => createTag(org, ' DISEÑO UI '), /Ya existe/);
  assert.throws(() => createTag(org, 'a'.repeat(65)), /64/);
  assert.equal(createTag(makeOrganization('Otra'), 'Diseño UI').name, 'Diseño UI');
});

test('renaming keeps IDs; deleting and undoing preserve links, locations and later edits', () => {
  const { org, links } = populated();
  links.forEach((link) => assignTagNames(org, link, ['Diseño']));
  const id = org.tags[0].id;
  assert.equal(tagIndex(org).tags.get(id).links.length, 2);
  renameTag(org, id, 'Interfaces');
  assert.equal(links[0].tagIds[0], id);
  const removed = removeTag(org, id);
  assert.equal(allLinks(org).length, 2);
  assert.equal(tagIndex(org).untagged.length, 2);
  links[0].title = 'Edición posterior';
  restoreTag(org, removed);
  assert.equal(findTag(org, id).name, 'Interfaces');
  assert.equal(tagIndex(org).tags.get(id).links.length, 2);
  assert.equal(links[0].title, 'Edición posterior');
  assert.equal(org.spaces[1].collections[0].links[0].id, 'two');
});

test('v2 migration preserves original metadata and promotes only readable link tag names', () => {
  const { workspace, links } = populated();
  workspace.schemaVersion = 2;
  delete workspace.organizations[0].tags;
  links[0].meta = { tags: ['Diseño', { name: 'Trabajo' }], tagIds: ['opaque-id'], notes: 'Conservar' };
  workspace.organizations[0].spaces[0].collections[0].meta = { tags: ['No aplicar a enlaces'] };
  const before = structuredClone(workspace);
  const migrated = migrateWorkspace(workspace);
  assert.deepEqual(workspace, before);
  assert.equal(migrated.schemaVersion, 4);
  assert.deepEqual(migrated.organizations[0].tags.map(({ name }) => name), ['Diseño', 'Trabajo']);
  assert.deepEqual(allLinks(migrated.organizations[0])[0].link.meta, links[0].meta);
  assert.equal(migrateWorkspace(migrated), migrated);
});

test('v4 backup round-trips catalogs and references, including unused tags', () => {
  const { workspace, org, links } = populated();
  assignTagNames(org, links[0], ['Diseño', 'Referencias']);
  createTag(org, 'Sin usar');
  const backup = exportWorkspace(workspace);
  assert.equal(backup.version, 4);
  const restored = planWorkspaceImport(emptyWorkspace(), parseImport(JSON.stringify(backup)));
  assert.deepEqual(restored.next.organizations[0].tags, org.tags);
  const records = (organization) => allLinks(organization).map(({ link, space, collection }) =>
    [space.id, collection.id, link.id, link.url, link.title, link.tagIds || []]);
  assert.deepEqual(records(restored.next.organizations[0]), records(org));
  const repeated = planWorkspaceImport(restored.next, parseImport(JSON.stringify(backup)));
  assert.equal(repeated.total.links, 0);
  assert.equal(repeated.total.tags, 0);
  assert.equal(repeated.total.tagAssignments, 0);
});

test('reimport merges new tag assignments into an existing link instead of duplicating it', () => {
  const { workspace, org, links } = populated();
  const existing = structuredClone(workspace);
  assignTagNames(org, links[0], ['Nueva']);
  const plan = planWorkspaceImport(existing, parseImport(JSON.stringify(exportWorkspace(workspace))));
  assert.equal(plan.total.links, 0);
  assert.equal(plan.total.tagAssignments, 1);
  assert.equal(tagIndex(plan.next.organizations[0]).tags.values().next().value.links.length, 1);
});

test('rejects foreign tag references and blocks tag routes across organization boundaries', () => {
  const { workspace, org, links } = populated();
  const tag = ensureTag(org, 'Diseño');
  workspace.organizations.push(makeOrganization('Otra', 'other'));
  assert.equal(readOrganizationRoute(organizationRoute('other', 'tag', tag.id), workspace).kind, 'all');
  assert.equal(readOrganizationRoute(organizationRoute(org.id, 'tag', tag.id), workspace).id, tag.id);
  links[0].tagIds = ['foreign'];
  assert.throws(() => parseImport(JSON.stringify(exportWorkspace(workspace))), /no pertenecen/);
});

test('a form keeps a tag reference across a concurrent rename and rejects a deleted selection', () => {
  const { org, links } = populated();
  const tag = createTag(org, 'Diseño');
  const selection = { ...tag };
  renameTag(org, tag.id, 'Interfaces');
  assignTagNames(org, links[0], [selection]);
  assert.deepEqual(links[0].tagIds, [tag.id]);
  assert.equal(org.tags.length, 1);
  removeTag(org, tag.id);
  assert.throws(() => assignTagNames(org, links[0], [selection]), /ya no existe/);
  assert.equal(org.tags.length, 0);
});
