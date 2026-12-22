import test from 'node:test';
import assert from 'node:assert/strict';
import {captureCatalog,authorizedOverlay} from '../src/extension/overlay-model.js';
const base='chrome-extension://example/capture-overlay.html';
const session={createdAt:Date.now(),mode:'overlay',source:{id:10,incognito:false}};
const sender={tab:{id:10,incognito:false},frameId:2,documentId:'doc',url:base+'?session=x'};
test('overlay sessions authorize the source tab and bind one extension document',()=>{
 assert.equal(authorizedOverlay(session,sender,base),true);
 for(const other of [{...sender,tab:{id:11}},{...sender,frameId:0},{...sender,url:'https://example.org'},{...sender,tab:{id:10,incognito:true}}])assert.equal(authorizedOverlay(session,other,base),false);
 assert.equal(authorizedOverlay({...session,createdAt:0},sender,base),false);
 assert.equal(authorizedOverlay({...session,frame:{tabId:10,frameId:2,documentId:'different'}},sender,base),false);
 assert.equal(authorizedOverlay({...session,mode:'fallback',fallbackTabId:10},{...sender,frameId:0},base),true);
 assert.equal(authorizedOverlay({...session,mode:'fallback',fallbackTabId:10},sender,base),false);
});
test('capture catalog exposes identities and counts, never other saved URLs, titles or notes',()=>{
 const source={organizations:[{id:'org',name:'Work',tags:[{name:'secret'}],spaces:[{id:'space',name:'Design',collections:[{id:'col',name:'Refs',links:[{url:'https://private.example',title:'Private title',meta:{notes:'Secret'}}]}]}]}]};
 const catalog=captureCatalog(source),serialized=JSON.stringify(catalog);
 for(const value of ['private.example','Private title','Secret'])assert.ok(!serialized.includes(value));
 assert.equal(catalog.organizations[0].tags[0].name,'secret');
 assert.equal(catalog.organizations[0].spaces[0].collections[0].links.length,1);
});
