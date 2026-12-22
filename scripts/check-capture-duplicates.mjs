import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { emptyWorkspace } from '../src/organizations.js';
import { capturePage } from '../src/extension/capture.js';

const out=resolve('.tmp/capture-v35');mkdirSync(out,{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve(out,'profile-')),{
  channel:'chromium',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
const report={layouts:[],errors:[]};
context.on('page',page=>page.on('pageerror',error=>report.errors.push(error.message)));
try {
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const root=`chrome-extension://${new URL(worker.url()).host}`;
  const page=await context.newPage();page.setDefaultTimeout(6000);
  await page.setViewportSize({width:400,height:510});
  await page.goto(root+'/index.html');await page.locator('h1').waitFor();
  const workspace=emptyWorkspace(),org=workspace.organizations[0],space=org.spaces[0];
  space.collections.push({id:'refs',name:'Referencias',links:[]},{id:'project',name:'Proyecto web',links:[]},{id:'reading',name:'Lecturas',links:[]});
  capturePage(workspace,{organizationId:org.id,collectionId:'refs',url:'https://example.org/article',title:'Guía de tipografía para interfaces',tagNames:['Diseño']});
  const seed=()=>page.evaluate(workspace=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();res()};t.onabort=()=>rej(t.error)};r.onerror=()=>rej(r.error)}),workspace);
  const read=()=>page.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>res(q.result);t.oncomplete=()=>db.close()};r.onerror=()=>rej(r.error)}));
  async function open() {
    const key='capture:'+crypto.randomUUID();
    await worker.evaluate(async key=>chrome.storage.session.set({[key]:{url:'https://example.org/article',title:'Guía de tipografía para interfaces',createdAt:Date.now()}}),key);
    await page.goto(root+'/popup.html?capture='+encodeURIComponent(key));
    await page.locator('#capture-form:not([hidden])').waitFor();
    await page.locator('#capture-duplicate:not([hidden])').waitFor();
  }
  async function choose(id) {
    await page.locator('#collection-trigger').click();
    await page.locator(`[data-collection-choice="${id}"]`).click();
  }
  await seed();await open();
  assert.match(await page.locator('#capture-duplicate').textContent(),/Ya guardado en Referencias/);
  assert.equal(await page.locator('#capture-submit').textContent(),'Guardar también aquí');
  await choose('project');
  for(const theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){
    for(const width of [400,320]){
      await page.setViewportSize({width,height:510});
      await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      const layout=await page.evaluate(()=>{const m=document.querySelector('#capture-main'),s=document.querySelector('#capture-submit'),r=s.getBoundingClientRect();return{scroll:m.scrollHeight,client:m.clientHeight,bottom:r.bottom,horizontal:document.documentElement.scrollWidth>innerWidth+1,reachable:s.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
      assert.equal(layout.horizontal,false);assert(layout.bottom<=510&&layout.reachable,JSON.stringify({theme,width,...layout}));
      assert(layout.scroll<=layout.client+1,JSON.stringify({theme,width,...layout}));
      report.layouts.push({theme,width,...layout});
    }
  }
  await page.screenshot({path:resolve(out,'notice-320.png')});
  await page.setViewportSize({width:400,height:510});
  await page.locator('#capture-submit').click();await page.locator('#capture-success:not([hidden])').waitFor();
  let state=await read();assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='refs').links.length,1);assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='project').links.length,1);
  assert.match(await page.locator('#saved-destination').textContent(),/sigue en sus otras colecciones/);
  await open();await choose('project');
  assert.match(await page.locator('#capture-duplicate strong').textContent(),/Ya está en esta colección/);
  assert.equal(await page.locator('[data-duplicate-move]').isVisible(),false);
  const [existingPage]=await Promise.all([context.waitForEvent('page'),page.locator('#capture-submit').click()]);
  await existingPage.waitForURL(/collection\/project/);
  await existingPage.close();
  assert.equal((await read()).organizations[0].spaces[0].collections.find(c=>c.id==='project').links.length,1);
  await choose('reading');
  assert.match(await page.locator('#capture-duplicate strong').textContent(),/Guardado en 2 colecciones/);
  await page.locator('[data-duplicate-move]').click();
  await page.locator('#capture-locations[open]').waitFor();
  assert.equal(await page.locator('#duplicate-locations input').count(),2);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-duplicate-move]').evaluate(e=>e===document.activeElement),true);
  await page.locator('[data-duplicate-move]').click();
  await page.locator('#duplicate-locations input').first().check();
  await page.screenshot({path:resolve(out,'move-locations.png')});
  await page.locator('[data-duplicate-confirm]').click();
  await page.getByRole('heading',{name:'Enlace movido',exact:true}).waitFor();
  state=await read();
  assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='refs').links.length,0);
  assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='project').links.length,1);
  assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='reading').links[0].tagIds.length,1);
  await page.locator('#capture-move-undo button').click();
  await page.getByRole('heading',{name:'Movimiento deshecho',exact:true}).waitFor();
  state=await read();assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='refs').links.length,1);assert.equal(state.organizations[0].spaces[0].collections.find(c=>c.id==='reading').links.length,0);
  // A failed write cannot remove an original occurrence.
  await open();await choose('reading');await page.locator('[data-duplicate-move]').click();
  await page.evaluate(()=>{window.oldPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('Quota','QuotaExceededError')};});
  await page.locator('[data-duplicate-confirm]').click();
  await page.locator('#duplicate-dialog-error:not([hidden])').waitFor();
  assert.equal((await read()).organizations[0].spaces[0].collections.find(c=>c.id==='refs').links.length,1);
  await page.evaluate(()=>{IDBObjectStore.prototype.put=window.oldPut;});
  await page.keyboard.press('Escape');
  // Real browser zoom keeps the notice, dialog and action reachable.
  await page.setViewportSize({width:640,height:1020});
  const tabId=await worker.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,page.url());
  await worker.evaluate(id=>chrome.tabs.setZoom(id,2),tabId);
  await page.locator('[data-duplicate-move]').click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.locator('[data-duplicate-confirm]').scrollIntoViewIfNeeded();
  assert(await page.locator('[data-duplicate-confirm]').isVisible());
  report.zoom200=true;
  await page.keyboard.press('Escape');
  assert.deepEqual(report.errors,[]);
  writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({passed:true,layouts:report.layouts.length,saveAlso:true,sameDestination:true,moveOneOccurrence:true,undo:true,storageFailure:true,zoom200:true}));
} finally { await context.close(); }
