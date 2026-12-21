import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,makeOrganization,readOrganizationRoute} from '../src/organizations.js';
import {captureInbox,ensureCaptureInbox,movePending,undoPending} from '../src/organize-later.js';
import {capturePage} from '../src/extension/capture.js';
import {allLinks} from '../src/library.js';
import {linkTags} from '../src/tags.js';

function fixture(count=50){
  const workspace=emptyWorkspace(),org=workspace.organizations[0];
  const inbox=ensureCaptureInbox(org).collection;
  inbox.links=Array.from({length:count},(_,i)=>({id:`link-${i}`,title:`Enlace ${i}`,url:`https://example.org/${i}`,createdAt:'2026-12-10T12:00:00Z',meta:{description:'Conservar'}}));
  org.spaces[0].collections.push({id:'target',name:'Destino',links:[]});
  return {workspace,org,inbox,target:org.spaces[0].collections.at(-1)};
}
test('later is a valid virtual route before the collection exists and its collection link resolves to the same view',()=>{
  const workspace=emptyWorkspace(),org=workspace.organizations[0];
  assert.equal(readOrganizationRoute(`#org/${org.id}/later`,workspace).kind,'later');
  assert.equal(captureInbox(org).collection,undefined);
  const col=ensureCaptureInbox(org).collection;
  assert.equal(readOrganizationRoute(`#org/${org.id}/collection/${col.id}`,workspace).kind,'later');
});
test('moving fifty pending links preserves complete records and undo restores source order',()=>{
  const {workspace,org,inbox,target}=fixture();const before=structuredClone(inbox.links);
  org.pinnedLinkIds=['link-2'];
  const change=movePending(workspace,org.id,before.map(link=>link.id),{organizationId:org.id,collectionId:target.id});
  assert.equal(change.count,50);assert.equal(inbox.links.length,0);assert.deepEqual(target.links,before);assert.deepEqual(org.pinnedLinkIds,['link-2']);
  undoPending(workspace,change);assert.deepEqual(inbox.links,before);assert.equal(target.links.length,0);
});
test('duplicates, stale selections and invalid destinations do not partially move a batch',()=>{
  const {workspace,org,inbox,target}=fixture(5);
  target.links=[{...inbox.links[2],id:'duplicate'}];
  const before=structuredClone(workspace);
  for(const [ids,dest] of [[['link-0','link-2'],target.id],[['link-0','missing'],target.id],[['link-0'],inbox.id],[['link-0'],'deleted']]){
    assert.throws(()=>movePending(workspace,org.id,ids,{organizationId:org.id,collectionId:dest}));
    assert.deepEqual(workspace,before);
  }
});
test('cross-organization move remaps tags, removes source pins and undo restores original references',()=>{
  const {workspace,org,inbox}=fixture(1);const work=makeOrganization('Trabajo','work');workspace.organizations.push(work);
  org.tags=[{id:'reading',name:'Lectura',color:'azul'}];inbox.links[0].tagIds=['reading'];org.pinnedLinkIds=['link-0'];
  const before=structuredClone(inbox.links);
  const change=movePending(workspace,org.id,['link-0'],{organizationId:'work',collectionId:work.spaces[0].collections[0].id});
  assert.equal(inbox.links.length,0);assert.deepEqual(org.pinnedLinkIds,[]);assert.equal(allLinks(work)[0].link.id,'link-0');assert.deepEqual(linkTags(work,allLinks(work)[0].link).map(tag=>tag.name),['Lectura']);
  undoPending(workspace,change);assert.deepEqual(inbox.links,before);assert.deepEqual(org.pinnedLinkIds,['link-0']);assert.equal(allLinks(work).length,0);
});
test('undo refuses to overwrite later edits or pin changes',()=>{
  const {workspace,org,target}=fixture(1);
  const change=movePending(workspace,org.id,['link-0'],{organizationId:org.id,collectionId:target.id});
  target.links[0].title='Edición posterior';const before=structuredClone(workspace);
  assert.throws(()=>undoPending(workspace,change),/cambiaron/);assert.deepEqual(workspace,before);
});
test('manual capture permits an existing URL in another collection but not twice in the destination',()=>{
  const {workspace,org,target}=fixture(1);
  capturePage(workspace,{organizationId:org.id,collectionId:target.id,url:'https://example.org/0'});
  assert.equal(target.links.length,1);
  assert.throws(()=>capturePage(workspace,{organizationId:org.id,collectionId:target.id,url:'https://example.org/0'}),/ya está guardado/);
});
