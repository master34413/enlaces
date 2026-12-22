import test from 'node:test';
import assert from 'node:assert/strict';
import { captureInbox, capturePage, organizeCapturedLink, captureLocations, moveExistingCapture, undoCaptureMove } from '../src/extension/capture.js';
import { emptyWorkspace, exportWorkspace, makeOrganization } from '../src/organizations.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';
import { allLinks } from '../src/library.js';
import { linkTags } from '../src/tags.js';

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

test('quick save creates one collection per organization only on save and leaves imported/default collections untouched', () => {
  const workspace=emptyWorkspace(), org=workspace.organizations[0];
  workspace.organizations.push(makeOrganization('Trabajo','work'));
  const original=structuredClone(org.spaces[0].collections);
  assert.equal(captureInbox(org).collection,undefined);
  assert.deepEqual(org.spaces[0].collections,original);
  assert.throws(()=>capturePage(workspace,{organizationId:org.id,quickSave:true,url:'chrome://newtab'}),/http o https/);
  assert.equal(captureInbox(org).collection,undefined);
  const first=capturePage(workspace,{organizationId:org.id,quickSave:true,url:'https://example.org/one',title:'Primero'});
  const second=capturePage(workspace,{organizationId:org.id,quickSave:true,url:'https://example.org/two'});
  assert.equal(first.collectionId,second.collectionId);
  assert.deepEqual(org.spaces[0].collections.find(col=>col.id==='inbox:personal'),original[0]);
  const other=capturePage(workspace,{organizationId:'work',quickSave:true,url:'https://example.org/one'});
  assert.notEqual(other.collectionId,first.collectionId);
  assert.equal(captureInbox(workspace.organizations[1]).collection.links.length,1);
});

test('organize now preserves identity and quick save can also keep an organized URL', () => {
  const workspace=emptyWorkspace(), org=workspace.organizations[0];
  org.spaces[0].collections.push({id:'research',name:'Investigación',links:[]});
  const saved=capturePage(workspace,{organizationId:org.id,quickSave:true,url:'https://example.org/item',title:'Título',tagNames:['Lectura']});
  const original=structuredClone(captureInbox(org).collection.links[0]);
  organizeCapturedLink(workspace,saved,{organizationId:org.id,collectionId:'research'});
  assert.equal(captureInbox(org).collection.links.length,0);
  assert.deepEqual(org.spaces[0].collections.find(col=>col.id==='research').links[0],original);
  assert.equal(allLinks(org).length,1);
  capturePage(workspace,{organizationId:org.id,quickSave:true,url:original.url});
  assert.throws(()=>capturePage(workspace,{organizationId:org.id,quickSave:true,url:original.url}),/ya está guardado/);
  org.spaces[0].collections[0].links ||= [];
  const another={id:'imported-duplicate',organizationId:org.id};
  org.spaces[0].collections.find(col=>col.id==='inbox:personal').links.push({...original,id:another.id});
  assert.throws(()=>organizeCapturedLink(workspace,another,{organizationId:org.id,collectionId:'research'}),/ya está/);
  assert.equal(allLinks(org).length,3);
});

test('organizing into another organization preserves link identity and maps tag names to its own catalog', () => {
  const workspace=emptyWorkspace(), org=workspace.organizations[0];
  workspace.organizations.push(makeOrganization('Trabajo','work'));
  const saved=capturePage(workspace,{organizationId:org.id,quickSave:true,url:'https://example.org/item',tagNames:['Lectura']});
  const result=organizeCapturedLink(workspace,saved,{organizationId:'work',quickSave:true});
  assert.equal(result.id,saved.id);
  assert.equal(allLinks(org).length,0);
  const work=workspace.organizations[1], link=allLinks(work)[0].link;
  assert.deepEqual(linkTags(work,link).map(tag=>tag.name),['Lectura']);
  assert.notEqual(link.tagIds[0],org.tags[0].id);
});

test('Organizar después identity survives a renamed/moved collection and backup round trip', () => {
  const workspace=emptyWorkspace(), org=workspace.organizations[0];
  capturePage(workspace,{organizationId:org.id,quickSave:true,url:'https://example.org/item'});
  captureInbox(org).collection.name='Mis pendientes';
  const restored=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(exportWorkspace(workspace)))).next;
  const organization=restored.organizations.find(item=>item.id===org.id);
  assert.equal(captureInbox(organization).collection.name,'Mis pendientes');
  const before=organization.spaces[0].collections.length;
  capturePage(restored,{organizationId:org.id,quickSave:true,url:'https://example.org/next'});
  assert.equal(organization.spaces[0].collections.length,before);
  assert.equal(captureInbox(organization).collection.links.length,2);
});

test('new capture uses the specified space, collection color and tags',()=>{
  const workspace=emptyWorkspace(), org=workspace.organizations[0], space=org.spaces[0];
  const command={organizationId:org.id,url:'https://example.org/music',tagNames:['Audio'],
    create:{spaceId:space.id,name:'Playlists',color:'azul'}};
  const result=capturePage(workspace,command);
  const collection=space.collections.find(c=>c.id===result.collectionId);
  assert.equal(collection.color,'azul');
  assert.equal(collection.links[0].id,result.id);
  assert.equal(linkTags(org,collection.links[0])[0].name,'Audio');
  const before=structuredClone(workspace);
  for(const overrides of [{},{color:'unknown',name:'Other'},{spaceId:'deleted'}]){
    assert.throws(()=>capturePage(workspace,{...command,create:{...command.create,...overrides}}));
    assert.deepEqual(workspace,before);
  }
});

test('right-click save rejects a stale space without redirecting to the inbox',()=>{
  const workspace=emptyWorkspace(),org=workspace.organizations[0];
  assert.throws(()=>capturePage(workspace,{organizationId:org.id,spaceId:'gone',
    collectionId:org.spaces[0].collections[0].id,url:'https://example.org/'}));
  assert.equal(allLinks(org).length,0);
});
