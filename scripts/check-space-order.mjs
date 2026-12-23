import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { emptyWorkspace } from '../src/organizations.js';
import { makeSpace } from '../src/library.js';
import { orderedCollections } from '../src/space-order.js';

mkdirSync('.tmp/space-order', {recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/space-order/profile-')),{
  ...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),headless:true,
  args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
const report={layouts:[],contrasts:[],errors:[]};
try {
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),root=`chrome-extension://${new URL(worker.url()).host}`;
  await context.route('https://**/*',route=>route.fulfill({contentType:'image/png',body:readFileSync('public/icons/icon-16.png')}));
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));await page.setViewportSize({width:1440,height:960});
  await page.goto(`${root}/index.html`);await page.locator('h1').waitFor();
  const route=`${root}/index.html#org/biblioteca-personal/space/personal`;
  function make(large=false){
    const workspace=emptyWorkspace(),org=workspace.organizations[0],space=org.spaces[0];
    const names=['Para comprar','Ideas y referencias','Papelería','Para después','Álbum','Colección 10','Colección 2','Referencias'];
    const colors=['verde','azul','rosa','ambar','violeta','naranja','turquesa','neutral'];
    const n=large?4588:8;
    for(let i=0;i<n;i++)space.collections.push({id:`c${i}`,name:large?`Colección ${n-i}`:names[i],color:colors[i%8],...(i%3?{}:{createdAt:new Date(Date.UTC(2026,11,10)-i*86400000).toISOString()}),links:Array.from({length:large?6+(i<378?1:0):1+i%3},(_,j)=>({id:`l${i}-${j}`,title:j?'Una referencia guardada con nombre más largo para comprobar las tarjetas':'Referencia '+i,url:`https://example.org/${i}/${j}`,createdAt:'2026-12-10T12:00:00Z'}))});
    org.spaces.push(makeSpace('Referencias','references'));org.spaces[1].collections.push({id:'r1',name:'Referencia 1',links:[]},{id:'r2',name:'Referencia 2',links:[]});
    return workspace;
  }
  async function seed(workspace){await page.evaluate(async workspace=>{
    localStorage.setItem('enlaces:organization','biblioteca-personal');localStorage.setItem('enlaces:theme','dark');
    await new Promise((resolve,reject)=>{const q=indexedDB.open('enlaces-local');q.onsuccess=()=>{const db=q.result,t=db.transaction('library','readwrite');t.objectStore('library').put(workspace,'main');t.oncomplete=()=>{db.close();resolve()};t.onabort=()=>reject(t.error)};q.onerror=()=>reject(q.error)});
  },workspace);await page.goto(route);await page.reload();await page.locator('[data-collection-card=c0]').waitFor();}
  const read=()=>page.evaluate(()=>new Promise((resolve,reject)=>{const q=indexedDB.open('enlaces-local');q.onsuccess=()=>{const db=q.result,t=db.transaction('library'),r=t.objectStore('library').get('main');r.onsuccess=()=>resolve(r.result);t.oncomplete=()=>db.close()};q.onerror=()=>reject(q.error)}));
  const order=()=>page.locator('.collections>.collection-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.collectionCard));
  async function choose(mode){await page.locator('[data-space-order]').click();await page.locator(`.space-order-menu [data-space-mode="${mode}"]`).click();await page.waitForFunction(mode=>document.querySelector('.collections')?.dataset.spaceSort===mode,mode);await page.waitForFunction(()=>!document.querySelector('.space-order-menu').matches(':popover-open'));}
  await seed(make());
  await page.evaluate(()=>{globalThis.images=new Map([...document.querySelectorAll('.site-favicon')].map(n=>[n.closest('[data-link-id]').dataset.linkId,n]));});
  const original=(await read()).organizations[0].spaces[0].collections.map(c=>c.id);
  for(const mode of ['name-asc','name-desc','created-desc','created-asc','count-desc','count-asc','manual']){
    await choose(mode);const workspace=await read(),space=workspace.organizations[0].spaces[0];
    assert.deepEqual(await order(),orderedCollections(space).map(c=>c.id));assert.deepEqual(space.collections.map(c=>c.id),original);
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.site-favicon')].every(n=>{const id=n.closest('[data-link-id]').dataset.linkId;return !images.has(id)||images.get(id)===n;})),true,'retained favicon nodes');
    assert.equal(await page.locator('.collection-head>[data-drag-kind=collection]').count(),mode==='manual'?8:0);
    assert.equal(await page.locator('[data-space-order]').evaluate(n=>n===document.activeElement),true);
  }
  report.sevenModes=true;report.manualPreserved=true;report.faviconsStable=true;
  await page.locator('[data-space-order]').click();await page.keyboard.press('Escape');assert.equal(await page.locator('[data-space-order]').evaluate(n=>n===document.activeElement),true);
  await page.locator('[data-space-order]').click();await page.locator('[data-space-order]').click();assert.equal(await page.locator('.space-order-menu').evaluate(n=>n.matches(':popover-open')),false);
  await page.locator('[data-space-order]').click();await page.keyboard.press('End');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('.collections').dataset.spaceSort==='count-asc');
  report.keyboardAndToggle=true;
  await choose('manual');
  await page.locator('[data-action=quick-open][data-id=c0]').click();await page.locator('#quick-url').fill('https://draft.example/path');await choose('name-asc');await choose('manual');assert.equal(await page.locator('#quick-url').inputValue(),'https://draft.example/path');await page.locator('[data-action=quick-cancel]').click();report.draftPreserved=true;
  await choose('name-asc');await page.reload();await page.locator('[data-space-order]').waitFor();assert.equal(await page.locator('.collections').getAttribute('data-space-sort'),'name-asc');
  await page.goto(`${root}/index.html#org/biblioteca-personal/space/references`);await page.locator('[data-space-order]').waitFor();assert.equal(await page.locator('.collections').getAttribute('data-space-sort'),'manual');await page.goto(route);await page.locator('[data-space-order]').waitFor();report.perSpaceAndReload=true;
  await choose('manual');
  await page.locator('[data-action=collection-menu][data-id=c3]').click();await page.locator('[data-action=position-collection]').click();await page.locator('dialog[open] [name=position]').fill('1');await page.locator('dialog[open] [type=submit]').click();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c3');
  await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c0');report.numericPositionAndUndo=true;
  const handle=page.locator('[data-collection-card=c3] .collection-head>[data-drag-kind=collection]'),from=await handle.boundingBox(),to=await page.locator('[data-collection-card=c0]').boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();await page.mouse.move(to.x+10,to.y+28,{steps:20});await page.screenshot({path:'.tmp/space-order/drag.png'});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c3');await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c0');report.pointerReorder=true;
  await page.evaluate(()=>{globalThis.originalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){throw new DOMException('simulated disk failure','QuotaExceededError');};});
  await page.locator('[data-space-order]').click();await page.locator('[data-space-mode="name-asc"]').click();await page.locator('.space-order-error:not([hidden])').waitFor();assert.match(await page.locator('.space-order-error').innerText(),/No se guardó/);assert.equal((await read()).organizations[0].spaces[0].collectionSort,'manual');
  await page.evaluate(()=>IDBObjectStore.prototype.put=originalPut);await page.locator('[data-space-retry]').click();await page.waitForFunction(()=>document.querySelector('.collections').dataset.spaceSort==='name-asc');report.failedWriteAndRetry=true;
  await page.locator('[data-action=collection-menu][data-id=c2]').click();await page.locator('[data-action=position-collection]').click();assert.equal(await page.locator('dialog[open] [name=position]').count(),0);await page.locator('dialog[open] [type=submit]').click();await page.locator('dialog[open] [name=position]').waitFor();await page.locator('dialog[open] [name=position]').fill('1');await page.locator('dialog[open] [type=submit]').click();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c2');await page.locator('#toast [data-action=undo]').click();await page.waitForFunction(()=>document.querySelector('.collections>.collection-card')?.dataset.collectionCard==='c0');report.explicitManualSwitch=true;
  for(const theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){
    await page.locator('[data-action=cycle-theme]').click();await page.locator(`[data-theme-choice=${theme}]`).check();await page.keyboard.press('Escape');
    const results=await page.locator('.collection-card:not([data-color=neutral])').evaluateAll(cards=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const lum=v=>{ctx.fillStyle=v;ctx.fillRect(0,0,1,1);const a=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return a.reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0)};
      const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
      return cards.map(c=>{const head=c.querySelector('.collection-head'),label=c.querySelector('.collection-label>a'),count=c.querySelector('.collection-label>span'),region=c.querySelector('.card-links'),title=c.querySelector('.preview-link-text strong'),domain=c.querySelector('.domain'),foot=c.querySelector('.collection-foot'),action=foot.querySelector('a');const style=n=>getComputedStyle(n);return {color:c.dataset.color,border:style(c).borderTopWidth,head:style(head).backgroundColor,ratios:[cr(style(label).color,style(head).backgroundColor),cr(style(count).color,style(head).backgroundColor),cr(style(title).color,style(region).backgroundColor),cr(style(domain).color,style(region).backgroundColor),cr(style(action).color,style(foot).backgroundColor)]};});
    });
    for(const c of results){assert.equal(c.border,'1px');if(!c.ratios.every(v=>v>=4.5)){console.log(await page.locator(`[data-collection-card][data-color=${c.color}] .domain`).first().evaluate(n=>({color:getComputedStyle(n).color,opacity:getComputedStyle(n).opacity,muted:getComputedStyle(n).getPropertyValue('--muted'),themeMuted:getComputedStyle(n).getPropertyValue('--theme-muted'),html:n.outerHTML})));}assert(c.ratios.every(v=>v>=4.5),`${theme}/${c.color} ${c.ratios}`);if(c.color==='ambar')assert.equal(c.head,theme==='dark'||theme==='grafito'||theme==='ciruela'||theme==='marino'||theme==='slate'?'rgb(242, 202, 52)':'rgb(244, 205, 50)');}
    report.contrasts.push({theme,results});if(theme==='dark'||theme==='light')await page.screenshot({path:`.tmp/space-order/${theme}.png`,fullPage:true});
  }
  for(const width of [320,720,1440])for(const dir of ['ltr','rtl']){
    await page.setViewportSize({width,height:900});await page.evaluate(dir=>document.documentElement.dir=dir,dir);await page.locator('[data-space-order]').click();
    const bounds=await page.locator('.space-order-menu').boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width&&bounds.y>=0&&bounds.y+bounds.height<=900);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));report.layouts.push({width,dir,menu:bounds});if(width===320&&dir==='ltr')await page.screenshot({path:'.tmp/space-order/mobile.png'});await page.keyboard.press('Escape');
  }
  await page.evaluate(()=>document.documentElement.dir='ltr');await page.setViewportSize({width:1280,height:900});
  await worker.evaluate(()=>chrome.tabs.query({url:chrome.runtime.getURL('index.html*')}).then(tabs=>Promise.all(tabs.map(t=>chrome.tabs.setZoom(t.id,2)))));await page.locator('[data-space-order]').click();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.keyboard.press('Escape');await worker.evaluate(()=>chrome.tabs.query({url:chrome.runtime.getURL('index.html*')}).then(tabs=>Promise.all(tabs.map(t=>chrome.tabs.setZoom(t.id,1)))));report.zoom200=true;
  const undated=make();for(const c of undated.organizations[0].spaces[0].collections)delete c.createdAt;await seed(undated);await page.locator('[data-space-order]').click();assert.equal(await page.locator('[data-space-mode]:disabled').count(),2);await page.keyboard.press('Escape');report.unknownDates=true;
  await page.locator('[data-action=create-collection]').click();await page.locator('dialog[open] [name=itemName]').fill('Nueva con fecha');await page.locator('dialog[open] [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#dialog')?.open);let stored=await read();const dated=stored.organizations[0].spaces[0].collections.find(c=>c.name==='Nueva con fecha');assert.ok(dated?.createdAt);await choose('created-desc');
  await page.locator(`[data-action=collection-menu][data-id="${dated.id}"]`).click();await page.locator('[data-action=delete-collection]').click();await page.locator('dialog[open] [type=submit]').click();await page.waitForFunction(()=>document.querySelector('.collections').dataset.spaceSort==='manual');assert.match(await page.locator('#toast').innerText(),/No quedan colecciones con fecha/);report.createDateAndFallback=true;
  await page.goto(`${root}/index.html#org/biblioteca-personal/import`);await page.locator('#import-file').setInputFiles({name:'v5.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'enlaces',version:5,organizations:[{id:'imported',name:'Restaurada',tags:[],spaces:[{id:'personal',name:'Personal',collectionSort:'name-asc',collections:[{id:'import-z',name:'Zeta',color:'ambar',createdAt:'2020-01-02T12:00:00Z',links:[]},{id:'import-a',name:'Alfa',links:[]}]}]}]}))});for(const step of ['next','review','save'])await page.locator('[data-step='+step+']').first().click();
  await page.getByText('Importación completada').waitFor();
  await page.locator('[data-step=close]').first().click();const imported=(await read()).organizations.find(o=>o.id==='imported');assert.equal(imported.spaces[0].collectionSort,'name-asc');assert.equal(imported.spaces[0].collections.find(c=>c.id==='import-z').createdAt,'2020-01-02T12:00:00.000Z');await page.goto(`${root}/index.html#org/imported/space/personal`);await page.locator('[data-collection-card=import-a]').waitFor();assert.equal((await order())[0],'import-a');report.v5ImportThroughInterface=true;
  await seed(make(true));assert.equal(await page.locator('.collection-card').count(),60);const start=performance.now();await choose('name-asc');report.largeSortAndRenderMs=+(performance.now()-start).toFixed(1);assert.equal((await order())[0],'c4587');assert.equal(await page.locator('.collection-card').count(),60);await page.locator('[data-action=more-collections]').click();assert.equal(await page.locator('.collection-card').count(),120);report.large={collections:4588,links:27906,initialCards:60,loadedCards:120};
  await page.screenshot({path:'.tmp/space-order/large.png'});assert.deepEqual(report.errors,[]);writeFileSync('.tmp/space-order/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,contrasts:report.contrasts.map(x=>({theme:x.theme,min:Math.min(...x.results.flatMap(c=>c.ratios))}))}));
} finally {await context.close();}
