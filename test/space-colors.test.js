import test from 'node:test';
import assert from 'node:assert/strict';
import { assignColors, spaceColors, spaceColor, validSpaceColor } from '../src/space-colors.js';
import { emptyWorkspace } from '../src/organizations.js';
import { makeSpace } from '../src/library.js';
import { prepareImport, selectionBackup } from '../src/backup-selection.js';
import { serializeBackup, readBackup } from '../src/backup-stream.js';

test('Old spaces use gray and unsupported folder values are ignored', () => {
  assert.equal(spaceColor({}),'gray');
  for (const value of ['__proto__','red',null,3,['blue']]) {
    assert.equal(validSpaceColor(value),false);
    assert.equal(spaceColor({folderColor:value}),'gray');
  }
});

test('Full and selected JSON backups preserve space colors without overwriting a local choice',async()=>{
  const input=emptyWorkspace(), org=input.organizations[0];
  org.spaces[0].folderColor='orange';
  for (const key of Object.keys(spaceColors)) {
    const space=makeSpace('Test '+key);
    space.folderColor=key;
    org.spaces.push(space);
  }
  const restore=async (dest,keys)=>{
    const data=await readBackup(serializeBackup(selectionBackup(input,keys)));
    return prepareImport(dest,data,{level:'original'}).next.organizations[0].spaces;
  };
  assert.deepEqual((await restore(emptyWorkspace())).map(spaceColor),org.spaces.map(spaceColor));
  const local=emptyWorkspace();
  local.organizations[0].spaces[0].folderColor='pink';
  assert.deepEqual((await restore(local,new Set(['0/0','0/2']))).map(spaceColor),['pink','blue']);
});

test('assign once per organization and space, exhaust palette before repeating, preserve gray',()=>{
  for(const length of [1,7,8,15]){
    const w={organizations:Array.from({length},()=>({spaces:Array.from({length},()=>({}))}))};
    assert.equal(assignColors(w,()=>0.45),true);
    for(const keys of [w.organizations.map(o=>o.railColor),...w.organizations.map(o=>o.spaces.map(spaceColor))]){
      assert(!keys.includes('gray'));
      for(let i=0;i<length;i+=7)assert.equal(new Set(keys.slice(i,i+7)).size,Math.min(7,length-i));
    }
    const s=w.organizations[0].spaces[0];
    s.folderColor='gray';
    w.organizations.reverse();
    assert.equal(assignColors(w,()=>assert.fail('unexpected recolor')),false);
    assert.equal(s.folderColor,'gray');
  }
});
test('organization colors survive JSON and respect a local choice',async()=>{
  const w=emptyWorkspace();
  w.organizations[0].railColor='purple';
  for(const keys of [undefined,new Set(['0/0'])]){
    const data=await readBackup(serializeBackup(selectionBackup(w,keys)));
    const local=emptyWorkspace();
    const restore=()=>prepareImport(local,data,{level:'original'}).next.organizations[0].railColor;
    assert.equal(restore(),'purple');
    local.organizations[0].railColor='orange';
    assert.equal(restore(),'orange');
  }
});

test('import into a different organization keeps the source folder color',async()=>{
  const w=emptyWorkspace();
  const space=makeSpace('Viajes');
  space.folderColor='green';
  w.organizations[0].spaces.push(space);
  const data=await readBackup(serializeBackup(selectionBackup(w,new Set(['0/1']))));
  const result=prepareImport(emptyWorkspace(),data,{level:'organization',ids:['+'],names:['Archivo']});
  assert.equal(result.next.organizations.at(-1).spaces.find(s=>s.name==='Viajes').folderColor,'green');
});
