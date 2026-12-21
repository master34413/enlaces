import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyWorkspace, exportWorkspace } from '../src/organizations.js';
import { makeCollection, makeSpace, PERSONAL } from '../src/library.js';
import { parseImport, planWorkspaceImport } from '../src/imports.js';
import { collectionDate, orderedCollections, reorderCollection, setSpaceSort, spaceSortMode, undoCollectionOrder, normalizeSpaceOrders } from '../src/space-order.js';
import { collectionPalettes } from '../src/collection-palette.js';
import { themes } from '../src/themes.js';
const col=(id,name,date,count=0)=>({id,name,createdAt:date,links:Array.from({length:count},(_,i)=>({id:`${id}-${i}`,url:`https://example.com/${id}/${i}`,title:`Reference ${i}`}))});
const fixture=()=>{
  const workspace=emptyWorkspace(),org=workspace.organizations[0],space=org.spaces[0];
  space.collections.push(col('b','Colección 10','2026-12-02T12:00:00Z',2),col('a','Colección 2','2026-12-10T12:00:00Z',4),col('unknown','Álbum',undefined,0),col('tie','album',undefined,2));
  return {workspace,org,space};
};
const ids=space=>orderedCollections(space).map(c=>c.id);
test('all seven space orders preserve the manual sequence and sort naturally with stable ties',()=>{
  const {space}=fixture(),original=structuredClone(space.collections);
  for(const [mode,expected]of Object.entries({manual:['b','a','unknown','tie'],'name-asc':['unknown','tie','a','b'],'name-desc':['b','a','unknown','tie'],'created-desc':['a','b','unknown','tie'],'created-asc':['b','a','unknown','tie'],'count-desc':['a','b','tie','unknown'],'count-asc':['unknown','b','tie','a']})){
    setSpaceSort(space,mode);assert.deepEqual(ids(space),expected,mode);assert.deepEqual(space.collections,original);
  }
});
test('system collections are anchored and creation dates are never inferred from link dates',()=>{
  const {workspace,space}=fixture();
  space.collections[0].links.push({id:'in',url:'https://example.com/in'});
  space.collections.push({id:'later',name:'Organizar después',sourceKey:'organum:organize-later',links:[]});
  setSpaceSort(space,'name-asc');assert.equal(ids(space)[0],`inbox:${PERSONAL}`);assert(!ids(space).includes('later'));
  for(const c of space.collections)c.createdAt=undefined;
  space.collections[1].links[0].createdAt='2026-12-10T12:00:00Z';
  assert.throws(()=>setSpaceSort(space,'created-desc'),/Sin fechas/);
  space.collectionSort='created-desc';assert.equal(spaceSortMode(space),'manual');assert.deepEqual(normalizeSpaceOrders(workspace),['Personal']);assert.equal(space.collectionSort,'manual');
});
test('manual collection position preserves identities, system slots and later metadata edits on undo',()=>{
  const {org,space}=fixture(),moved=space.collections[2],before=[...space.collections];
  const change=reorderCollection(org,'a',{position:1});assert.equal(space.collections[1],moved);assert.equal(space.collections[0],before[0]);
  moved.name='Changed later';undoCollectionOrder(org,change);assert.deepEqual(space.collections,before);assert.equal(space.collections[2],moved);
  const next=reorderCollection(org,'b',{beforeId:''});assert.deepEqual(ids(space),['a','unknown','tie','b']);
  space.collections.push(makeCollection('Concurrent'));
  assert.throws(()=>undoCollectionOrder(org,next),/cambiaron/);
});
test('invalid positions, automatic modes and stale destinations do not mutate collections',()=>{
  const {org,space}=fixture();
  for(const target of [{position:0},{position:9},{position:1.5},{beforeId:'missing'},{spaceId:'missing',position:1}]){
    const before=JSON.stringify(space);assert.throws(()=>reorderCollection(org,'a',target));assert.equal(JSON.stringify(space),before);
  }
  setSpaceSort(space,'name-asc');assert.throws(()=>reorderCollection(org,'a',{position:1}),/Manual/);
});
test('v5 restores per-space preferences and original dates; v4 with no dates remains unknown',()=>{
  const {workspace,space}=fixture();setSpaceSort(space,'created-desc');
  const restored=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(exportWorkspace(workspace)))).next;
  const actual=restored.organizations[0].spaces[0];assert.equal(actual.collectionSort,'created-desc');assert.deepEqual(ids(actual),ids(space));assert.equal(actual.collections.find(c=>c.id==='a').createdAt,'2026-12-10T12:00:00.000Z');
  const old=exportWorkspace(workspace);old.version=4;delete space.collectionSort;for(const c of space.collections)delete c.createdAt;
  const legacy=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(old))).next.organizations[0].spaces[0];
  assert.equal(spaceSortMode(legacy),'manual');assert.equal(legacy.collections.find(c=>c.id==='a').createdAt,undefined);
  assert.throws(()=>setSpaceSort(legacy,'created-asc'),/Sin fechas/);
});
test('Toby collection dates are explicit, empty imports are unknown, and factories date new collections',()=>{
  const data=parseImport(JSON.stringify({spaces:[{name:'Imported',collections:[{name:'Old',createdAt:'2020-01-02T12:00:00Z',resources:[]},{name:'Unknown',resources:[]}]}]}));
  assert.equal(data.spaces[0].collections[0].createdAt,'2020-01-02T12:00:00.000Z');assert.equal(data.spaces[0].collections[1].createdAt,undefined);
  assert.ok(Number.isFinite(Date.parse(makeCollection('New').createdAt)));assert.ok(Number.isFinite(Date.parse(makeSpace('New').collections[0].createdAt)));
});
test('calendar-invalid dates remain unknown and original reserved collection dates survive a delayed restore',()=>{
  assert.equal(collectionDate('2026-02-31T12:00:00Z'),null);assert.equal(collectionDate('2026-13-01T12:00:00Z'),null);assert.equal(collectionDate('2024-02-29T12:00:00Z'),'2024-02-29T12:00:00.000Z');
  assert.equal(collectionDate('2026-12-10T12:00:00'),null);
  const {workspace}=fixture();workspace.organizations[0].spaces[0].collections[0].createdAt='2020-01-01T00:00:00.000Z';
  const restored=planWorkspaceImport(emptyWorkspace(),parseImport(JSON.stringify(exportWorkspace(workspace)))).next;
  assert.equal(restored.organizations[0].spaces[0].collections[0].createdAt,'2020-01-01T00:00:00.000Z');
});
const luminance=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
test('V20 collection labels and reading text stay readable across seven colors and eight themes',()=>{
  for(const theme of themes)for(const [key,variants]of Object.entries(collectionPalettes)){
    const p=variants[theme.dark?'dark':'light'];
    for(const [fg,bg]of [[key==='ambar'?'#302600':theme.ink,p.head],[key==='ambar'?'#514000':p.accent,p.head],[theme.ink,p.inner],[theme.muted,p.hover],[p.accent,p.shell],[key==='ambar'?'#302600':p.accent,p.icon]]){
      const [a,b]=[luminance(fg),luminance(bg)].sort((a,b)=>a-b);assert.ok((b+.05)/(a+.05)>=4.5,`${theme.id}/${key}: ${fg} on ${bg}`);
    }
  }
});
