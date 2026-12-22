import {chromium} from 'playwright-core';
import {mkdtempSync,readFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {emptyWorkspace,makeOrganization,exportWorkspace} from '../src/organizations.js';
import assert from 'node:assert/strict';

const extension=resolve('dist-extension');
mkdirSync('.tmp/v32',{recursive:true});
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/v32/profile-')),{
  channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension]
});
const errors=[];
let page;
try{
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const root='chrome-extension://'+new URL(worker.url()).host+'/index.html#org/biblioteca-personal/';
  await context.route('https://**/*',r=>r.fulfill({body:'example'}));
  page=await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,150))});
  const el=s=>page.locator(s).first(),click=s=>el(s).click(),act=k=>click('[data-action="'+k+'"]'),step=k=>click('[data-step="'+k+'"]');
  await page.goto(root+'space/personal');await el('h1').waitFor();
  const w=emptyWorkspace(),org=w.organizations[0];
  w.organizations.push(makeOrganization('Privada','privada'));
  org.spaces[0].collections.push(...Array.from({length:14},(_,i)=>({name:i?'Trabajo '+i:'Referencias',id:'c'+i,color:i?'verde':'violeta',links:Array.from({length:i?1:13},(_,j)=>({id:'l'+i+'-'+j,title:'Guía '+j,url:'https://example.org/'+i+'/'+j}))})));
  org.tags=[{id:'papel',name:'Papelería',color:'verde'}];
  const sample=org.spaces[0].collections.find(c=>c.id==='c0').links;
  ['Kit de alicates para ojales con 600 piezas de acero y estuche de transporte',
   'Anillos de carpeta de hojas sueltas de 1,38 pulgadas para tarjetas, papel y llaveros',
   'Argolla abatible de 25 mm','Hojas magnéticas flexibles'].forEach((title,i)=>{
    Object.assign(sample[i],{title,url:'https://'+['tienda','oficina','papel','taller'][i]+'.example.org/producto',tagIds:i===1?['papel']:[]});
  });
  Object.assign(org.spaces[0].collections.find(c=>c.id==='c2'),{name:'Iconos',color:'ambar',links:[]});
  org.pinnedLinkIds=['l0-0'];
  await page.evaluate(w=>new Promise((done,fail)=>{
    const req=indexedDB.open('enlaces-local');req.onsuccess=()=>{
      const tx=req.result.transaction('library','readwrite');tx.objectStore('library').put(w,'main');tx.oncomplete=()=>done();tx.onabort=()=>fail(tx.error);
    };
  }),w);
  await page.reload();
  await el('[data-collection-card]').waitFor();
  await click('[data-action=space-view][data-id="1"]');
  await el('.space-rows').waitFor();
  assert.equal(await page.locator('[data-collection-card=c0] .row-preview').count(),12);
  await page.setViewportSize({width:1600,height:900});
  const first=el('.row-preview');
  await first.focus();
  assert.equal(await el('.row-entry [data-action=copy-link]').evaluate(b=>getComputedStyle(b).opacity),'1');
  assert.equal(await first.getAttribute('title'),sample[0].title);
  await el('.row-entry [data-action=link-menu]').press('Enter');
  await el('[data-action=edit-link]').waitFor();
  await page.keyboard.press('Escape');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForTimeout(400);
  // Keep the test offline. Exercise both the missing icon and a successful local image.
  assert.equal(await first.locator('.favicon-fallback').innerText(),'T');
  await first.locator('img').evaluate(img=>{
    img.hidden=false;
    img.src=chrome.runtime.getURL('icons/icon-16.png');
  });
  await first.locator('.site-favicon.loaded').waitFor();
  await el('[data-collection-card=c0]').screenshot({path:'.tmp/v32/compact.png'});
  const trigger=el('[data-action=quick-open][data-id=c0]');
  const url=el('#quick-url');
  await trigger.click();
  assert.equal(await page.locator('.quick-capture input').count(),1);
  assert.equal(await page.locator('.quick-capture .tag-editor').count(),0);
  await url.fill('mal escrito');
  await url.press('Enter');
  await el('.quick-message').waitFor();
  await url.fill(sample[0].url);
  await url.press('Enter');
  await el('.quick-message a').waitFor();
  await url.fill('ejemplo.com/manual');
  await el('.quick-capture').screenshot({path:'.tmp/v32/add.png'});
  await page.keyboard.press('Escape');
  assert(await trigger.evaluate(b=>b===document.activeElement));
  const chooseView = name => page.getByRole('button',{name,exact:true}).first().click();
  await chooseView('Cabecera');
  await page.reload();
  await el('.space-header').waitFor();
  assert.equal(await el('.view-choice [aria-pressed=true]').innerText(),'Cabecera');
  assert.equal(await page.locator('[data-collection-card=c0] .row-preview').count(),12);
  assert.equal(await page.locator('.space-header .collection-foot').count(),0);
  await page.screenshot({path:'.tmp/v32/header.png'});
  await act('toggle-collection');
  await chooseView('Filas');await chooseView('Cabecera');
  await el('.space-header .collapsed').waitFor();
  await act('toggle-collection');
  assert.equal(await page.locator('[data-collection-card=c0] .row-preview').count(),12);
  assert.equal(await page.locator('.space-header .collection-foot').count(),0);
  await act('row-page');assert.equal(await page.locator('.space-header .collection-card').count(),2);
  await act('row-page');
  await trigger.click();await url.fill('ejemplo.com/borrador');
  await chooseView('Filas');assert.equal(await url.inputValue(),'ejemplo.com/borrador');
  await chooseView('Cabecera');assert.equal(await url.inputValue(),'ejemplo.com/borrador');
  await act('quick-cancel');
  await click('[data-collection-card=c2] [data-action=quick-open]');
  await url.waitFor();await act('quick-cancel');
  for(const width of [320,390,768,1051,1440]){
    await page.setViewportSize({width,height:850});
    await page.waitForTimeout(200);
    if(width===320)await page.screenshot({path:'.tmp/v32/header-mobile.png'});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Cabecera '+width);
  }
  await chooseView('Filas');
  await page.setViewportSize({width:1600,height:900});
  await page.emulateMedia({colorScheme:'light'});
  await page.screenshot({path:'.tmp/v32/rows.png'});
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:850});
    await page.waitForTimeout(380);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow '+width);
    assert(await page.locator('.row-entry').evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth && row.querySelector('.row-title').clientWidth>50)),'Ancho de enlace '+width);
    if(width===320){
      await page.screenshot({path:'.tmp/v32/mobile.png'});
      await trigger.click();
      await el('.quick-capture').screenshot({path:'.tmp/v32/add-mobile.png'});
      assert(await el('.quick-capture').evaluate(f=>f.scrollWidth<=f.clientWidth));
      await act('quick-cancel');
      assert(await trigger.evaluate(b=>b===document.activeElement));
    }
  }
  await act('row-page');
  assert.equal(await page.locator('.collection-card').count(),2);
  await act('row-page');
  await act('toggle-collection');
  assert(!await el('[data-action=sort-collection]').isVisible());
  await act('toggle-collection');
  const before=context.pages().length;
  await page.locator('[data-collection-card=c1] [data-action=open-collection-links]').click();
  await page.waitForTimeout(500);
  assert.equal(context.pages().length,before+1);
  assert(await page.evaluate(async()=> (await chrome.tabs.getCurrent()).active));
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.waitForTimeout(350);
  await act('collection-menu');await act('toggle-folder');
  await el('.pinned-shortcut[href*="collection"]').waitFor();
  await page.keyboard.press('Control+k');
  await el('#command-query').fill('referencias');
  await el('[role=option][aria-selected=true]').waitFor();
  assert.match(await el('[role=option][aria-selected=true]').innerText(),/^Referencias/);
  await page.screenshot({path:'.tmp/v32/search.png'});
  await page.keyboard.press('Escape');
  await act('sidebar-tools');await click('[data-sidebar-export]');
  await page.screenshot({path:'.tmp/v32/export.png'});
  const download=page.waitForEvent('download');await step('next');
  const json=JSON.parse(readFileSync(await (await download).path(),'utf8'));
  assert.equal(json.organizations.length,1);assert.equal(json.organizations[0].pinnedItems.length,2);
  console.log('Filas, anclado, Ctrl K y exportación OK');
  await act('sidebar-tools');await click('[data-sidebar-export]');
  await click('[value=custom]');
  await click('[data-fold="0/0"]');
  await click('[data-node="0/0/1"]');
  await page.screenshot({path:'.tmp/v32/selection.png'});
  const one=page.waitForEvent('download');await step('next');
  const part=JSON.parse(readFileSync(await (await one).path(),'utf8'));
  assert.equal(part.organizations[0].spaces[0].collections.length,1);
  assert.equal(part.organizations[0].spaces[0].collections[0].links.length,13);
  await act('pin-picker');await click('[data-choose-kind=collection]');await click('[data-add-folder]');
  await page.locator('.pinned-shortcut').nth(2).waitFor();
  await page.goto(root+'import');
  await el('#import-file').setInputFiles({name:'datos.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exportWorkspace(w)))});
  await step('next');
  await el('#transfer-mode').selectOption('collection');
  await el('[data-level="0"]').selectOption('privada');
  await el('[data-level="2"]').selectOption('+');
  await el('[data-name="2"]').fill('Selección');
  await step('review');
  await el('[data-step=save]').waitFor();
  await page.screenshot({path:'.tmp/v32/review.png'});
  await step('save');await step('visit');
  await page.getByRole('heading',{name:'Selección',exact:true}).first().waitFor();
  await page.goto(root+'space/personal');await page.reload();
  await click('[data-action=space-view][data-id="0"]');
  await page.screenshot({path:'.tmp/v32/cards.png'});
  await trigger.click();await url.fill('ejemplo.com/manual');
  await url.press('Enter');
  await url.waitFor({state:'detached'});
  await el('[data-collection-card=c0] .preview-link[href="https://ejemplo.com/manual"]').waitFor();
  assert(await trigger.evaluate(b=>b===document.activeElement));
  assert.equal(await el('.preview-link[href="https://ejemplo.com/manual"] strong').innerText(),'ejemplo.com');
  await el('[data-collection-card=c2]').screenshot({path:'.tmp/v32/empty-card.png'});
  await click('[data-collection-card=c2] [data-action=quick-open]');
  await url.fill('ejemplo.com/iconos');await url.press('Enter');
  await el('[data-collection-card=c2] .preview-link').waitFor();
  await chooseView('Cabecera');
  await el('[data-collection-card=c2] .row-preview').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Importación dirigida OK');
} catch(e){
  if(page)console.log((await page.locator('body').innerText()).slice(-700));
  throw e;
} finally {await context.close();}
