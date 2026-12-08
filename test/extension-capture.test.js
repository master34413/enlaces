import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePage } from '../src/extension/capture.js';
import { emptyWorkspace, makeOrganization } from '../src/organizations.js';

test('extension capture targets the chosen organization and preserves its page title', () => {
  const workspace = emptyWorkspace();
  workspace.organizations.push(makeOrganization('Trabajo', 'work'));
  const work = workspace.organizations[1];
  work.spaces[0].collections.push({ id:'research', name:'Investigación', links:[] });
  capturePage(workspace, { organizationId:'work', collectionId:'research', url:'https://example.org/article', title:'Título de la pestaña', tagNames:['Lecturas'] });
  const link = work.spaces[0].collections[1].links[0];
  assert.equal(link.title, 'Título de la pestaña');
  assert.equal(link.url, 'https://example.org/article');
  assert.equal(work.tags[0].name, 'Lecturas');
  assert.deepEqual(link.tagIds,[work.tags[0].id]);
  assert.equal(workspace.organizations[0].spaces[0].collections[0].links.length,0);
});
test('extension capture rejects unsafe URLs, duplicate URLs and stale/foreign destinations', () => {
  const workspace = emptyWorkspace();
  const target = {organizationId:'biblioteca-personal',collectionId:'inbox:personal',url:'https://example.org'};
  capturePage(workspace,target);
  assert.throws(()=>capturePage(workspace,target),/ya está/);
  for (const url of ['chrome://newtab', 'javascript:alert(1)', 'file:///test', 'https://user:pass@example.org']) assert.throws(()=>capturePage(workspace,{...target,url}),/http o https/);
  assert.throws(()=>capturePage(workspace,{...target,collectionId:'deleted'}),/destino/);
  assert.throws(()=>capturePage(workspace,{...target,organizationId:'foreign'}),/destino/);
  assert.equal(workspace.organizations[0].spaces[0].collections[0].links.length,1);
});
