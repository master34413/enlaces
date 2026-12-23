import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {emptyWorkspace,makeOrganization} from '../src/organizations.js';
import {ensureCaptureInbox} from '../src/organize-later.js';

mkdirSync('.tmp/organizer',{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/organizer/profile-')),{...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
const report={layouts:[]};
try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),root=`chrome-extension://${new URL(worker.url()).host}`;
  await context.route('https://**/*',route=>route.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-16.png')}));
  const page=await context.newPage();await page.setViewportSize({width:1440,height:900});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${root}/index.html`);await page.locator('h1').waitFor();
  const make=(count)=>{
    const workspace=emptyWorkspace(),org=workspace.organizations[0],inbox=ensureCaptureInbox(org).collection;
    org.tags=[{id:'reading',name:'Lectura',color:'azul'}];
    inbox.links=Array.from({length:count},(_,i)=>({id:`pending-${i}`,title:i===2?'Una referencia con un título deliberadamente largo para comprobar que todos los controles siguen accesibles':'Referencia '+i,url:`https://example.org/${i}`,createdAt:'2026-12-10T12:00:00Z',tagIds:['reading'],meta:{description:'Conservar'}}));
    org.pinnedLinkIds=count?['pending-0']:[];
    org.spaces[0].collections.push({id:'paper',name:'Papelería',links:[]});
    workspace.organizations.push(makeOrganization('Otra organización','work'));
    return workspace;
  };
  async function store(workspace){await page.evaluate(async workspace=>{
    localStorage.setItem('enlaces:sidebar-collapsed','true');localStorage.setItem('enlaces:organization',workspace.organizations[0].id);
    await new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};r.onerror=()=>reject(r.error)});
  },workspace);}
  const read=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>resolve(q.result);t.oncomplete=()=>db.close()};r.onerror=()=>reject(r.error)}));
  const reload=async count=>{await store(make(count));await page.goto(`${root}/index.html#org/biblioteca-personal/later`);await page.reload();await page.locator('.organizer').waitFor();};
  const openMove=async()=>{await page.locator('[data-org-action=move-selected]').click();await page.locator('.organizer-dialog[open]').waitFor();};
  await reload(50);
  assert.equal(await page.locator('.organizer-row').count(),10);
  const rail=await page.evaluate(()=>{const rail=document.querySelector('.rail'),r=rail.getBoundingClientRect();return {width:r.width,counts:[...rail.querySelectorAll('.nav-count')].map(n=>getComputedStyle(n).display),icons:[...rail.querySelectorAll('.nav-link>svg')].filter(n=>n.getClientRects().length).map(n=>{const b=n.getBoundingClientRect();return b.left>=r.left&&b.right<=r.right})};});
  assert.ok(rail.width>200 && rail.counts.every(v=>v!=='none') && rail.icons.every(Boolean));
  assert.equal(await page.locator('[data-action=toggle-sidebar]').count(),0);
  assert.equal(await page.locator('.pinned-grid a').count(),1);
  for (const width of [320,680,681,768,1024,1199,1200,1440,1920]) {
    await page.setViewportSize({width,height:780});
    await page.waitForFunction(()=>document.querySelector('.rail').inert === (innerWidth<=680));
    for (const dir of ['rtl','ltr']) {
      await page.evaluate(d=>document.documentElement.dir=d,dir);
      const layout=await page.evaluate(()=>{
        const rail=document.querySelector('.rail'),brand=rail.querySelector('.brand'),box=brand.getBoundingClientRect();
        return {visible:box.left>=0 && box.right<=innerWidth && box.width>0 && !rail.inert,
          menu:!!document.querySelector('.topbar [data-action=toggle-nav]').getClientRects().length,
          overflow:document.documentElement.scrollWidth>innerWidth};
      });
      assert.deepEqual(layout,{visible:width>680,menu:width<=680,overflow:false},JSON.stringify({width,dir,layout}));
    }
    if (width===320) {
      await page.locator('.topbar [data-action=toggle-nav]').click();
      await page.locator('.nav-open .rail .brand').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.nav-open').waitFor({state:'detached'});
    }
  }
  await page.setViewportSize({width:1440,height:900});
  await page.locator('.rail').screenshot({path:'.tmp/organizer/sidebar-fixed.png'});
  await page.evaluate(()=>{globalThis.preservedImage=document.querySelector('.organizer-row .site-favicon')});
  await page.locator('[data-org-select="pending-0"]').check();
  await page.locator('[data-org-select="pending-2"]').check();
  await page.locator('[data-org-select="pending-4"]').check();
  assert.equal(await page.evaluate(()=>document.querySelector('.organizer-row .site-favicon')===globalThis.preservedImage),true);
  await page.locator('[data-org-action=next]').click();assert.match(await page.locator('[data-org-selection-label]').textContent(),/otras páginas/);
  await page.locator('[data-org-action=prev]').click();await openMove();
  await page.locator('[name=destination][value=paper]').check();
  await page.locator('.organizer-dialog [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('.organizer-dialog').open);
  let current=await read(),org=current.organizations[0],inbox=org.spaces[0].collections.find(c=>c.sourceKey==='organum:organize-later');
  assert.equal(inbox.links.length,47);assert.equal(org.spaces[0].collections.find(c=>c.id==='paper').links.length,3);
  assert.match(await page.locator('[data-org-count]').textContent(),/47/);
  await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('[data-org-count]').textContent.startsWith('50'));

  // A failing write must not commit an earlier partial stage of the batch.
  await page.locator('[data-org-select="pending-0"]').check();await page.locator('[data-org-select="pending-1"]').check();await openMove();await page.locator('[name=destination][value=paper]').check();
  await page.evaluate(()=>{globalThis.restorePut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('Storage unavailable','QuotaExceededError')};});
  await page.locator('.organizer-dialog [type=submit]').click();await page.locator('[data-move-error]:not([hidden])').waitFor();
  assert.equal((await read()).organizations[0].spaces[0].collections.find(c=>c.sourceKey==='organum:organize-later').links.length,50);
  await page.evaluate(()=>{IDBObjectStore.prototype.put=globalThis.restorePut;delete globalThis.restorePut;});await page.keyboard.press('Escape');
  await page.locator('[data-org-action=clear]').click();

  await page.locator('.organizer-row [data-action=link-menu]').first().click();
  assert.deepEqual((await page.locator('#action-menu button').allTextContents()).map(text=>text.trim()),['Mover a colección…','Copiar enlace','Color de fondo','Actualizar vista previa','Desanclar','Editar etiquetas…','Editar enlace…','Archivar enlace','Eliminar enlace…']);
  await page.locator('#action-menu [data-action=move-pending]').click();await page.locator('.organizer-dialog[open]').waitFor();
  await page.locator('.organizer-dialog [name=organization]').selectOption('work');await page.locator('[name=destination]').first().check();
  assert.match(await page.locator('.organizer-move-note').textContent(),/anclados/);
  await page.locator('.organizer-dialog [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('.organizer-dialog').open);
  current=await read();assert.equal(current.organizations[1].spaces[0].collections[0].links[0].id,'pending-0');assert.equal(current.organizations[1].tags[0].name,'Lectura');assert.deepEqual(current.organizations[0].pinnedLinkIds,[]);
  await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('[data-org-count]').textContent.startsWith('50'));
  // Conflict blocks the complete batch and keeps the dialog for recovery.
  current=await read();current.organizations[0].spaces[0].collections.find(c=>c.id==='paper').links.push({...inbox.links[0],id:'duplicate'});
  await store(current);await page.reload();await page.locator('.organizer').waitFor();
  await page.locator('[data-org-select="pending-0"]').check();await page.locator('[data-org-select="pending-1"]').check();await openMove();await page.locator('[name=destination][value=paper]').check();await page.locator('.organizer-dialog [type=submit]').click();
  await page.locator('[data-move-error]:not([hidden])').waitFor();assert.match(await page.locator('[data-move-error]').textContent(),/ningún enlace/);assert.equal((await read()).organizations[0].spaces[0].collections.find(c=>c.sourceKey==='organum:organize-later').links.length,50);await page.keyboard.press('Escape');

  await reload(50);await page.locator('[data-org-page]').check();await page.locator('[data-org-action=select-all]').click();assert.match(await page.locator('[data-org-selection-label]').textContent(),/50 seleccionados/);
  await page.locator('[data-org-query]').fill('Referencia 49');assert.equal(await page.locator('.organizer-row').count(),1);assert.equal(await page.locator('[data-org-action=move-selected]').count(),0);
  await page.locator('[data-org-query]').fill('');
  for(const mode of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){
    await page.evaluate(mode=>document.documentElement.dataset.theme=mode,mode);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);report.layouts.push({width:1440,mode});
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.screenshot({path:'.tmp/organizer/fifty.png'});
  for(const width of [720,320])for(const dir of ['ltr','rtl']){
    await page.setViewportSize({width,height:900});await page.evaluate(dir=>document.documentElement.dir=dir,dir);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`${width}/${dir}`);
    await page.locator('[data-org-select="pending-0"]').check();await page.locator('[data-org-action=move-selected]').scrollIntoViewIfNeeded();
    assert.ok(await page.locator('[data-org-action=move-selected]').isVisible());
    report.layouts.push({width,dir});
  }
  await page.evaluate(()=>document.documentElement.dir='ltr');await page.screenshot({path:'.tmp/organizer/mobile.png',fullPage:true});
  await page.locator('.organizer-row [data-action=link-menu]').first().click();
  assert.equal(await page.evaluate(()=>{const r=document.querySelector('#action-menu').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}),true);
  await page.keyboard.press('Escape');
  await page.locator('[data-org-action=move-selected]').click();await page.locator('.organizer-dialog[open]').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.screenshot({path:'.tmp/organizer/mobile-move.png'});await page.keyboard.press('Escape');
  const tabId=await worker.evaluate(async url=>(await chrome.tabs.query({})).find(tab=>tab.url===url).id,page.url());
  await page.setViewportSize({width:1440,height:1000});await worker.evaluate(async id=>chrome.tabs.setZoom(id,2),tabId);
  assert.equal(await worker.evaluate(id=>chrome.tabs.getZoom(id),tabId),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  await page.locator('[data-org-action=move-selected]').scrollIntoViewIfNeeded();assert.equal(await page.locator('[data-org-action=move-selected]').isVisible(),true);
  await page.screenshot({path:'.tmp/organizer/zoom-200.png'});await worker.evaluate(async id=>chrome.tabs.setZoom(id,1),tabId);
  report.zoom200=true;
  await page.setViewportSize({width:1440,height:900});
  for(const count of [0,1,5]){await reload(count);assert.equal(await page.locator('.organizer-row').count(),count);if(count===0)assert.equal(await page.locator('.organizer-empty h2').textContent(),'Todo organizado');if(count===1)assert.equal(await page.locator('[data-org-action=move-one]').isVisible(),true);}
  await page.screenshot({path:'.tmp/organizer/five.png'});
  await reload(50);await page.locator('[data-org-page]').check();await page.locator('[data-org-action=select-all]').click();await openMove();await page.locator('[name=destination][value=paper]').check();
  await page.locator('.organizer-dialog [type=submit]').click();await page.waitForFunction(()=>document.querySelector('.organizer-empty h2')?.textContent==='Todo organizado');
  current=await read();assert.equal(current.organizations[0].spaces[0].collections.find(c=>c.id==='paper').links.length,50);
  await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('[data-org-count]').textContent.startsWith('50'));
  // Opening the physical collection cannot expose a second view for the same tray.
  current=await read();const col=current.organizations[0].spaces[0].collections.find(c=>c.sourceKey==='organum:organize-later');
  await page.goto(`${root}/index.html#org/biblioteca-personal/collection/${col.id}`);await page.locator('.organizer').waitFor();
  await page.goto(`${root}/index.html#org/biblioteca-personal/space/personal`);await page.locator('h1').waitFor();assert.equal(await page.locator(`[data-collection-card="${col.id}"]`).count(),0);
  current=await read();current.organizations[0].spaces[0].collections.push(...Array.from({length:1000},(_,i)=>({id:`destination-${i}`,name:`Destino ${i}`,links:[]})));
  await store(current);await page.goto(`${root}/index.html#org/biblioteca-personal/later`);await page.reload();await page.locator('.organizer').waitFor();
  await page.locator('.organizer-row [data-action=link-menu]').first().click();await page.locator('#action-menu [data-action=move-pending]').click();await page.locator('.organizer-dialog[open]').waitFor();
  assert.equal(await page.locator('.organizer-destination').count(),60);
  await page.locator('.organizer-dialog [name=search]').fill('Destino 999');assert.equal(await page.locator('.organizer-destination').count(),1);await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  Object.assign(report,{fixedSidebar:true,legacyCollapseIgnored:true,mobileNavigation:true,stableFavicons:true,selectionAcrossPages:true,atomicBatch:true,failedWriteRollback:true,movedFiftyInBrowser:true,crossOrganizationTagsAndPins:true,undo:true,duplicateRecovery:true,explicitSelectAll:true,pagedDestinationCatalog1000:true,countStates:[0,1,5,50],sameTrayRoute:true,errors});
  writeFileSync('.tmp/organizer/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context.close();}
