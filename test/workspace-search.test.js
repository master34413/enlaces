import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace, makeOrganization, exportWorkspace } from '../src/organizations.js';
import { searchWorkspace } from '../src/workspace-search.js';
import { createTag, renameTag } from '../src/tags.js';
import { tagColor } from '../src/tag-colors.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';

test('workspace search finds empty entities and disambiguates organizations, scope and accents', async () => {
  const workspace = emptyWorkspace();
  const org = workspace.organizations[0];
  org.name = 'Diseño'; org.spaces[0].name = 'Diseño';
  org.spaces[0].collections.push({ id: 'empty', name: 'Diseño editorial', links: [] });
  org.spaces[0].collections[0].links.push({ id: 'link', title: 'Guía de diseño', url: 'https://example.org/diseno' });
  const other = makeOrganization('Estudio', 'studio');
  other.spaces[0].collections.push({ id: 'empty', name: 'Diseño editorial', links: [] });
  workspace.organizations.push(other);
  const all = await searchWorkspace(workspace, 'diseno');
  assert.deepEqual(new Set(all.map((r) => r.type)), new Set(['organization', 'space', 'collection', 'link']));
  assert.equal(all.filter((r) => r.type === 'collection').length, 2);
  assert.notEqual(all.find((r) => r.orgId === 'studio').path, all.find((r) => r.orgId === org.id && r.type === 'collection').path);
  const scoped = await searchWorkspace(workspace, 'diseno', { scope: org.id });
  assert.ok(scoped.every((r) => r.orgId === org.id));
  assert.equal((await searchWorkspace(workspace, 'sin coincidencias')).length, 0);
});

test('obsolete workspace searches can be cancelled between batches', async () => {
  const workspace = emptyWorkspace();
  workspace.organizations[0].spaces[0].collections[0].links = Array.from({ length: 900 }, (_, i) => ({ id: String(i), title: 'Prueba', url: `https://example.org/${i}` }));
  const controller = new AbortController();
  const pending = searchWorkspace(workspace, 'Prueba', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('tag results include empty tags, accent folding, # queries and correct organization routes', async () => {
  const workspace = emptyWorkspace(), org = workspace.organizations[0];
  org.tags = [{ id: 'research', name: 'Investigación' }, { id: 'empty', name: 'Investigación pendiente' }];
  org.spaces[0].collections[0].links.push({ id: 'one', title: 'Una página', url: 'https://example.org', tagIds: ['research'] });
  const other = makeOrganization('Trabajo', 'work'); other.tags = [{ id: 'research', name: 'Investigación' }];workspace.organizations.push(other);
  const results = await searchWorkspace(workspace, '#investigacion', { scope: org.id });
  assert.equal(results.filter(x => x.type === 'tag').length, 2);
  assert.equal(results.filter(x => x.type === 'link').length, 1);
  assert.ok(results.every(x => x.orgId === org.id));
  assert.match(results.find(x => x.type === 'tag' && x.id === 'empty').path, /0 enlaces/);
  assert.equal((await searchWorkspace(workspace, 'investigacion')).filter(x => x.type === 'tag').length, 3);
});

test('tag colors survive rename and backup import, with safe fallback for unknown colors', () => {
  const workspace = emptyWorkspace();
  const org = workspace.organizations[0];
  const tag = createTag(org, 'Diseño');
  tag.color = 'rosa';
  renameTag(org, tag.id, 'Investigación');
  assert.equal(tagColor(tag), 'rosa');
  const parsed = parseImport(JSON.stringify(exportWorkspace(workspace)));
  const restored = planWorkspaceImport(emptyWorkspace(), parsed, { targetOrgId: org.id }).next;
  assert.equal(restored.organizations[0].tags[0].color, 'rosa');
  assert.ok(!tagColor({ name: 'Seguro', color: 'bad\" onclick=' }).includes('bad'));
});
