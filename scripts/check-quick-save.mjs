import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { emptyWorkspace, makeOrganization } from '../src/organizations.js';

mkdirSync('.tmp/quick-save',{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/quick-save/profile-')),{
  ...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),
  locale:'es-ES',
  headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
const report={layout:[]};
try {
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const root=`chrome-extension://${new URL(worker.url()).host}`;
  const page=await context.newPage();
  await page.setViewportSize({width:400,height:600});
  await page.goto(`${root}/index.html`);
  await page.locator('h1').waitFor();
  const workspace=emptyWorkspace();
  workspace.organizations.push(makeOrganization('Trabajo','work'));
  workspace.organizations[1].spaces[0].collections.push({id:'research',name:'Investigación',links:[]});
  await page.evaluate(async workspace=>{
    localStorage.setItem('enlaces:organization','work');localStorage.setItem('enlaces:theme','ciruela');
    await new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};r.onerror=()=>reject(r.error)});
  },workspace);
  const read=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>resolve(q.result);t.oncomplete=()=>db.close();};r.onerror=()=>reject(r.error)}));
  async function open(url,title='Perplexity') {
    const key='capture:'+crypto.randomUUID();
    await worker.evaluate(async({key,url,title})=>chrome.storage.session.set({[key]:{url,title,createdAt:Date.now()}}),{key,url,title});
    await page.goto(`${root}/popup.html?capture=${encodeURIComponent(key)}`);
    await page.locator('#capture-form:not([hidden])').waitFor();
  }
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await open('https://example.org/quick-one');
  assert.equal(await page.locator('#collection-trigger [data-symbol=bookmark]').isVisible(),true);
  assert.equal(await page.locator('[name=organization]').inputValue(),'work');
  assert.equal(await page.locator('#destination-name').textContent(),'Organizar después');
  assert.equal((await read()).organizations[1].spaces[0].collections.length,2,'Opening a popup must not create a collection');

  async function checkLayout(mode,width,dir='ltr') {
    await page.setViewportSize({width,height:600});
    await page.evaluate(({mode,dir})=>{document.documentElement.dataset.theme=mode;document.documentElement.dir=dir;}, {mode,dir});
    const bounds=await page.evaluate(()=>{
      const button=document.querySelector('#capture-submit'),main=document.querySelector('#capture-main'),r=button.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      return {width:innerWidth,horizontal:document.documentElement.scrollWidth>innerWidth+1,button:{top:r.top,bottom:r.bottom,left:r.left,right:r.right},main:main.getBoundingClientRect().toJSON(),reachable:button.contains(document.elementFromPoint(x,y))};
    });
    assert.equal(bounds.horizontal,false,JSON.stringify({mode,width,dir,bounds}));
    assert.ok(bounds.button.bottom<=600&&bounds.button.top>=0&&bounds.reachable,JSON.stringify({mode,width,dir,bounds}));
    report.layout.push({mode,width,dir});
  }
  for(const mode of ['light','dark','bruma','lino','grafito','ciruela','marino','slate'])for(const width of [320,360,400])await checkLayout(mode,width);
  await checkLayout('ciruela',400,'rtl');
  await checkLayout('light',400);
  await page.screenshot({path:'.tmp/quick-save/quick-light.png'});
  await checkLayout('ciruela',400);
  await page.screenshot({path:'.tmp/quick-save/quick-ciruela.png'});
  // A failed IndexedDB write leaves both the draft and the library intact.
  await page.evaluate(()=>{globalThis.restorePut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('Storage unavailable','QuotaExceededError')};});
  await page.locator('#capture-submit').click();
  await page.locator('#capture-error:not([hidden])').waitFor();
  assert.equal((await read()).organizations[1].spaces[0].collections.length,2);
  assert.equal(await page.locator('#page-title').textContent(),'Perplexity');
  assert.equal(await page.locator('#capture-submit').isEnabled(),true);
  await page.evaluate(()=>{IDBObjectStore.prototype.put=globalThis.restorePut;delete globalThis.restorePut;});
  await page.locator('#capture-submit').click();
  await page.locator('#capture-success:not([hidden])').waitFor();
  let state=await read(),work=state.organizations[1];
  const inbox=work.spaces[0].collections.find(c=>c.sourceKey==='organum:organize-later');
  assert.equal(inbox.links.length,1);assert.equal(state.organizations[0].spaces[0].collections.length,1);
  const savedId=inbox.links[0].id;

  await page.locator('#open-saved').isVisible();
  await open('https://example.org/quick-two','Un título largo para comprobar que guardar y cambiar el destino siguen estando disponibles');
  assert.equal(await page.locator('#destination-name').textContent(),'Organizar después');
  for(const width of [320,360,400])for(const dir of ['ltr','rtl'])await checkLayout('light',width,dir);
  await page.evaluate(()=>{
    document.querySelector('#capture-submit').textContent='Guardar este enlace en la colección seleccionada';
    for(const el of document.querySelectorAll('.capture-context .field > span'))el.textContent+=' de la biblioteca seleccionada';
  });
  await checkLayout('light',320);
  await page.screenshot({path:'.tmp/quick-save/expanded-long-labels.png'});
  // Browser zoom, rather than CSS transform or pinch zoom.
  await page.setViewportSize({width:640,height:1000});
  const tabId=await worker.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,page.url());
  await worker.evaluate(async id=>chrome.tabs.setZoom(id,2),tabId);
  const zoom=await worker.evaluate(async id=>chrome.tabs.getZoom(id),tabId);
  assert.equal(zoom,2);
  const zoomBounds=await page.evaluate(()=>({width:innerWidth,horizontal:document.documentElement.scrollWidth>innerWidth+1}));
  assert.equal(zoomBounds.horizontal,false);
  await page.locator('#capture-submit').scrollIntoViewIfNeeded();
  assert.ok(await page.locator('#capture-submit').isVisible());
  await page.screenshot({path:'.tmp/quick-save/zoom-200.png'});
  await worker.evaluate(async id=>chrome.tabs.setZoom(id,1),tabId);
  report.zoom200={zoom,...zoomBounds};

  // Choosing a destination before saving uses that destination immediately.
  await page.setViewportSize({width:400,height:600});
  await page.locator('#collection-trigger').click();
  await page.locator('#capture-search:focus').waitFor();
  await page.locator('#capture-search').fill('Investigación');
  await page.waitForFunction(query => {
    const results = document.querySelectorAll('[data-collection-choice]');
    return results.length === 1 && results[0].textContent.includes(query);
  }, 'Investigación');
  await page.locator('[data-collection-choice]').filter({hasText:'Investigación'}).click();
  await page.locator('#capture-submit').click();
  await page.locator('#capture-success:not([hidden])').waitFor();
  state=await read();
  assert.equal(state.organizations[1].spaces[0].collections.find(c=>c.id==='research').links.length,1);
  await open('https://example.org/quick-two');
  await page.locator('#capture-submit').click();
  await page.locator('#capture-success:not([hidden])').waitFor();
  assert.equal((await read()).organizations[1].spaces[0].collections.reduce((n,c)=>n+c.links.length,0),3);
  await open('https://example.org/quick-two');
  assert.equal(await page.locator('#capture-submit').textContent(),'Ver enlace guardado');
  assert.equal(await page.locator('[data-duplicate-move]').isVisible(),false);
  const large=await read();
  large.organizations[1].spaces[0].collections.push(...Array.from({length:1000},(_,i)=>({id:`catalog-${i}`,name:`Colección ${i}`,links:[]})));
  await page.evaluate(async workspace=>new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};}),large);
  await open('https://example.org/large-library');
  await page.locator('#collection-trigger').click();
  await page.locator('[data-collection-choice]').first().waitFor();
  assert.equal(await page.locator('[data-collection-choice]').count(),60);
  await page.locator('#capture-search').fill('Colección 999');
  await page.waitForFunction(query => {
    const results = document.querySelectorAll('[data-collection-choice]');
    return results.length === 1 && results[0].textContent.includes(query);
  }, 'Colección 999');
  await page.locator('[data-collection-choice]').filter({hasText:'Colección 999'}).click();
  assert.match(await page.locator('#collection-name').textContent(),/999/);
  assert.deepEqual(errors,[]);
  Object.assign(report,{quickSave:true,activeOrganization:true,lazyInbox:true,failedWritePreservesDraft:true,visibleDestination:true,manualDestination:true,resetOnReopen:true,saveAlso:true,sameDestinationOffersExisting:true,searchableCatalog1000:true,errors});
  writeFileSync('.tmp/quick-save/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await context.close();}
