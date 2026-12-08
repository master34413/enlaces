import assert from 'node:assert/strict';
import test from 'node:test';
import { allLinks, emptyLibrary, makeBackup, makeSpace, PERSONAL } from '../src/library.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';
import {
  DEFAULT_ORGANIZATION, emptyWorkspace, exportWorkspace, makeOrganization,
  migrateWorkspace, organizationRoute, readOrganizationRoute,
} from '../src/organizations.js';

const parse = (data) => parseImport(JSON.stringify(data));
const toby = parse({ lists: [{ title: 'Recursos', cards: [{ title: 'Guía', url: 'https://example.org/guia' }] }] });
const otherId = 'projects-test';

test('migration wraps the original spaces once, without changing IDs, order or notes', () => {
  const old = emptyLibrary();
  old.revision = 9;
  const space = makeSpace('Ajedrez', 'space-1');
  space.collections[0].links = [
    { id: 'l-2', url: 'https://example.org/2', title: 'Segundo', meta: { notes: 'Revisar' } },
    { id: 'l-1', url: 'https://example.org/1', title: 'Primero' },
  ];
  old.spaces.push(space);
  const next = migrateWorkspace(old);
  assert.equal(next.schemaVersion, 4);
  assert.equal(next.revision, 9);
  assert.equal(next.organizations[0].id, DEFAULT_ORGANIZATION);
  assert.deepEqual(next.organizations[0].spaces, old.spaces);
  assert.equal(migrateWorkspace(next), next);
  assert.equal(old.organizations, undefined);
});

test('Toby and v1 backups only add data to the chosen organization', () => {
  const root = emptyWorkspace();
  root.organizations.push(makeOrganization('Proyectos', otherId));
  const v1 = parse(makeBackup({
    spaces: [{ id: 'legacy-space', name: 'Histórico', collections: [] }],
  }));
  const plan = planWorkspaceImport(root, toby, otherId);
  assert.equal(allLinks(root.organizations[1]).length, 0);
  assert.equal(allLinks(plan.next.organizations[0]).length, 0);
  assert.equal(allLinks(plan.next.organizations[1]).length, 1);
  assert.equal(plan.preview[0].organization, 'Proyectos');
  const twice = planWorkspaceImport(plan.next, toby, otherId);
  assert.equal(twice.total.links, 0);
  assert.equal(twice.total.duplicates, 1);
  const legacy = planWorkspaceImport(plan.next, v1, DEFAULT_ORGANIZATION);
  assert.ok(legacy.next.organizations[0].spaces.some(({ id }) => id === 'legacy-space'));
  assert.ok(!legacy.next.organizations[1].spaces.some(({ id }) => id === 'legacy-space'));
});

test('a v2 backup restores separate organizations and does not duplicate them when reimported', () => {
  const root = emptyWorkspace();
  root.organizations.push(makeOrganization('Proyectos', otherId));
  const populated = planWorkspaceImport(root, toby, otherId).next;
  const restored = planWorkspaceImport(emptyWorkspace(), parse(exportWorkspace(populated)));
  assert.equal(restored.total.organizations, 1);
  assert.equal(restored.total.links, 1);
  assert.deepEqual(restored.next.organizations, populated.organizations);
  const repeated = planWorkspaceImport(restored.next, parse(exportWorkspace(populated)));
  assert.equal(repeated.total.organizations, 0);
  assert.equal(repeated.total.links, 0);
  assert.throws(() => parse({ format: 'enlaces', version: 2, organizations: [{ id: '?', spaces: [] }] }), /no válida/);
});

test('legacy view links still work, and explicit routes cannot cross an organization boundary', () => {
  const root = emptyWorkspace();
  root.organizations.push(makeOrganization('Proyectos', otherId));
  root.organizations[0].spaces.push(makeSpace('Anterior', 'old-123'));
  assert.deepEqual(readOrganizationRoute('#space/old-123', root, otherId), {
    orgId: DEFAULT_ORGANIZATION, kind: 'space', id: 'old-123',
  });
  assert.deepEqual(readOrganizationRoute(organizationRoute(otherId, 'space', 'old-123'), root), {
    orgId: otherId, kind: 'all',
  });
  assert.deepEqual(readOrganizationRoute(organizationRoute(otherId, 'space', PERSONAL), root), {
    orgId: otherId, kind: 'space', id: PERSONAL,
  });
});
