import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace,makeOrganization,exportWorkspace } from '../src/organizations.js';
import { makeSpace } from '../src/library.js';
import { pinRefs,setPinned,reorderPin,pinKey,pinnedEntries,cleanPins } from '../src/pinned-links.js';
import { selectionBackup,prepareImport } from '../src/backup-selection.js';
import { readBackup,serializeBackup } from '../src/backup-stream.js';
import { planWorkspaceImport,parseImport } from '../src/imports.js';
import { searchWorkspace } from '../src/workspace-search.js';

function fixture(){
  const w=emptyWorkspace(),o=w.organizations[0],s=o.spaces[0];
  o.tags=[{id:'design',name:'Diseño'},{id:'secret',name:'Privada'}];
  s.collections.push({id:'c',name:'Referencias',links:[
    {id:'a',title:'Guía',url:'https://example.org/a',tagIds:['design'],meta:{note:'💡'}},
    {id:'b',title:'Manual',url:'https://example.org/b'}]},
    {id:'d',name:'Privada',links:[{id:'x',title:'Privada',url:'https://example.org/secret',tagIds:['secret']}]});
  w.organizations.push(makeOrganization('Privada','other'));
  return w;
}
test('individual branch exports exclude unrelated links, pins, tags and organizations',async()=>{
  const w=fixture(),o=w.organizations[0];
  setPinned(o,'c',true,'collection');setPinned(o,'x',true);
  const backup=selectionBackup(w,new Set(['0/0/1']));
  assert.doesNotMatch(JSON.stringify(backup),/Privada|secret|"x"/);
  assert.equal(backup.version,6);
  const parsed=await readBackup(serializeBackup(backup));
  const plan=planWorkspaceImport(emptyWorkspace(),parsed);
  assert.equal(plan.total.links,2);
  assert.equal(pinnedEntries(plan.next.organizations[0])[0].collection.name,'Referencias');
  assert.equal(planWorkspaceImport(plan.next,parsed).total.links,0);
  assert.throws(()=>selectionBackup(w,new Set()));
});
test('mixed pin identity and ordering survive a backup and removal',()=>{
  const w=fixture(),o=w.organizations[0];
  setPinned(o,'a',true);setPinned(o,'c',true,'collection');
  const [link,folder]=pinRefs(o);
  reorderPin(o,pinKey(folder),pinKey(link),true);
  const restored=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(exportWorkspace(w)))).next.organizations[0];
  assert.deepEqual(pinRefs(restored),[folder,link]);
  restored.spaces[0].collections[1].links=[];cleanPins(restored);
  assert.deepEqual(pinRefs(restored),[folder]);
});
test('targeting another space never redirects links to the original or duplicates on replay',()=>{
  const w=fixture(),o=w.organizations[0];
  o.spaces.push(makeSpace('Otro','other-space'));
  const data=parseImport(JSON.stringify(exportWorkspace(w)));
  const opt={keys:new Set(['0/0/1']),ids:[o.id,'other-space'],names:[],level:'space'};
  const plan=prepareImport(w,data,opt);
  assert.equal(plan.total.links,2);
  assert.equal(plan.next.organizations[0].spaces[1].collections[1].links.length,2);
  assert.equal(prepareImport(plan.next,data,opt).total.links,0);
  assert.equal(o.spaces[1].collections.length,1);
});
test('create nested targets atomically and flatten, keeping distinct notes',()=>{
  const w=fixture(), data=parseImport(JSON.stringify(exportWorkspace(w)));
  const opt={keys:new Set(['0']),ids:['+','+','+'],names:['Destino','Proyecto','Sitios'],level:'collection'};
  const plan=prepareImport(w,data,opt);
  assert.equal(plan.total.links,3);
  assert.equal(plan.next.organizations[2].spaces[1].collections[1].links[0].meta.note,'💡');
  assert.equal(w.organizations.length,2);
  assert.throws(()=>prepareImport(w,data,{...opt,names:['Privada']}),/ya existe/);
});
test('selection reports invalid addresses from selected collections only',()=>{
  const data=parseImport(JSON.stringify([{title:'A',cards:[{title:'bad',url:'xxx'}]},{title:'B',cards:[{title:'ok',url:'https://example.org'}]}]));
  const w=emptyWorkspace();
  const plan=prepareImport(w,data,{keys:new Set(['0/0/1']),level:'organization',ids:[w.organizations[0].id],names:[]});
  assert.equal(plan.omitted.length,0);
  assert.equal(plan.total.links,1);
});
test('incremental UTF-8 reader handles split characters and rejects truncation',async()=>{
  const w=fixture(),l=w.organizations[0].spaces[0].collections[1].links[0];
  l.meta.note='💡'.repeat(110000);
  const blob=serializeBackup(exportWorkspace(w));
  const data=await readBackup(blob);
  assert.equal(data.organizations[0].contents.spaces[0].collections[1].links[0].meta.note,l.meta.note);
  await assert.rejects(readBackup(blob.slice(0,-2)));
  await assert.rejects(readBackup(new Blob([blob,'{}'])));
});
test('exact collection and exact hashtag outrank contextual links',async()=>{
  const w=fixture();
  assert.equal((await searchWorkspace(w,'referencias'))[0].type,'collection');
  assert.equal((await searchWorkspace(w,'#diseno'))[0].type,'tag');
});