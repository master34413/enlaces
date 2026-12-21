import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace, exportWorkspace } from '../src/organizations.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';
import { setLinkBackground, undoCollectionChange } from '../src/collection-actions.js';
import { previewMetadata, publicPreviewUrl } from '../src/preview-metadata.js';
import { allLinks } from '../src/library.js';

test('link backgrounds are independent, undoable and survive a JSON transfer', () => {
  const workspace = emptyWorkspace();
  const org = workspace.organizations[0];
  const [collection] = org.spaces[0].collections;
  const link = {id:'one',title:'One',url:'https://example.org/'};
  collection.links.push(link);
  org.spaces[0].collections.push({id:'other',name:'Other',links:[{...link,id:'two'}]});
  const first = setLinkBackground(org, 'one', 'verde');
  assert.equal(setLinkBackground(org, 'one', 'verde'),undefined);
  assert.throws(()=>setLinkBackground(org,'one','url(invalid)'));
  const second = setLinkBackground(org,'one','azul');
  assert.throws(()=>undoCollectionChange(org, first));
  undoCollectionChange(org, second);
  const backup = JSON.stringify(exportWorkspace(workspace));
  const restored = planWorkspaceImport(emptyWorkspace(), parseImport(backup)).next;
  const links = restored.organizations.flatMap(org=>allLinks(org)).map(entry=>entry.link);
  assert.equal(links.length,2);
  assert.equal(links.filter(l=>l.backgroundColor==='verde').length,1);
  undoCollectionChange(org,first);
  assert.ok(!('backgroundColor' in link));
});

test('text-only metadata and restricted preview URLs', () => {
  const meta = previewMetadata('<title>Guide &amp; examples</title><meta name="twitter:description" content="Intro">','https://example.org/');
  assert.deepEqual(meta,{title:'Guide & examples',description:'Intro',image:''});
  for (const url of ['https://localhost./','https://192.168.5.3','https://intranet','https://example.org/?token=private','http://example.org']) assert.equal(publicPreviewUrl(url),'');
});
