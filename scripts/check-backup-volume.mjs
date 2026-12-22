// Disposable profile. Data is generated locally and never sent to a remote site.
import {chromium} from 'playwright-core';
import {mkdtempSync,mkdirSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir=resolve('dist-extension');
const pwa=process.argv.includes('--pwa');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!/^\/[\w.\/-]+$/.test(path)||path.includes('..'))return res.writeHead(404).end();
  try{
    const bytes=await readFile(resolve('dist','.'+path));
    res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'application/octet-stream');
    res.end(bytes);
  }catch{res.writeHead(404).end();}
});
if(pwa)await new Promise(done=>server.listen(0,'127.0.0.1',done));
mkdirSync('.tmp/v32',{recursive:true});
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/v32/volume-')),{channel:'chromium',headless:true,args:pwa?[]:['--disable-extensions-except='+dir,'--load-extension='+dir]});
try{
 const root=pwa?'http://127.0.0.1:'+server.address().port:'chrome-extension://'+new URL((context.serviceWorkers()[0]||await context.waitForEvent('serviceworker')).url()).host;
 const page=await context.newPage();
 page.on('pageerror',e=>console.error(e.message));
 page.setDefaultTimeout(120000);
 const click=k=>page.locator('[data-step="'+k+'"]').first().click();
 const original=process.argv.includes('--many');
 for(const mb of original?[25]:[25,50,100]){
   await page.goto(root+'/index.html#org/biblioteca-personal/import');
   await page.waitForSelector('#import-file',{state:'attached'});
   const started=Date.now();
   const n=await page.evaluate(({mb,original})=>{
     const note='á'.repeat(2048),links=[],size=mb*256;
     for(let i=0;i<size;i++)links.push({id:'item-'+i,url:'https://example.org/'+i,title:'Guía '+i,meta:{note}});
     const groups=original?links.map((l,i)=>({id:'c'+i,name:'Lote '+i,links:[l]})):[{id:'lote',name:'Prueba',links}];
     const data={format:'enlaces',version:5,organizations:[{id:'biblioteca-personal',name:'Biblioteca personal',tags:[],spaces:[{id:'personal',name:'Personal',collections:groups}]}]};
     const f=new File([JSON.stringify(data)],'volumen.json',{type:'application/json'});
     const transfer=new DataTransfer();transfer.items.add(f);
     const input=document.querySelector('#import-file');input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));return size;
   },{mb,original});
   await click('next');await click('review');await click('save');await page.getByText('Importación completada').waitFor();
   await click('close');await page.reload();await page.waitForSelector('h1');
   const stats=await page.evaluate(()=>new Promise((ok,fail)=>{
     const q=indexedDB.open('enlaces-local');q.onsuccess=()=>{
       const tx=q.result.transaction('library'),req=tx.objectStore('library').get('main');
       req.onsuccess=()=>{const links=req.result.organizations[0].spaces[0].collections.flatMap(c=>c.links);ok([links.length,links.at(-1).meta.note.length]);};req.onerror=fail;
     };
   }));
   assert.deepEqual(stats,[n,2048]);
   await page.click('[data-action=sidebar-tools]');await page.click('[data-sidebar-export]');
   const result=page.waitForEvent('download');await click('next');const download=await result;
   const bytes=statSync(await download.path()).size;assert.ok(bytes>mb*1024*1024);
   if(mb===100){
     await page.goto(root+'/index.html#org/biblioteca-personal/import');
     await page.locator('#import-file').setInputFiles(await download.path());
     await click('next');await click('review');
     await page.getByText('Revisar importación',{exact:true}).waitFor({timeout:15000});
     assert.equal(await page.locator('.transfer-total').filter({hasText:'Copias omitidas'}).locator('b').textContent({timeout:3000}),String(n));
     assert.equal(await page.locator('[data-step=save]').count(),0);
     console.log('Reimportación sin cambios OK');
   }
   console.log(JSON.stringify({pwa,mb,n,original,bytes,elapsedMs:Date.now()-started}));
 }
} finally {await context.close();if(pwa)server.close();}
