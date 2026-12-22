import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const baseline=process.argv.includes('--baseline');
const compiled=process.argv.includes('--compiled');
const label=`${baseline?'before':'after'}${compiled?'-compiled':''}`;
const server=await createServer({...(compiled?{root:'dist-extension'}:{}),server:{watch:null,host:'127.0.0.1',port:4186,strictPort:true}});await server.listen();
const browser=await chromium.launch({...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chrome'}),headless:true});
const context=await browser.newContext({viewport:{width:2560,height:1100},serviceWorkers:'block',reducedMotion:'reduce'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await context.route('https://**/*',r=>r.abort());
await page.addInitScript(()=>localStorage.setItem('enlaces:theme','ciruela'));
mkdirSync('.tmp/collection-boundaries',{recursive:true});
const styles=()=>page.locator('[data-collection-card=c0],[data-collection-card=c4]').evaluateAll(cards=>cards.map(card=>{const s=getComputedStyle(card);return {color:card.dataset.color,borderWidth:s.borderTopWidth,borderStyle:s.borderTopStyle,borderColor:s.borderTopColor,background:s.backgroundColor,shadow:s.boxShadow,head:getComputedStyle(card.querySelector('.collection-head')).backgroundColor,footer:card.querySelector('.collection-foot')?getComputedStyle(card.querySelector('.collection-foot')).backgroundColor:null}}));
async function seed(large){
 await page.evaluate(async large=>{
  const w={schemaVersion:4,revision:1,organizations:[{id:'biblioteca-personal',name:'Biblioteca personal',tags:[],spaces:[{id:'personal',name:'Personal',collections:[{id:'inbox:personal',name:'Sin clasificar',links:[]}]}]}]},space=w.organizations[0].spaces[0];
  for(let i=0;i<(large?4589:5);i++){
   const length=i<5?[0,0,57,1,5][i]:6+(i-5<339?1:0);
   space.collections.push({id:`c${i}`,name:['icons','recomendadores de salud best','para comprar','lora entrenador de imagenes','papelería'][i]||`Colección ${i}`,color:i===4?'rosa':undefined,links:Array.from({length},(_,j)=>({id:`l${i}-${j}`,url:`https://example.org/${i}/${j}`,title:`Referencia ${i} · ${j}`}))});
  }
  await new Promise((resolve,reject)=>{const request=indexedDB.open('enlaces-local');request.onsuccess=()=>{const db=request.result,tx=db.transaction('library','readwrite');tx.objectStore('library').put(w,'main');tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error)};request.onerror=()=>reject(request.error)});location.hash='#org/biblioteca-personal/space/personal';
 },large);
 await page.reload();await page.locator('[data-collection-card=c4]').waitFor();
}
try{
 await page.goto('http://127.0.0.1:4186/');await page.locator('h1').waitFor();
 await seed(false);const small=await styles();
 await seed(true);const large=await styles();assert.deepEqual(large,small,'Card styling must not depend on library size');
 const counts=await page.evaluate(async()=>{const w=await new Promise((resolve,reject)=>{const request=indexedDB.open('enlaces-local');request.onsuccess=()=>{const db=request.result,tx=db.transaction('library','readonly'),read=tx.objectStore('library').get('main');read.onsuccess=()=>resolve(read.result);tx.oncomplete=()=>db.close();tx.onerror=()=>reject(tx.error)};request.onerror=()=>reject(request.error)});return {collections:w.organizations[0].spaces[0].collections.filter(c=>!c.id.startsWith('inbox:')).length,links:w.organizations[0].spaces[0].collections.reduce((n,c)=>n+c.links.length,0)}});
 assert.deepEqual(counts,{collections:4589,links:27906});assert.equal(await page.locator('.collection-card').count(),60,'Retains initial collection pagination');
 await page.screenshot({path:`.tmp/collection-boundaries/${label}-ciruela.png`});
 const results=[];
 if(!baseline){
  for(const id of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){
   await page.locator('[data-action=cycle-theme]').click();await page.locator(`[data-theme-choice=${id}]`).check();await page.keyboard.press('Escape');
   const canvas=await page.locator('#app').evaluate(el=>getComputedStyle(el).backgroundColor);
   const current=await styles();for(const s of current){assert.equal(s.borderWidth,'1px');assert.equal(s.borderStyle,'solid');assert.notEqual(s.borderColor,'rgba(0, 0, 0, 0)');assert.notEqual(s.background,'rgba(0, 0, 0, 0)');assert.notEqual(s.background,canvas,'Outer surface remains distinct from the canvas');if(s.footer!==null)assert.equal(s.footer,s.color==='neutral'?'rgba(0, 0, 0, 0)':s.background,'Footer stays integrated with the card');}
   await page.locator('[data-action=toggle-collection][data-id=c4]').click();assert.equal(await page.locator('[data-collection-card=c4]').evaluate(el=>getComputedStyle(el).borderTopWidth),'1px');await page.locator('[data-action=toggle-collection][data-id=c4]').click();
   results.push({theme:id,styles:current});
  }
  await page.locator('[data-action=more-collections]').click();assert.equal(await page.locator('.collection-card').count(),120);assert(await page.locator('.collection-card').evaluateAll(cards=>cards.every(c=>getComputedStyle(c).borderTopWidth==='1px')));
  for(const width of [1440,375,320]){await page.setViewportSize({width,height:900});assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));}
  await page.setViewportSize({width:1440,height:900});await page.locator('[data-action=cycle-theme]').click();await page.locator('[data-theme-choice=ciruela]').check();await page.keyboard.press('Escape');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'.tmp/collection-boundaries/after-ciruela-1440.png'});
 }
 const result={baseline,counts,small,large,sameStylesAtBothSizes:true,initialRendered:60,results,errors};assert.deepEqual(errors,[]);
 writeFileSync(`.tmp/collection-boundaries/${label}.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({baseline,counts,small,large,themesChecked:results.length,errors}));
}finally{await browser.close();await server.close();}
