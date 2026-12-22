import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const dir=resolve('dist-extension');
const context=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
const out='.tmp/welcome47';
mkdirSync(out,{recursive:true});
try {
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(3500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('index.html',worker.url()).href);
 const guide=page.locator('.welcome[open]');
 await guide.waitFor();
 const loc=s=>page.locator(s).first();
 for(const lang of ['es','en']){
  await page.evaluate(lang=>localStorage.setItem('organum-language',lang),lang);
  await page.reload();
  await guide.waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  for(const width of [1440,375,320,860,1024,1366]){
   await page.setViewportSize({width,height:width===1366?768:920});
   await page.emulateMedia({colorScheme:lang==='es'?'light':'dark',reducedMotion:'reduce'});
   const result=await guide.evaluate(async el=>{
    await Promise.all([...el.querySelectorAll('img')].map(img=>img.decode()));
    return [el.scrollWidth-el.clientWidth,el.scrollHeight,el.clientHeight,el.querySelectorAll('li').length];
   });
   console.log(lang,width,result);
   if(width===1440||width===375)await page.screenshot({path:out+'/'+lang+width+'.png'});
   assert.ok(result[0]<=1);
   assert.equal(result[3],6);
  }
 }
 await page.setViewportSize({width:1440,height:920});
 for (const theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']) {
   await page.evaluate(t=>{document.documentElement.dataset.theme=t;document.documentElement.dataset.appearance=['light','bruma','lino'].includes(t)?'light':'dark'},theme);
   assert.equal(await guide.locator('ol>li').count(),6);
   assert.equal(await guide.evaluate(el=>el.scrollWidth>el.clientWidth),false);
   if(theme==='light'||theme==='slate') await guide.screenshot({path:out+'/english-'+theme+'.png'});
 }
 const tab=await page.evaluate(async()=>await chrome.tabs.getCurrent());
 await worker.evaluate(async id=>chrome.tabs.setZoom(id,2),tab.id);
 assert.equal(await guide.evaluate(el=>el.scrollWidth>el.clientWidth),false);
 await worker.evaluate(async id=>chrome.tabs.setZoom(id,1),tab.id);
 await guide.locator('[value=start]').click();
 await guide.waitFor({state:'detached'});
 assert.equal(await page.locator('#contenido').evaluate(e=>e===document.activeElement),true);
 await page.reload();
 assert.equal(await guide.count(),0);
 async function resetWelcome() {
   await page.evaluate(()=>{localStorage.removeItem('enlaces:profile-intro');location.hash='';});
   await page.reload();await guide.waitFor();
 }
 await resetWelcome();
 await page.keyboard.press('Escape');
 await guide.waitFor({state:'detached'});
 await resetWelcome();
 await guide.locator('[value=skip]').click();
 await guide.waitFor({state:'detached'});
 await resetWelcome();
 await guide.locator('[value=import]').click();
 await guide.waitFor({state:'detached'});
 assert.match(page.url(),/import/);
 await page.goto(new URL('index.html',worker.url()).href);
 const link=loc('.space-entry a');
 await link.click();
 async function open(){
  await loc('.space-entry').hover();
  await loc('.space-entry [data-action=space-menu]').click();
  await loc('[data-action=color-space]').click();
  await loc('.folder-palette').waitFor();
 }
 const initialColor=await link.getAttribute('data-folder-color');
 assert.match(initialColor,/^(purple|blue|orange|green|pink|amber|teal)$/);
 await open();
 await loc('.folder-palette [value=purple]').check();
 await page.keyboard.press('Escape');
 assert.equal(await link.getAttribute('data-folder-color'),initialColor);
 await open();
 await loc('.folder-palette [value=blue]').check();
 await page.screenshot({path:out+'/chooser.png'});
 await loc('#dialog [type=submit]').click();
 await page.locator('.space-entry [data-folder-color=blue]').waitFor();
 await page.reload();
 await page.locator('.space-entry [data-folder-color=blue]').waitFor();
 await page.screenshot({path:out+'/space.png'});
 console.log('color',await link.locator('svg').evaluate(el=>getComputedStyle(el).color));
 for (const theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']) {
   await loc('[data-action=cycle-theme]').click();
   await loc('[data-theme-choice='+theme+']').check();
   await page.keyboard.press('Escape');
   await open();
   const colors=await page.locator('.folder-palette label>svg:first-child').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));
   assert.equal(new Set(colors).size,8);
   await page.keyboard.press('ArrowRight');
   assert.equal(await loc('.folder-palette input:checked').inputValue(),'purple');
   await page.keyboard.press('Escape');
   assert.equal(await link.getAttribute('data-folder-color'),'blue');
 }
 console.log('8 themes, keyboard selection and cancel OK');
 assert.deepEqual(errors,[]);
}finally{await context.close()}
