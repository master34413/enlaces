import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
mkdirSync('.tmp/extension',{recursive:true});
let requests=0;
const image=readFileSync('public/icons/icon-192.png');
const server=createServer((request,response)=>{
  response.setHeader('Access-Control-Allow-Origin','*');
  if(request.url.split('?')[0]==='/page') { requests++; response.setHeader('Content-Type','text/html');response.end('<meta property="og:image" content="/image"><meta property="og:description" content="Descripción de la página"><meta property="og:title" content="No reemplazar el título">'); }
  else if(request.url==='/image'){requests++;response.setHeader('Content-Type','image/png');response.end(image);}
  else {response.setHeader('Content-Type','text/html');response.end('No preview here');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://preview.test:${server.address().port}/page`;
const extension=resolve('dist-extension'), profile=mkdtempSync(resolve('.tmp/extension/previews-'));
const context=await chromium.launchPersistentContext(profile,{...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--host-resolver-rules=MAP preview.test 127.0.0.1','--no-proxy-server']});
try {
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const root=`chrome-extension://${new URL(worker.url()).host}`;
  const page=await context.newPage();
  await page.goto(`${root}/index.html`);await page.locator('h1').waitFor();
  const denied=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(denied.ok,false);assert.ok(denied.error.includes('permiso'));assert.equal(requests,0);
  // Permission gate is mocked only for this test. The local fixture supplies CORS;
  // granting a real optional-host permission requires the browser's native prompt.
  await worker.evaluate(()=>{chrome.permissions.contains=async()=>true;});
  await page.evaluate(async url=>{
    const workspace={schemaVersion:4,revision:1,organizations:[{id:'demo',name:'Prueba',tags:[],spaces:[{id:'personal',name:'Personal',collections:[{id:'photos',name:'Con imágenes',links:[{id:'one',url,title:'Mi título guardado',createdAt:'2026-01-01T00:00:00Z'}]}]}]}]};
    const request=indexedDB.open('enlaces-local',1);
    const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);});
    await new Promise((resolve,reject)=>{const tx=db.transaction('library','readwrite');tx.objectStore('library').put(workspace,'main');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
  },url);
  await page.goto(`${root}/index.html#org/demo/collection/photos`);await page.reload();await page.locator('.link-card-title').waitFor();
  const fetched=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(fetched.ok,true,JSON.stringify(fetched));
  await page.waitForFunction(()=>document.querySelector('.link-card-preview img')?.complete && document.querySelector('.link-card-preview img')?.naturalWidth>0);
  assert.equal(await page.locator('.link-card-title').textContent(),'Mi título guardado');
  assert.equal(await page.locator('.link-card-notes').textContent(),'Descripción de la página');
  const photo=await page.locator('.link-card-preview').boundingBox(),title=await page.locator('.link-card-title').boundingBox();
  assert.equal(photo.width,96);assert.equal(photo.height,88);assert.ok(title.x+title.width<=photo.x);
  await page.screenshot({path:'.tmp/extension/preview-card.png'});
  const before=requests;
  await context.setOffline(true);await page.reload();
  await page.waitForFunction(()=>document.querySelector('.link-card-preview img')?.naturalWidth>0);
  assert.equal(requests,before,'Cached preview must not fetch remotely during offline rendering');
  const failed=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(failed.ok,false);assert.equal(await page.locator('.link-card-preview img').evaluate(image=>image.naturalWidth>0),true);
  await context.setOffline(false);
  const privateUrl=await page.evaluate(()=>chrome.runtime.sendMessage({type:'preview:fetch',url:'http://127.0.0.1/private'}));assert.equal(privateUrl.ok,false);
  // Fill the bounded cache with tiny synthetic entries; a new fetch evicts the oldest.
  await page.evaluate(async()=>{
    const request=indexedDB.open('enlaces-previews',1);const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);});
    await new Promise((resolve,reject)=>{const tx=db.transaction('images','readwrite');for(let n=0;n<159;n++)tx.objectStore('images').put({url:`https://fixture.test/${n}`,blob:new Blob(['x'],{type:'image/webp'}),size:1,updatedAt:n+1});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
  });
  const another=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url+'?second');assert.equal(another.ok,true);
  const cache=await page.evaluate(async()=>{
    const request=indexedDB.open('enlaces-previews',1);const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);});
    const records=await new Promise(resolve=>{const r=db.transaction('images').objectStore('images').getAllKeys();r.onsuccess=()=>resolve(r.result);});db.close();return records;
  });
  assert.equal(cache.length,160);assert.equal(cache.includes('https://fixture.test/0'),false);assert.ok(cache.includes(url));
  const report={permissionRequired:true,noFetchBeforePermission:true,metadataFetched:true,imageDecodedAndCompressed:true,lateralImage:true,titlePreserved:true,cachedOffline:true,failedRefreshPreservesImage:true,privateUrlRejected:true,cacheEvictsOldest:true};
  writeFileSync('.tmp/extension/previews-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await context.close();await new Promise(resolve=>server.close(resolve));}
