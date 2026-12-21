import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLibrary, allLinks } from '../src/library.js';
import { pinUrl, pinnedEntries } from '../src/pinned-links.js';
test('URL capture reuses a saved link without changing metadata or location',()=>{
  const org=emptyLibrary();org.spaces[0].collections.push({id:'c',name:'Colección',links:[{id:'existing',url:'https://example.com/',title:'Mi título',notes:'Conservar',tagIds:['t']}]});
  assert.equal(pinUrl(org,'example.com').id,'existing');assert.equal(allLinks(org).length,1);assert.equal(org.spaces[0].collections[1].links[0].title,'Mi título');
  assert.equal(pinUrl(org,'https://example.com').alreadyPinned,true);assert.equal(pinnedEntries(org).length,1);
});
test('new URL is saved and pinned once in the default inbox',()=>{
  const org=emptyLibrary();const result=pinUrl(org,'https://example.org/article?x=1#part');
  assert.equal(allLinks(org).length,1);assert.equal(org.spaces[0].collections[0].links[0].id,result.id);assert.equal(pinnedEntries(org)[0].link.url,'https://example.org/article?x=1#part');
});
test('full capacity rejects new links without modifying the library',()=>{
  const org=emptyLibrary();for(let i=0;i<9;i++)pinUrl(org,`https://example.org/${i}`);
  const before=structuredClone(org);assert.throws(()=>pinUrl(org,'https://example.org/extra'),/9 enlaces/);assert.deepEqual(org,before);assert.equal(pinUrl(org,'https://example.org/0').alreadyPinned,true);
});
test('URL capture rejects executable schemes, credentials and malformed input',()=>{
  for(const value of ['javascript:alert(1)','data:text/html,a','file:///secret','https://name:password@example.com','not a url','']){
    const org=emptyLibrary();assert.throws(()=>pinUrl(org,value),/dirección web/);assert.equal(allLinks(org).length,0);
  }
});
