import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace } from '../src/organizations.js';
import { capturePage, captureLocations, captureInbox, moveExistingCapture, undoCaptureMove } from '../src/extension/capture.js';
import { captureBatch } from '../src/extension/batch-capture.js';

function fixture() {
  const workspace = emptyWorkspace(), org = workspace.organizations[0], space = org.spaces[0];
  space.collections.push({ id:'references', name:'Referencias', sortMode:'manual', links:[] }, { id:'project', name:'Proyecto web', sortMode:'manual', links:[] });
  const input = { organizationId:org.id, collectionId:'references', url:'https://example.org/page', title:'Original', tagNames:['Lectura'] };
  const saved = capturePage(workspace, input);
  return { workspace, org, space, input, saved };
}

test('save also preserves original title, tags and identity while creating an independent destination entry', () => {
  const {workspace,org,input,saved}=fixture();
  const added=capturePage(workspace,{...input,collectionId:'project',title:'Otra selección',tagNames:['Trabajo']});
  const matches=captureLocations(org,input.url);
  assert.equal(matches.length,2); assert.notEqual(added.id,saved.id);
  assert.equal(matches.find(item=>item.link.id===saved.id).link.title,'Original');
  assert.notDeepEqual(matches[0].link.tagIds,matches[1].link.tagIds);
  assert.throws(()=>capturePage(workspace,{...input,collectionId:'project'}),/ya está guardado/);
});

test('move one occurrence retains other copies and metadata; undo restores position without duplicating', () => {
  const {workspace,org,input,saved}=fixture();
  capturePage(workspace,{...input,quickSave:true});
  const before=structuredClone(org);
  const moved=moveExistingCapture(workspace,{...input,collectionId:'project',sourceCollectionId:'references',linkId:saved.id});
  assert.equal(captureLocations(org,input.url).length,2);
  assert.equal(moved.id,saved.id);
  const link=captureLocations(org,input.url).find(item=>item.link.id===saved.id).link;
  assert.equal(link.title,'Original'); assert.equal(link.tagIds.length,1);
  undoCaptureMove(workspace,moved.undo);
  assert.deepEqual(org.spaces,before.spaces);
});

test('stale source, removed destination and destination collision do not remove the source', () => {
  for(const kind of ['source','destination','duplicate']) {
    const {workspace,org,input,saved,space}=fixture();
    if(kind==='destination')space.collections=space.collections.filter(col=>col.id!=='project');
    if(kind==='duplicate')capturePage(workspace,{...input,collectionId:'project'});
    const before=structuredClone(workspace);
    assert.throws(()=>moveExistingCapture(workspace,{...input,collectionId:'project',sourceCollectionId:kind==='source'?'deleted':'references',linkId:saved.id}));
    assert.deepEqual(workspace,before);
  }
});

test('undo refuses concurrent sequence changes and preserves them', () => {
  const {workspace,input,saved}=fixture();
  const moved=moveExistingCapture(workspace,{...input,collectionId:'project',sourceCollectionId:'references',linkId:saved.id});
  capturePage(workspace,{...input,collectionId:'project',url:'https://example.org/new'});
  const before=structuredClone(workspace);
  assert.throws(()=>undoCaptureMove(workspace,moved.undo),/orden cambió/);
  assert.deepEqual(workspace,before);
});

test('lazy Organizar después is a destination, not an organization-wide duplicate barrier', () => {
  const {workspace,org,input,saved}=fixture();
  const moved=moveExistingCapture(workspace,{...input,quickSave:true,sourceCollectionId:'references',linkId:saved.id});
  assert.equal(captureInbox(org).collection.links[0].id,saved.id);
  undoCaptureMove(workspace,moved.undo);
  assert.equal(captureInbox(org).collection.links.length,0);
  assert.equal(captureLocations(org,input.url)[0].collection.id,'references');
});

test('batch can keep URLs from other collections and a new destination accepts previously saved URLs', () => {
  const {workspace,org,space,input}=fixture();
  const command={requestId:'duplicate-batch-1',organizationId:org.id,spaceId:space.id,destination:{kind:'existing',collectionId:'project'},pages:[{url:input.url},{url:input.url}]};
  const result=captureBatch(workspace,command);
  assert.equal(result.insertedIds.length,1); assert.equal(result.skippedRepeated,1); assert.equal(result.skippedExisting,0);
  assert.throws(()=>captureBatch(workspace,command),/No hay enlaces nuevos/);
  const next=captureBatch(workspace,{...command,destination:{kind:'new',name:'Otra colección'}});
  assert.equal(next.insertedIds.length,1);
  assert.equal(captureLocations(org,input.url).length,3);
});
