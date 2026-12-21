import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace } from '../src/organizations.js';
import { makeCollection } from '../src/library.js';
import { captureBatch, prepareBatch, batchURLSet, validateBatchCommand, queryBatchTabs } from '../src/extension/batch-capture.js';

test('Gecko only collects normal web tabs in the source window, including sleeping tabs', async () => {
  const tab = (id, flags = {}) => ({ id, windowId: 8, index: id, url: 'https://example.org/' + id, ...flags });
  const rows = Array.from({length: 400}, (_, i) => tab(i + 10, {pinned: true}));
  rows.push(tab(4, {discarded:true}), tab(3, {groupId:1}), tab(2), tab(1),
    tab(5, {hidden:true}), tab(6, {windowId:9}), tab(7, {url:'about:addons'}));
  const api = { tabs: { query: async query => {
    assert.deepEqual(query, {windowId:8, pinned:false, hidden:false});
    return rows;
  } } };
  const ids = async () => (await queryBatchTabs(api, 8, true)).map(t => t.id);
  assert.deepEqual(await ids(), [1,2,3,4]);
  rows.find(t => t.id === 2).pinned = true;
  rows.find(t => t.id === 3).hidden = true;
  assert.deepEqual(await ids(), [1,4]);
});

test('Chromium batch query retains its existing window filter', async () => {
  const api = { tabs: { query: async query => {
    assert.deepEqual(query, {windowId:8});
    return [{url:'https://example.org/', pinned:true}];
  } } };
  assert.equal((await queryBatchTabs(api, 8, false)).length, 1);
});

function fixture() {
  const workspace = emptyWorkspace(), org = workspace.organizations[0], space = org.spaces[0];
  const collection = makeCollection('Referencias'); space.collections.push(collection);
  return { workspace, org, space, collection, command: { requestId:'batch-test-1234', organizationId:org.id, spaceId:space.id,
    destination:{kind:'existing',collectionId:collection.id}, pages:[{url:'https://example.org/a',title:'A'},{url:'https://example.org/b',title:'B'}] } };
}
test('batch appends links in browser order and preserves existing order and sort mode',()=>{
  const {workspace,collection,command}=fixture(); collection.links.push({id:'old',url:'https://old.example',title:'Old'}); collection.sortMode='title';
  const result=captureBatch(workspace,command);
  assert.deepEqual(collection.links.map(l=>l.title),['Old','A','B']); assert.equal(collection.sortMode,'title');
  assert.equal(result.insertedIds.length,2); assert(collection.links[1].createdAt);
});
test('new destination is created with links and correct identity',()=>{
  const {workspace,space,command}=fixture(); command.destination={kind:'new',name:'Investigación'};
  const result=captureBatch(workspace,command), created=space.collections.find(c=>c.id===result.collectionId);
  assert.equal(created.name,'Investigación'); assert.equal(created.links.length,2); assert(created.createdAt);
});
test('duplicates are scoped to destination; repeated and invalid pages have separate counts',()=>{
  const {workspace,org,collection,command}=fixture(); collection.links.push({url:'https://example.org/a',title:'Original'});
  command.pages.push({url:'https://example.org/b',title:'Repeated'},{url:'chrome://newtab'},{url:'https://user:pass@host.example'});
  const result=captureBatch(workspace,command);
  assert.equal(result.skippedExisting,1); assert.equal(result.skippedRepeated,1); assert.equal(result.skippedInvalid,2);
  assert.deepEqual(collection.links.map(l=>l.title),['Original','B']); assert.equal(prepareBatch(org,command.pages,batchURLSet(org,collection.id)).accepted.length,0);
});
test('empty batch after filtering does not create a collection',()=>{
  const {workspace,org,space,collection,command}=fixture(); collection.links.push({url:'https://example.org/a'},{url:'https://example.org/b'});
  const before=JSON.stringify(org);
  assert.throws(()=>captureBatch(workspace,command),/No hay enlaces nuevos/); assert.equal(JSON.stringify(org),before);
});
test('invalid and conflicting destinations leave the workspace untouched',()=>{
  for(const update of [c=>c.spaceId='missing',c=>c.destination.collectionId='missing',c=>c.destination={kind:'new',name:''},c=>c.destination={kind:'new',name:'Referencias'}]){
    const {workspace,command}=fixture(), before=JSON.stringify(workspace); update(command);
    assert.throws(()=>captureBatch(workspace,command)); assert.equal(JSON.stringify(workspace),before);
  }
});
test('URLs with fragments and parameters remain distinct; no title scraping',()=>{
  const {workspace,collection,command}=fixture(); command.pages=[{url:'https://example.org/a#one'},{url:'https://example.org/a#two'},{url:'https://example.org/a?x=1'}];
  captureBatch(workspace,command); assert.equal(collection.links.length,3); assert.equal(collection.links[0].title,'example.org');
});
test('200 tabs retain their order, duplicates are skipped on a second request',()=>{
  const {workspace,collection,command}=fixture(); command.pages=Array.from({length:200},(_,i)=>({url:`https://example.org/${i}`,title:String(i)}));
  captureBatch(workspace,command); assert.equal(collection.links.length,200); assert.equal(collection.links[199].title,'199');
  assert.throws(()=>captureBatch(workspace,command),/No hay enlaces nuevos/); assert.equal(collection.links.length,200);
});
test('commands validate and remove untrusted properties',()=>{
  assert.throws(()=>validateBatchCommand({}),/solicitud/);
  const {command}=fixture(); assert.equal(validateBatchCommand({...command,extra:'ignored'}).extra,undefined);
});
