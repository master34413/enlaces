import { chromium } from 'playwright-core';
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { dashboardData,activityBuckets } from '../src/dashboard-data.js';

const out=resolve('.tmp/dashboard');mkdirSync(out,{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve(out,'profile-')),{channel:'chromium',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
const errors=[];
try{
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker'),root=`chrome-extension://${new URL(worker.url()).host}`;
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1440,height:1044});
 await context.route(/^https?:/,route=>route.abort());
 await page.goto(root+'/index.html#org/biblioteca-personal/dashboard');await page.locator('.dashboard h1').waitFor();
 assert.equal(await page.locator('.dash-empty').count(),1);await page.screenshot({path:resolve(out,'empty.png')});assert.equal(await page.locator('.dash-empty-icon svg').evaluate(el=>getComputedStyle(el).transform),'none');
 const now=new Date(),date=now.toISOString(),key=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const org={id:'org',name:'Compras',tags:[],spaces:Array.from({length:6},(_,i)=>({id:i?'space-'+i:'personal',name:i?'Espacio '+i:'Personal',collections:[{id:'collection-'+i,name:'Colección '+i,links:[{id:'link-'+i,title:'Enlace de prueba '+i,url:'https://example.org/'+i,createdAt:date,dateSource:'captured'}]}]}))};
 org.spaces[0].collections.push({id:'later',name:'Organizar después',sourceKey:'organum:organize-later',links:[{id:'pending',title:'Pendiente',url:'https://example.org/pending',dateSource:'unknown',createdAt:''}]});
 const seed=async value=>{await page.evaluate(value=>new Promise((res,rej)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,tx=db.transaction('library','readwrite');tx.objectStore('library').put(value,'main');tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>rej(tx.error)};r.onerror=()=>rej(r.error)}),value);};
 await seed({schemaVersion:4,revision:1,organizations:[org]});await page.goto(root+'/index.html#org/org/dashboard');await page.reload();await page.locator('.dash-metric strong').first().waitFor();
 assert.deepEqual(await page.locator('.dash-metric strong').allTextContents(),['7','6','6','1']);
 await page.evaluate(()=>{window.__recentNode=document.querySelector('.dash-recent');});await page.locator('[data-dashboard-range]').selectOption('7');assert(await page.evaluate(()=>window.__recentNode===document.querySelector('.dash-recent')));await page.locator('[data-dashboard-group][value=week]').check();assert.equal(await page.locator('[data-dashboard-range]').inputValue(),'7');
 await page.locator('.dash-bar').first().focus();await page.keyboard.press('End');assert(await page.locator('.dash-bar').last().evaluate(el=>el===document.activeElement));await page.locator('.dash-bar').last().click();await page.locator('h1').filter({hasText:'Enlaces por fecha de guardado'}).waitFor();assert.equal(await page.locator('tbody tr').count(),6);
 await page.getByRole('link',{name:'← Volver al resumen'}).click();assert.equal(await page.locator('[data-dashboard-range]').inputValue(),'7');
 await page.locator('.dash-date-notice a').click();await page.getByRole('heading',{name:'Enlaces sin fecha original',exact:true}).waitFor();assert.equal(await page.locator('tbody tr').count(),1);
 await page.goto(root+'/index.html#org/org/dashboard');await page.locator('.dash-metric').nth(1).click();await page.getByRole('heading',{name:'Colecciones',exact:true}).waitFor();assert.equal(await page.locator('.dash-directory li').count(),6);
 await page.goto(root+'/index.html#org/org/dashboard');await page.locator('.dash-metric').nth(2).click();await page.getByRole('heading',{name:'Espacios',exact:true}).waitFor();assert.equal(await page.locator('.dash-directory li').count(),6);
 await page.goto(root+'/index.html#org/org/dashboard');await page.locator('.dashboard').waitFor();
 const themes=['light','dark','bruma','lino','grafito','ciruela','marino','slate'];
 for(const theme of themes){await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.dataset.appearance=['dark','grafito','ciruela','marino'].includes(t)?'dark':'light';},theme);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:resolve(out,theme+'.png'),fullPage:true});}
 assert.equal(await page.locator('[data-action=toggle-sidebar]').count(),0);await page.setViewportSize({width:768,height:1000});await page.screenshot({path:resolve(out,'tablet.png'),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await page.screenshot({path:resolve(out,'mobile.png'),fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const large=structuredClone(org);large.spaces[0].collections[0].links=Array.from({length:50000},(_,i)=>({id:'large-'+i,title:'Enlace '+i,url:'https://example.org/large/'+i,createdAt:date,dateSource:'captured'}));
 const start=performance.now(),data=dashboardData(large,{revision:2}),activity=activityBuckets(data,'30','day');const aggregateMs=performance.now()-start;
 assert.equal(data.total,50006);assert.equal(activity.total,50005);
 await page.setViewportSize({width:1440,height:1044});await seed({schemaVersion:4,revision:2,organizations:[large]});const renderStart=Date.now();await page.reload();await page.locator('.dash-metric strong').first().filter({hasText:'50.006'}).waitFor();const renderMs=Date.now()-renderStart;
 assert.equal(await page.locator('.dash-recent-row').count(),5);assert((await page.locator('.dashboard *').count())<1000);
 const report={metrics:true,drilldown:true,directories:true,retainedFilters:true,stableRecentRows:true,keyboardChart:true,unknownDates:true,themes,responsive:true,large:{records:50006,aggregateMs,renderIncludingReloadMs:renderMs,domNodes:await page.locator('.dashboard *').count()},errors};
 assert.deepEqual(errors,[]);writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context.close();}
