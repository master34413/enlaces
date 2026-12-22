import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionCatalog, mergeRecent, recentCollections, collectionExists} from '../src/collection-access.js';
const workspace={organizations:[{id:'a',name:'Work',spaces:[{id:'s',name:'Diseño',collections:Array.from({length:128},(_,i)=>({id:String(i),name:'Referencias '+i,links:[]}))}]},{id:'b',name:'Home',spaces:[{id:'s',name:'Reading',collections:[{id:'0',name:'Referencias 0',links:[{}]}]}]}]};
test('128 destinations search by folded collection/space and keep organization identity',()=>{
  assert.equal(collectionCatalog(workspace,'a').length,128);
  assert.equal(collectionCatalog(workspace,'a','diseno referencias 127')[0].id,'127');
  assert.equal(collectionCatalog(workspace,'all','referencias 0').filter(row=>row.id==='0').length,2);
  assert.equal(collectionExists(workspace,'missing','0'),undefined);
});
test('recents deduplicate by compound identity, cap at 20 and resolve current catalog',()=>{
  let records=[];
  for(let i=0;i<30;i++)records=mergeRecent(records,'a',String(i),i);
  records=mergeRecent(records,'b','0',31);
  records=mergeRecent(records,'a','29',32);
  assert.equal(records.length,20); assert.equal(records[0].id,'29');
  const recent=recentCollections(collectionCatalog(workspace,'all'),[null,{orgId:'deleted',id:'0'},...records]);
  assert.equal(recent.length,6); assert.equal(recent[1].orgId,'b');
  workspace.organizations[0].spaces[0].collections[29].name='Renamed';
  assert.equal(recentCollections(collectionCatalog(workspace,'a'),records)[0].name,'Renamed');
  assert.doesNotThrow(()=>mergeRecent([null,{}],'a','1'));
});
