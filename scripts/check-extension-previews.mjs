import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
mkdirSync('.tmp/extension',{recursive:true});
let requests=0;
const image=readFileSync('public/icons/icon-192.png');
const server=createServer((request,response)=>{
  if(request.url==='/favicon.ico'){
    response.setHeader('Access-Control-Allow-Origin','*');
    response.setHeader('Content-Type','image/png');
    response.end(readFileSync('extension/site-icons/youtube.png'));
    return;
  }
  response.setHeader('Access-Control-Allow-Origin','*');
  if(request.url.split('?')[0]==='/page') { requests++; response.setHeader('Content-Type','text/html');response.end('<meta property="og:image" content="/image"><meta property="og:description" content="Descripción de la página"><meta property="og:title" content="No reemplazar el título">' + ' '.repeat(1100000)); }
  else if(request.url==='/image'){requests++;response.setHeader('Content-Type','image/png');response.end(image);}
  else {response.setHeader('Content-Type','text/html');response.end('No preview here');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`https://preview.test:${server.address().port}/page`;
const extension=resolve('dist-extension'), profile=mkdtempSync(resolve('.tmp/extension/previews-'));
const context=await chromium.launchPersistentContext(profile,{...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),locale:'es-ES',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--host-resolver-rules=MAP preview.test 127.0.0.1','--no-proxy-server']});
try {
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const root=`chrome-extension://${new URL(worker.url()).host}`;
  const page=await context.newPage();
  page.on('pageerror',console.error);
  page.setDefaultTimeout(4000);
  await page.goto(`${root}/index.html`);await page.locator('h1').waitFor();
  const denied=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(denied.ok,false);assert.match(denied.error,/permiso|permission/i);assert.equal(requests,0);
  // Permission gate is mocked only for this test. The local fixture supplies CORS;
  // granting a real optional-host permission requires the browser's native prompt.
  await worker.evaluate(()=>{
    chrome.permissions.contains=async()=>true;
    // Only the local test server speaks HTTP. Keep the logical URL HTTPS.
    const fetchFixture = self.fetch.bind(self);
    self.fetch = async (url, options) => {
      if (new URL(url).hostname !== 'preview.test') throw new Error('Unexpected network request');
      const response = await fetchFixture(url.replace('https:', 'http:'), options);
      Object.defineProperty(response, 'url', {value:url});
      return response;
    };
  });
  await page.evaluate(async url=>{
    const workspace={schemaVersion:4,revision:1,organizations:[{id:'demo',name:'Prueba',tags:[],spaces:[{id:'personal',name:'Personal',collections:[{id:'photos',color:'verde',name:'Con imágenes',links:[{id:'one',url,title:'Mi título guardado',createdAt:'2026-01-01T00:00:00Z'}]}]}]}]};
    workspace.organizations[0].spaces.push({id:'vacant',name:'Vacío',collections:[]});
    workspace.organizations[0].spaces.push({id:'tools',name:'Tools',collections:[{id:'tools-c',name:'AI',links:[
      {id:'chat',title:'ChatGPT',url:'https://chatgpt.com/',createdAt:'2026-01-02T00:00:00Z'},
      {id:'video',title:'YouTube',url:'https://youtube.com/',createdAt:'2026-01-03T00:00:00Z'}
    ]}]});
    workspace.organizations[0].spaces[0].collections.push({id:'pending',name:'Later',sourceKey:'organum:organize-later',
      links:[{id:'pending-chat',title:'ChatGPT',url:'https://chatgpt.com/',createdAt:'2026-01-02T00:00:00Z'}]});
    workspace.organizations[0].pinnedLinkIds=['chat'];
    const request=indexedDB.open('enlaces-local');
    const db=await new Promise(resolve=>{request.onsuccess=()=>resolve(request.result);});
    await new Promise((resolve,reject)=>{const tx=db.transaction('library','readwrite');tx.objectStore('library').put(workspace,'main');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});db.close();
  },url);
  await page.goto(`${root}/index.html#org/demo/collection/photos`);await page.reload();await page.locator('.link-card-title').waitFor();
  await page.locator('[data-pin-link=chat] img.loaded[src="/site-icons/chatgpt.png"]').waitFor();
  const fallback = page.locator('.gallery-cover');
  await fallback.locator('.site-favicon').evaluate(img=>{
    img.src=img.src.replace('https:', 'http:');
  });
  await fallback.locator('canvas').waitFor();
  assert.equal(await fallback.locator('.site-favicon').isVisible(),true);
  assert.equal(await page.locator('.gallery-site canvas').count(),0);
  for (const theme of ['slate','light']) {
    await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
    await fallback.screenshot({path:'.tmp/extension/solid-'+theme+'.png'});
  }
  await fallback.locator('.site-favicon').evaluate(img=>img.src='data:image/png;base64,AAAA');
  await fallback.locator('canvas').waitFor({state:'detached'});
  assert.equal(await fallback.locator('.favicon-fallback').innerText(),'P');
  await page.reload();
  await page.locator('.heading [data-action=preview-collection]').click();
  await page.locator('.preview-dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  const fetched=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(fetched.ok,true,JSON.stringify(fetched));
  assert.equal(fetched.hasImage,true);
  await page.locator('.gallery-site img.loaded[src^="data:image/png"]').waitFor();
  await page.waitForFunction(()=>document.querySelector('.gallery-cover > img')?.complete && document.querySelector('.gallery-cover > img')?.naturalWidth>0);
  assert.equal(await page.locator('.link-card-title').textContent(),'Mi título guardado');
  assert.equal(await page.locator('.link-card-notes').textContent(),'Descripción de la página');
  const photo=await page.locator('.gallery-cover').boundingBox(),title=await page.locator('.link-card-title').boundingBox();
  assert.ok(photo.width > 220 && Math.abs(photo.width/photo.height - 2.32)<0.02);
  assert.ok(photo.y + photo.height <= title.y);
  const menu=page.locator('#action-menu');
  await page.locator('[data-action=link-menu]').first().click();
  await menu.locator('[data-action=update-preview]').click();
  await page.locator('.preview-dialog[open]').waitFor();
  assert.equal(await page.locator('.preview-auto input').isChecked(),false);
  await page.evaluate(()=>{
    chrome.permissions.request = async ({origins}) => origins.length === 1 && origins[0] === 'https://preview.test/*';
    chrome.permissions.contains = async () => true;
  });
  await page.locator('.preview-dialog [type=submit]').click();
  await page.waitForFunction(()=>document.querySelector('.preview-dialog [role=status]')?.textContent.includes('1 ·'));
  await page.waitForFunction(()=>document.querySelector('.preview-choices input')?.checked === false);
  await page.keyboard.press('Escape');
  await page.locator('[data-action=link-menu]').first().click();
  await menu.screenshot({path:'.tmp/extension/link-menu.png'});
  await menu.locator('[data-action=link-color]').click();
  await menu.screenshot({path:'.tmp/extension/color-menu.png'});
  await menu.locator('[data-action=color-back]').click();
  assert.equal(await menu.locator('[data-action=link-color]').evaluate(b=>b===document.activeElement),true);
  await menu.locator('[data-action=link-color]').click();
  await menu.locator('[data-color=violeta]').click();
  await page.locator('.link-card[data-tint=violeta]').waitFor();
  await page.locator('[data-action=set-collection-view][data-id=list]').click();
  await page.locator('.link-list-content').waitFor();
  assert.equal(await page.locator('.link-card').getAttribute('data-tint'),'violeta');
  await page.locator('[data-action=set-collection-view][data-id=cards]').click();
  await page.locator('[data-action=pin-picker]').first().click();
  await page.locator('#pin-url').waitFor();
  await page.locator('.sidebar-dialog').screenshot({path:'.tmp/extension/pin-url.png'});
  assert.equal(await page.locator('[data-choose-kind]').count(),0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('.gallery-cover > img')?.naturalWidth>0);
  await page.screenshot({path:'.tmp/extension/preview-card.png'});
  await page.setViewportSize({width:320,height:620});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:1280,height:720});
  const before=requests;
  await context.setOffline(true);await page.reload();
  await page.locator('.gallery-site img.loaded[src^="data:image/png"]').waitFor();
  await page.locator('[data-pin-link=chat] img.loaded[src="/site-icons/chatgpt.png"]').waitFor();
  await page.waitForFunction(()=>document.querySelector('.gallery-cover > img')?.naturalWidth>0);
  assert.equal(requests,before,'Cached preview must not fetch remotely during offline rendering');
  const failed=await page.evaluate(url=>chrome.runtime.sendMessage({type:'preview:fetch',url}),url);
  assert.equal(failed.ok,false);assert.equal(await page.locator('.gallery-cover > img').evaluate(image=>image.naturalWidth>0),true);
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
  await page.evaluate(async()=>{
    chrome.permissions.contains=async()=>true;
    await chrome.storage.local.set({'preview:https://preview.test/*':true});
    location.hash='#org/demo/space/personal';
  });
  for (const mode of [0,1,2]) {
    await page.locator(`[data-action=space-view][data-id="${mode}"]`).click();
    await page.locator('[data-action=quick-open][data-id=photos]').first().click();
    const bar=page.locator('#quick-form');
    const firstLink=page.locator('[data-collection-card=photos] .card-links, [data-collection-card=photos] .row-links').first();
    assert.ok((await bar.boundingBox()).y < (await firstLink.boundingBox()).y);
    if (mode===0) {
      await page.locator('[data-collection-card=photos]').screenshot({path:'.tmp/extension/quick-inline.png'});
      await page.locator('#quick-url').press('Enter');
      await page.locator('#quick-url[aria-invalid=true]').waitFor();
    }
    await page.locator('#quick-url').press('Escape');
    assert.equal(await bar.count(),0);
    await page.locator('[data-action=quick-open][data-id=photos]').first().click();
    await page.locator('#quick-url').fill(url+'?quick='+mode);
    await page.locator('#quick-url').press('Enter');
    await page.waitForFunction(expected=>document.body.innerText.includes(expected),'No reemplazar el título');
    await page.waitForFunction(n=>[...document.querySelectorAll('a')].some(a=>a.href.includes('?quick='+n) && a.innerText.includes('No reemplazar el título')),mode);
    await page.locator('[data-action=undo]').click();
    await page.waitForFunction(n=>![...document.querySelectorAll('a')].some(a=>a.href.includes('?quick='+n)),mode);
  }
  await page.locator('[data-action=space-view][data-id="0"]').click();
  for (const theme of ['dark','slate','light']) {
    const actual = await page.evaluate(t=>{
      document.documentElement.dataset.theme=t;
      document.documentElement.dataset.appearance=t==='light'?'light':'dark';
      const card=document.querySelector('.collection-card[data-color=verde]');
      const color=el=>getComputedStyle(el).backgroundColor;
      const equal=(selector,token)=>{
        const probe=document.createElement('span');
        probe.style.backgroundColor='var('+token+')';
        card.append(probe);
        const ok=color(selector?card.querySelector(selector):card)===color(probe);
        probe.remove();
        return ok;
      };
      return {shell:equal(null,'--card-shell'),header:equal('.collection-head','--card-header'),body:equal('.card-links','--card-body'),rail:color(document.querySelector('.rail'))};
    },theme);
    assert.ok(actual.shell && actual.header && actual.body,JSON.stringify({theme,actual}));
    if(theme==='dark') assert.equal(actual.rail,'rgb(16, 16, 16)');
    if(theme==='slate') assert.equal(actual.rail,'rgb(27, 29, 35)');
    await page.screenshot({path:'.tmp/extension/theme-'+theme+'.png'});
  }
  await page.evaluate(()=>{location.hash='#org/demo/space/tools';});
  await page.locator('[data-collection-card=tools-c] img.loaded[src="/site-icons/chatgpt.png"]').waitFor();
  await page.evaluate(()=>{
    window.testOpens=[];
    chrome.tabs.create=async opts=>window.testOpens.push(opts);
  });
  const open=page.locator('[data-collection-card=tools-c] [data-action=open-collection-links]');
  await open.click();
  const batch=page.locator('#dialog.batch-open-dialog[open]');
  await batch.waitFor();
  assert.ok(await batch.locator('footer [data-action=close-dialog]').evaluate(e=>e===document.activeElement));
  await batch.screenshot({path:'.tmp/extension/confirm-open.png'});
  await page.keyboard.press('Escape');
  await batch.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>window.testOpens.length),0);
  await page.locator('[data-collection-card=tools-c] [data-action=collection-menu]').click();
  await page.locator('#action-menu [data-action=open-collection-links]').click();
  await batch.locator('button[type=submit]').click();
  await page.waitForFunction(()=>window.testOpens.length===2);
  assert.deepEqual(await page.evaluate(()=>window.testOpens.map(x=>[x.url,x.active])),[['https://chatgpt.com/',false],['https://youtube.com/',false]]);
  await page.evaluate(()=>{location.hash='#org/demo/later';});
  await page.locator('.organizer-row img.loaded[src="/site-icons/chatgpt.png"]').waitFor();
  await page.evaluate(()=>{location.hash='#org/demo/space/vacant';});
  await page.waitForFunction(()=>document.querySelector('#contenido h1')?.innerText.includes('Vacío'));
  assert.equal(await page.locator('#contenido [data-action=space-menu]').count(),0);
  assert.equal(await page.locator('.rail [data-action=space-menu][data-id=vacant]').count(),1);
  const report={confirmBeforeOpening:true,inlineBar:true,bundledPin:true,emptySpaceMenu:true,themeAndCollectionColors:true,quickTitlesAndUndo:true,permissionRequired:true,noFetchBeforePermission:true,metadataFetched:true,imageDecodedAndCompressed:true,galleryCover:true,titlePreserved:true,cachedOffline:true,failedRefreshPreservesImage:true,privateUrlRejected:true,cacheEvictsOldest:true};
  writeFileSync('.tmp/extension/previews-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await context.close();await new Promise(resolve=>server.close(resolve));}
