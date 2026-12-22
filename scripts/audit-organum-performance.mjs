import {chromium} from 'playwright-core';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const label=process.argv[2]||'after',base=resolve('.tmp/performance-organum');mkdirSync(base,{recursive:true});
const extension=resolve(process.env.ORGANUM_AUDIT_EXTENSION||'dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve(base,'profile-')),{channel:'chromium',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],viewport:{width:1440,height:1000},reducedMotion:'reduce'});
await context.route('https://**/*',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="green"/></svg>'}));
await context.addInitScript(()=>{window.auditLong=[];new PerformanceObserver(list=>window.auditLong.push(...list.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});});
const errors=[];context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),root=`chrome-extension://${new URL(worker.url()).host}`;
 const library=await context.newPage();await library.goto(root+'/index.html');await library.locator('h1').waitFor();
 const fixture=await library.evaluate(async()=>{
  const org={id:'audit',name:'Biblioteca de auditoría',tags:[{id:'tag',name:'Referencia',color:'azul'}],spaces:[{id:'personal',name:'Personal',collections:[{id:'inbox:personal',name:'Sin clasificar',links:[]}]}]};let count=0;
  for(let i=0;i<4589;i++){const n=i===0?26:i<=352?7:6;const c={id:`c${i}`,name:`Colección ${i}`,links:Array.from({length:n},(_,j)=>({id:`l${i}-${j}`,url:`https://site${i%40}.example/${i}/${j}`,title:`Referencia ${i} / ${j}`,tagIds:j===0?['tag']:[]}))};count+=n;org.spaces[0].collections.push(c);}
  const w={schemaVersion:4,revision:1,organizations:[org]};
  await new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(w,'main');t.oncomplete=()=>{db.close();res()};t.onerror=()=>rej(t.error)};r.onerror=()=>rej(r.error)});location.hash='#org/audit/space/personal';return{collections:4589,links:count};
 });assert.equal(fixture.links,27906);await library.reload();await library.locator('[data-collection-card=c0]').waitFor();
 const reorder=[];
 for(const kind of ['space','cards','list']){
  await library.goto(root+`/index.html#org/audit/${kind==='space'?'space/personal':'collection/c0'}`);await library.locator('h1').waitFor();
  if(kind!=='space')await library.locator(`[data-action=set-collection-view][data-id=${kind}]`).click();
  for(const action of ['lower-link','raise-link']){
   await library.evaluate(()=>{window.auditRefs=[...document.querySelectorAll('.site-favicon')];window.auditLoads=0;window.auditNewImages=0;window.auditLong=[];document.addEventListener('load',window.auditLoad=e=>{if(e.target.matches?.('.site-favicon'))window.auditLoads++},true);window.auditObs=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.nodeType===1)window.auditNewImages+=(n.matches('.site-favicon')?1:0)+(n.querySelectorAll?.('.site-favicon').length||0);});window.auditObs.observe(document.querySelector('#app'),{childList:true,subtree:true});});
   const menu=library.locator('[data-link-id="l0-1"] [data-action=link-menu]');await menu.click();const start=Date.now();await library.locator(`#action-menu [data-action=${action}]`).click();try{await library.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('Posición guardada.'),{},{timeout:10000});}catch(e){console.log(JSON.stringify({kind,action,errors,toast:await library.locator('#toast').textContent()}));throw e;}await library.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await library.waitForTimeout(100);
   assert.equal(await library.locator('[data-collection-card=c0] [data-link-id]').evaluateAll(nodes=>nodes.findIndex(n=>n.dataset.linkId==='l0-1')),action==='lower-link'?2:1,'Displayed order must match the saved move');
   reorder.push(await library.evaluate(({kind,action,ms})=>{window.auditObs.disconnect();document.removeEventListener('load',window.auditLoad,true);return{kind,action,ms,imagesBefore:window.auditRefs.length,detached:window.auditRefs.filter(n=>!n.isConnected).length,addedImages:window.auditNewImages,loads:window.auditLoads,longTasks:window.auditLong};},{kind,action,ms:Date.now()-start}));
   await library.locator('#toast [data-action=dismiss-toast]').click();
  }
 }
 writeFileSync(resolve(base,label+'-reorder.json'),JSON.stringify({fixture,reorder},null,2));console.log(JSON.stringify({phase:'reorder',fixture,reorder}));await library.close();
 const popup=[];
 for(let i=0;i<3;i++){
  const p=await context.newPage();await p.setViewportSize({width:400,height:700});const start=Date.now();await p.goto(root+'/popup.html');await p.locator('#capture-form').waitFor();
  const initial=await p.evaluate(()=>({nodes:document.querySelectorAll('*').length,buttons:document.querySelectorAll('[data-collection-choice]').length,options:document.querySelector('[name=collection]').options.length,longTasks:window.auditLong,ready:performance.now()}));
  const openMs=Date.now()-start;await p.locator('[name=url]').fill(`https://audit-save.example/${label}/${i}`);await p.locator('[name=title]').fill('Guardado de auditoría');await p.locator('#edit-apply').click();await p.locator('#collection-trigger').click();await p.locator('#capture-search').waitFor({state:'visible'});
  const searches=[];for(const query of ['Colección','4588','']){searches.push(await p.locator('#capture-search').evaluate((el,query)=>{const start=performance.now();el.value=query;el.dispatchEvent(new Event('input',{bubbles:true}));return{query,handlerMs:performance.now()-start,buttons:document.querySelectorAll('[data-collection-choice]').length};},query));}
  await p.keyboard.press('Escape');
  const saving=Date.now();await p.locator('#capture-submit').click();await p.locator('#capture-success').waitFor();
  popup.push({run:i,openMs,initial,searches,saveMs:Date.now()-saving});await p.close();
 }
 const result={label,fixture,reorder,popup,errors};writeFileSync(resolve(base,label+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 if(!label.startsWith('before')){assert(reorder.every(r=>r.detached===0), 'Reordering recreated favicon nodes');assert(popup.every(p=>p.initial.buttons<=60&&p.searches.every(s=>s.buttons<=60)),'Popup results are unbounded');}assert.deepEqual(errors,[]);
 if(process.argv.includes('--verify')){
  const p=await context.newPage();await p.goto(root+'/index.html#org/audit/space/personal');await p.locator('[data-collection-card=c0]').waitFor();
  const region=p.locator('[data-collection-card=c0] .card-links');await region.locator('[data-action=more-card-links]').evaluate(el=>el.click());assert.equal(await region.getAttribute('data-loaded'),'26');
  await p.locator('[data-action=quick-open][data-id=c1]').click();await p.locator('#quick-url').fill('https://draft.example/preserve');
  const refs=await p.locator('.site-favicon').elementHandles();
  await region.evaluate(el=>el.scrollTop=100);const top=await region.evaluate(el=>el.scrollTop);await p.locator('[data-link-id="l0-1"] [data-action=link-menu]').evaluate(el=>el.click());
  await p.locator('#action-menu [data-action=lower-link]').evaluate(el=>el.click());await p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('Posición guardada.'));
  assert.equal(await region.getAttribute('data-loaded'),'26');assert(Math.abs(await region.evaluate(el=>el.scrollTop)-top)<2);assert.equal(await p.locator('#quick-url').inputValue(),'https://draft.example/preserve');for(const ref of refs)assert(await ref.evaluate(el=>el.isConnected));
  await p.locator('#toast [data-action=undo]').click();await p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('Cambio deshecho.'));for(const ref of refs)assert(await ref.evaluate(el=>el.isConnected));
  await p.locator('[data-action=toggle-collection][data-id=c0]').click();await p.locator('[data-action=more-collections]').click();assert.equal(await p.locator('.collection-card').count(),120);await p.locator('[data-action=toggle-collection][data-id=c0]').click();assert.equal(await region.getAttribute('data-loaded'),'26');assert.equal(await p.locator('#quick-url').inputValue(),'https://draft.example/preserve');for(const ref of refs)assert(await ref.evaluate(el=>el.isConnected));
  await p.evaluate(()=>Element.prototype.moveBefore=undefined);await p.locator('[data-link-id="l0-1"] [data-action=link-menu]').evaluate(el=>el.click());await p.locator('#action-menu [data-action=lower-link]').evaluate(el=>el.click());await p.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('Posición guardada.'));for(const ref of refs)assert(await ref.evaluate(el=>el.isConnected));
  const capture=await context.newPage();await capture.setViewportSize({width:400,height:700});await capture.goto(root+'/popup.html');await capture.locator('#capture-form').waitFor();await capture.locator('[name=url]').fill('https://audit-guard.example/capture');await capture.locator('[name=title]').fill('Destino fuera del primer lote');await capture.locator('#edit-apply').click();await capture.locator('#collection-trigger').click();await capture.locator('[data-collection-choice]').first().waitFor();assert.equal(await capture.locator('[data-collection-choice]').count(),60);await capture.locator('[data-collection-more]').click();assert.equal(await capture.locator('[data-collection-choice]').count(),120);await capture.locator('#capture-search').fill('4588');await capture.locator('[data-collection-choice=c4588]').click();assert.equal(await capture.locator('[name=collection]').inputValue(),'c4588');await capture.locator('#capture-submit').click();await capture.locator('#capture-success').waitFor();
  const saved=await capture.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library'),read=t.objectStore('library').get('main');read.onsuccess=()=>res(read.result.organizations[0].spaces[0].collections.find(c=>c.id==='c4588').links.some(l=>l.url==='https://audit-guard.example/capture'));t.oncomplete=()=>db.close()};r.onerror=()=>rej(r.error)}));assert(saved);
  result.regressions={scroll:true,loadedWindow:true,draft:true,undo:true,pagination:true,olderMoveFallback:true,popupPaging:true,popupDistantDestination:true};writeFileSync(resolve(base,label+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result.regressions));await capture.close();await p.close();
 }
}finally{await context.close()}
