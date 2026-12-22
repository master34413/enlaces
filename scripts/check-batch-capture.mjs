import { chromium } from 'playwright-core';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const out=resolve('.tmp/batch-capture');mkdirSync(out,{recursive:true});
// The fixture pregrants tabs. The shipped manifest keeps it optional; native permission UI is a manual check.
const fixture=mkdtempSync(resolve(out,'extension-'));cpSync(resolve('dist-extension'),fixture,{recursive:true});
const manifest=JSON.parse(readFileSync(resolve(fixture,'manifest.json'),'utf8'));manifest.permissions.push('tabs');
writeFileSync(resolve(fixture,'manifest.json'),JSON.stringify(manifest));
writeFileSync(resolve(fixture,'fixture.html'),'<!doctype html><title>Fixture</title>');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve(out,'profile-')),{channel:'chromium',headless:true,locale:'es-ES',
  args:[`--disable-extensions-except=${fixture}`,`--load-extension=${fixture}`],viewport:{width:1000,height:800}});
const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
try {
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'), root=`chrome-extension://${new URL(worker.url()).host}`;
 const seed=await context.newPage();await seed.goto(root+'/fixture.html');
 // Seed v1 before any storage module runs: the new popup must migrate without losing this link.
 await seed.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('library');r.onsuccess=()=>{const d=r.result,t=d.transaction('library','readwrite');t.objectStore('library').put({schemaVersion:4,revision:1,organizations:[{id:'org',name:'Biblioteca personal',tags:[],spaces:[{id:'personal',name:'Referencias',collections:[{id:'existing',name:'Existente',links:[{id:'old',url:'https://already.example/item',title:'Anterior'}]}]}]}]},'main');t.oncomplete=()=>{d.close();res()};t.onabort=()=>rej(t.error)};r.onerror=()=>rej(r.error)}));
 await context.route('https://**/*',route=>route.fulfill({contentType:'text/html',body:`<title>${new URL(route.request().url()).hostname}</title>`}));
 for(const url of ['https://alpha.example/a','https://beta.example/b','https://alpha.example/a','https://already.example/item']){const p=await context.newPage();await p.goto(url);}
 const popup=await context.newPage();await popup.setViewportSize({width:400,height:600});await popup.goto(root+'/popup.html');await popup.locator('#capture-form').waitFor();
 const read=()=>popup.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const d=r.result,t=d.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>res(q.result);t.oncomplete=()=>d.close()};r.onerror=()=>rej(r.error)}));
 await popup.locator('[name=captureMode][value=window]').check();
 await popup.getByText('4 pestañas web de esta ventana',{exact:true}).waitFor();
 await popup.locator('#collection-trigger').click();await popup.locator('[data-collection-choice=existing]').click();
 assert.match(await popup.locator('#batch-selection').textContent(),/2 enlaces nuevos/);
 await popup.locator('[name=collectionMode][value=new]').check();await popup.locator('[name=newCollectionName]').fill('Lote nuevo');
 assert.match(await popup.locator('#batch-selection').textContent(),/3 enlaces únicos/);
 const compactLayouts=[];
 for(const [width,height]of [[400,510],[400,480],[320,510]]){
  await popup.setViewportSize({width,height});
  for(const mode of ['existing','new']){
   await popup.locator(`[name=collectionMode][value=${mode}]`).check();
   const layout=await popup.evaluate(()=>{const main=document.querySelector('#capture-main'),submit=document.querySelector('#capture-submit');return{width:innerWidth,height:innerHeight,client:main.clientHeight,scroll:main.scrollHeight,submitBottom:submit.getBoundingClientRect().bottom,horizontal:document.documentElement.scrollWidth>innerWidth+1};});
   assert(layout.scroll<=layout.client+1,JSON.stringify({mode,...layout}));assert(layout.submitBottom<=height,JSON.stringify(layout));assert.equal(layout.horizontal,false);compactLayouts.push({mode,...layout});
  }
 }
 await popup.setViewportSize({width:400,height:510});

 await popup.screenshot({path:resolve(out,'new-light.png'),fullPage:true});
 await popup.locator('#capture-submit').click();await popup.locator('#batch-result').waitFor();
 assert.match(await popup.locator('#batch-result').textContent(),/3 enlaces guardados en Lote nuevo/);
 let w=await read(), created=w.organizations[0].spaces[0].collections.find(c=>c.name==='Lote nuevo');
 assert.deepEqual(created.links.map(l=>l.url),['https://alpha.example/a','https://beta.example/b','https://already.example/item']);
 assert.equal(w.organizations[0].spaces[0].collections.find(c=>c.id==='existing').links.length,1);
 // Simultaneous retries return the committed receipt, not new links or a duplicate-name error.
 const receipt=await popup.evaluate(()=>new Promise(res=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const d=r.result,t=d.transaction('captureRequests'),q=t.objectStore('captureRequests').getAll();q.onsuccess=()=>res(q.result[0]);t.oncomplete=()=>d.close()}}));
 const replay=await popup.evaluate(async command=>Promise.all([1,2].map(()=>chrome.runtime.sendMessage({type:'organum:capture-batch',command}))),receipt.command);
 assert(replay.every(r=>r.ok&&r.result.insertedIds.length===3));
 const conflict=await popup.evaluate(command=>chrome.runtime.sendMessage({type:'organum:capture-batch',command:{...command,pages:[{url:'https://different.example'}]}}),receipt.command);assert.equal(conflict.ok,false);
 // Preserve the optional selection and use an existing collection.
 const extra=await context.newPage();await extra.goto('https://gamma.example/a');
 await popup.reload();await popup.locator('#capture-form').waitFor();await popup.locator('[name=captureMode][value=window]').check();
 await popup.getByText('5 pestañas web de esta ventana',{exact:true}).waitFor();
 await popup.locator('#batch-choose').click();assert.equal(await popup.locator('#batch-rows input').count(),5);
 const destinationBefore=await popup.locator('#destination-path').textContent();
 await popup.locator('#batch-rows input').first().uncheck();await popup.locator('#batch-back').click();
 assert.match(await popup.locator('#batch-selection').textContent(),/5 seleccionadas/);assert.equal(await popup.locator('#destination-path').textContent(),destinationBefore);
 await popup.locator('#batch-choose').click();await popup.locator('#batch-search').fill('gamma');assert.equal(await popup.locator('#batch-rows input').count(),1);
 await popup.locator('#batch-all').click();assert.match(await popup.locator('#batch-draft-count').textContent(),/4 de 5/);
 await popup.locator('#batch-search').fill('');assert.equal(await popup.locator('#batch-rows input').count(),5);await popup.keyboard.press('Escape');
 assert.match(await popup.locator('#batch-selection').textContent(),/5 seleccionadas/);
 await popup.locator('#batch-choose').click();await popup.screenshot({path:resolve(out,'picker.png')});
 const searchStyle=await popup.locator('#batch-search').evaluate(el=>{const s=getComputedStyle(el),p=getComputedStyle(el.closest('label'));return{appearance:s.appearance,border:s.borderWidth,outline:s.outlineStyle,shadow:s.boxShadow,containerRadius:p.borderRadius,icon:!!el.parentElement.querySelector('svg')};});
 assert.equal(searchStyle.appearance,'none');assert.equal(searchStyle.border,'0px');assert.equal(searchStyle.outline,'none');assert.equal(searchStyle.shadow,'none');assert(searchStyle.icon);

 assert(await popup.locator('#batch-done').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));

 await popup.locator('#batch-all').click();assert(await popup.locator('#batch-done').isDisabled());assert.match(await popup.locator('#batch-help').textContent(),/al menos una/);
 await popup.locator('#batch-rows .batch-tab-row').filter({hasText:'gamma.example'}).locator('input').check();
 await popup.locator('#batch-done').click();await popup.locator('#collection-trigger').click();
 await popup.locator('[data-collection-choice=existing]').click();await popup.locator('#capture-submit').click();
 await popup.locator('#batch-result').waitFor();w=await read();assert.equal(w.organizations[0].spaces[0].collections.find(c=>c.id==='existing').links.length,2);
 // Popup disappears after a durable command is sent; re-opening recovers the same result.
 const command={requestId:'close-popup-request',organizationId:'org',spaceId:'personal',destination:{kind:'existing',collectionId:'existing'},pages:[{url:'https://closed.example/a',title:'Cerrada'}]};
 await popup.evaluate(async command=>{const tab=(await chrome.tabs.query({active:true,currentWindow:true}))[0];await chrome.storage.local.set({[`organum:batch:${tab.windowId}`]:command});void chrome.runtime.sendMessage({type:'organum:capture-batch',command});},command);await popup.close();
 const recovered=await context.newPage();await recovered.goto(root+'/popup.html');await recovered.locator('#batch-result').waitFor();
 assert.match(await recovered.locator('#batch-result').textContent(),/1 enlace guardado/);
 // A failed library write rolls back both the collection and its links, then the same ID can retry.
 const aborted={requestId:'rollback-batch-request',organizationId:'org',spaceId:'personal',destination:{kind:'new',name:'Después del fallo'},pages:[{url:'https://rollback.example/a'}]};
 await worker.evaluate(()=>{globalThis.originalCapturePut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='library')throw new DOMException('Simulated disk failure','QuotaExceededError');return globalThis.originalCapturePut.apply(this,args)};});
 const failed=await recovered.evaluate(command=>chrome.runtime.sendMessage({type:'organum:capture-batch',command}),aborted);assert.equal(failed.ok,false);
 await worker.evaluate(()=>{IDBObjectStore.prototype.put=globalThis.originalCapturePut;});
 const afterFailure=await recovered.evaluate(()=>new Promise(res=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const d=r.result,t=d.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>res(q.result.organizations[0].spaces[0].collections.some(c=>c.name==='Después del fallo'));t.oncomplete=()=>d.close()}}));assert.equal(afterFailure,false);
 const retried=await recovered.evaluate(command=>chrome.runtime.sendMessage({type:'organum:capture-batch',command}),aborted);assert.equal(retried.ok,true);
 // Snapshot the shipped visual surface across themes and widths.
 await recovered.reload();await recovered.locator('#capture-form').waitFor();await recovered.locator('[name=captureMode][value=window]').check();await recovered.locator('#batch-choose').waitFor();
 const themes=['light','dark','bruma','lino','grafito','ciruela','marino','slate'];
 for(const theme of themes){await recovered.evaluate(theme=>{document.documentElement.dataset.theme=theme;document.documentElement.dataset.appearance=['dark','grafito','ciruela','marino'].includes(theme)?'dark':'light'},theme);await recovered.setViewportSize({width:400,height:600});assert(await recovered.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await recovered.screenshot({path:resolve(out,theme+'.png'),fullPage:true});}
 await recovered.setViewportSize({width:320,height:600});assert(await recovered.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await recovered.screenshot({path:resolve(out,'320.png'),fullPage:true});
 // Exercise a bounded 200-row catalog against a 50,000-link library; browser enumeration above uses real tabs.
 await recovered.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const d=r.result,t=d.transaction('library','readwrite'),s=t.objectStore('library'),q=s.get('main');q.onsuccess=()=>{const w=q.result;w.organizations[0].spaces[0].collections.find(c=>c.id==='existing').links.push(...Array.from({length:50000},(_,i)=>({id:`large-${i}`,url:`https://large.example/${i}`,title:`Referencia ${i}`})));s.put(w,'main');};t.oncomplete=()=>{d.close();res()};t.onabort=()=>rej(t.error)}}));
 await recovered.reload();await recovered.locator('#capture-form').waitFor();
 await recovered.evaluate(()=>{chrome.tabs.query=async()=>Array.from({length:200},(_,i)=>({id:10000+i,index:i,url:`https://many-tabs.example/${i}`,title:`Pestaña ${i}`}));});
 await recovered.locator('[name=captureMode][value=window]').check();await recovered.getByText('200 pestañas web de esta ventana',{exact:true}).waitFor();
 await recovered.setViewportSize({width:400,height:510});await recovered.locator('#batch-choose').click();assert.equal(await recovered.locator('#batch-rows input').count(),20);assert(await recovered.locator('#batch-scroll').evaluate(el=>el.scrollHeight>el.clientHeight));assert(await recovered.locator('#batch-done').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));await recovered.screenshot({path:resolve(out,'picker-200.png')});
 await recovered.locator('#batch-more').click();assert.equal(await recovered.locator('#batch-rows input').count(),40);
 await recovered.locator('#batch-done').click();await recovered.locator('[name=collectionMode][value=new]').check();await recovered.locator('[name=newCollectionName]').fill('Lote de 200');
 const saving=Date.now();await recovered.locator('#capture-submit').click();await recovered.locator('#batch-result').waitFor();
 assert.match(await recovered.locator('#batch-result').textContent(),/200 enlaces guardados/);const largeSaveMs=Date.now()-saving;
 // Native toolbar popup, without forcing its viewport dimensions.
 const nativeSource=await context.newPage();await nativeSource.goto('https://native-batch.example/item');await nativeSource.bringToFront();
 const cdp=await context.browser().newBrowserCDPSession();
 await worker.evaluate(async()=>{await chrome.action.setPopup({popup:'popup.html?nativeBatch=1'});await chrome.action.openPopup();});
 let target;
 for(let i=0;i<50&&!target;i++){target=(await cdp.send('Target.getTargets')).targetInfos.find(t=>t.url.includes('nativeBatch=1'));if(!target)await new Promise(r=>setTimeout(r,50));}
 assert(target,'Native batch popup opened');const {sessionId}=await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:false});
 let seq=0;const messages=new Map();cdp.on('Target.receivedMessageFromTarget',event=>{if(event.sessionId!==sessionId)return;const m=JSON.parse(event.message);if(messages.has(m.id)){const cb=messages.get(m.id);messages.delete(m.id);m.error?cb.reject(Error(JSON.stringify(m.error))):cb.resolve(m.result);}});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;messages.set(id,{resolve,reject});void cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method,params})}).catch(reject)});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,30));}throw Error(`Native popup wait: ${expression}`)};
 const click=async selector=>{const p=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});};
 await wait(`!!document.querySelector('[name=captureMode]')`);await click('label:has([name=captureMode][value=window])');
 await wait(`document.querySelector('#batch-count').textContent.includes('pestañas web')`);
 const nativeLayouts=[];
 for(const mode of ['existing','new']){
  await click(`label:has([name=collectionMode][value=${mode}])`);
  const layout=await evaluate(`(()=>{const m=document.querySelector('#capture-main');return{height:innerHeight,client:m.clientHeight,scroll:m.scrollHeight,submitBottom:document.querySelector('#capture-submit').getBoundingClientRect().bottom};})()`);
  assert(layout.scroll<=layout.client+1,JSON.stringify({mode,...layout}));assert(layout.submitBottom<=layout.height);nativeLayouts.push({mode,...layout});
 }

 await click('#batch-choose');
 await wait(`document.querySelector('#capture-form').hasAttribute('data-selecting')`);
 const nativePicker=await evaluate(`(()=>{const m=document.querySelector('#capture-main');return {headerTop:document.querySelector('.capture-header').getBoundingClientRect().top,footerBottom:document.querySelector('#batch-done').getBoundingClientRect().bottom,height:innerHeight,mainScroll:m.scrollHeight,mainClient:m.clientHeight,rootScroll:document.scrollingElement.scrollTop};})()`);
 assert(nativePicker.headerTop>=0,JSON.stringify(nativePicker));assert(nativePicker.footerBottom<=nativePicker.height,JSON.stringify(nativePicker));assert.equal(nativePicker.rootScroll,0);
 writeFileSync(resolve(out,'native-picker.png'),Buffer.from((await call('Page.captureScreenshot')).data,'base64'));
 await click('#batch-back');
 await evaluate(`document.querySelector('[name=newCollectionName]').value='Desde popup real';document.querySelector('[name=newCollectionName]').dispatchEvent(new Event('input',{bubbles:true}))`);
 await click('#capture-submit');await wait(`!document.querySelector('#batch-result').hidden`);
 const nativeResult=await evaluate(`({text:document.querySelector('#batch-result').textContent,width:innerWidth,height:innerHeight,horizontal:document.documentElement.scrollWidth>innerWidth+1})`);
 assert.match(nativeResult.text,/5 enlaces guardados/);assert.equal(nativeResult.horizontal,false);assert(nativeResult.height<=600);
 writeFileSync(resolve(out,'native-popup.png'),Buffer.from((await call('Page.captureScreenshot')).data,'base64'));
 assert.deepEqual(errors,[]);
 const report={compactLayouts,nativeLayouts,nativePicker,searchStyle,migrationV1:true,newCollection:true,existingCollection:true,selection:true,draftCancel:true,filteredSelection:true,pickerFooterVisible:true,order:true,deduplication:true,replay:true,conflictingRequest:true,closedPopupRecovery:true,failedWriteRollback:true,retryAfterFailure:true,actualNativeBatchPopup:nativeResult,large:{existingLinks:50000,catalogTabs:200,initialRows:20,expandedRows:40,inserted:200,saveAndConfirmationMs:largeSaveMs,tabCatalog:'controlled API fixture'},themes,errors,optionalPermissionPrompt:'Not verified: pregranted in fixture'};
 writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await context.close();}
