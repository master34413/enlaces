import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace, makeOrganization, exportWorkspace } from '../src/organizations.js';
import { pinnedEntries, setPinned, reorderPin, cleanPins } from '../src/pinned-links.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';

function fixture() {
  const workspace = emptyWorkspace(), org = workspace.organizations[0];
  org.spaces[0].collections[0].links = Array.from({ length: 11 }, (_, i) => ({ id: `link-${i}`, title: `Página ${i}`, url: `https://example.org/${i}` }));
  return { workspace, org };
}
test('pins are ordered references, isolated per organization and limited to nine', () => {
  const { org } = fixture();
  for (let i = 0; i < 9; i++) setPinned(org, `link-${i}`, true);
  setPinned(org, 'link-0', true);
  assert.equal(org.pinnedLinkIds.length, 9);
  assert.throws(() => setPinned(org, 'link-9', true), /9 enlaces/);
  reorderPin(org, 'link-8', 'link-0');
  assert.equal(org.pinnedLinkIds[0], 'link-8');
  org.spaces[0].collections[0].links[8].title = 'Título actualizado';
  assert.equal(pinnedEntries(org)[0].link.title, 'Título actualizado');
  setPinned(org, 'link-0', false);
  assert.equal(org.spaces[0].collections[0].links.length, 11);
  assert.equal(pinnedEntries(makeOrganization('Otra')).length, 0);
  org.spaces[0].collections[0].links.splice(8, 1); cleanPins(org);
  assert(!org.pinnedLinkIds.includes('link-8'));
});
test('old snapshots need no migration and malformed or removed references are ignored', () => {
  const { org } = fixture();
  assert.deepEqual(pinnedEntries(org), []);
  org.pinnedLinkIds = ['missing', 'link-2', 'link-2', null, 'link-1'];
  cleanPins(org); assert.deepEqual(org.pinnedLinkIds, ['link-2', 'link-1']);
});
test('backup restores pins and maps links merged with a different stored id', () => {
  const { workspace, org } = fixture(); setPinned(org, 'link-3', true); setPinned(org, 'link-1', true);
  const parsed = parseImport(JSON.stringify(exportWorkspace(workspace)));
  const restored = planWorkspaceImport(emptyWorkspace(), parsed, org.id).next.organizations[0];
  assert.deepEqual(restored.pinnedLinkIds, ['link-3', 'link-1']);
  const other = emptyWorkspace().organizations[0];
  other.spaces[0].collections[0].links.push({ id: 'different-id', title: 'Página 3', url: 'https://example.org/3' });
  const merged = planWorkspaceImport({ ...emptyWorkspace(), organizations: [other] }, parsed, org.id).next.organizations[0];
  assert.deepEqual(merged.pinnedLinkIds, ['different-id', 'link-1']);
});
