import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace,exportWorkspace} from '../src/organizations.js';
import {archiveItem,restoreItem} from '../src/archive.js';
import {parseImport,planWorkspaceImport} from '../src/imports.js';
import {selectionBackup} from '../src/backup-selection.js';
import {makeCollection} from '../src/library.js';
import {previewMetadata} from '../src/preview-metadata.js';

function fixture(){
  const w=emptyWorkspace(), org=w.organizations[0],space=org.spaces[0];
  const c=makeCollection('Work');space.collections.push(c);
  org.tags=[{id:'topic',name:'Work'}];
  c.links.push({id:'first',url:'https://example.org/',title:'Example',tagIds:['topic'],createdAt:new Date().toISOString()});
  org.pinnedItems=[{type:'link',id:'first'}];
  return {w,org,c,space};
}
test('Archive removes pins and refuses missing targets without discarding the link',()=>{
  const {org,space,c}=fixture();
  const {key}=archiveItem(org,'link','first');
  assert.equal(org.pinnedLinkIds.length,0);
  space.collections.pop();
  assert.throws(()=>restoreItem(org,key));
  restoreItem(org,key,space.collections[0].id);
  assert.equal(org.archive.length,0);
  assert.equal(space.collections[0].links[0].title,'Example');
  assert.equal(c.links.length,0);
});
test('Full backup preserves archive and tags, partial backup omits unrelated archive',()=>{
  const {w,org,c}=fixture();
  const {key}=archiveItem(org,'collection',c.id);
  assert.equal(selectionBackup(w,new Set(['0/0'])).organizations[0].archive,undefined);
  const source=parseImport(JSON.stringify(exportWorkspace(w)));
  const merged=planWorkspaceImport(emptyWorkspace(),source).next;
  const next=planWorkspaceImport(merged,source).next.organizations[0];
  assert.equal(next.archive.length,1);
  restoreItem(next,key,next.spaces[0].id);
  const link=next.spaces[0].collections.at(-1).links[0];
  assert.equal(link.url,'https://example.org/');
  assert.deepEqual(link.tagIds,[next.tags[0].id]);
});
test('JSON-LD and article image fallback respect public URL rules',()=>{
  const base='https://example.org/';
  assert.equal(previewMetadata('<script type="application/ld+json">{"image":{"url":"/art.jpg"}}</script>',base).image,base+'art.jpg');
  assert.equal(previewMetadata('<main><img src="/logo.png" width="500" height="400"><img src="/hero.png"></main>',base).image,base+'hero.png');
  assert.equal(previewMetadata('<img src="https://localhost/hero.png">',base).image,'');
});
