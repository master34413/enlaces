import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const dir=resolve('dist-extension');
const context=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
try {
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
 const base=new URL(worker.url()).origin==='null'?worker.url().replace(/background.js$/,''):new URL(worker.url()).origin+'/';
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(4500);
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'index.html');
 const choose=async lang=>{
   await Promise.all([page.waitForEvent('load'),page.locator('dialog[open] [data-language]').selectOption(lang)]);
 };
 await page.locator('.welcome[open]').waitFor();
 const auto=await page.evaluate(()=>navigator.language.startsWith('es')?'es':'en');
 assert.equal(await page.locator('html').getAttribute('lang'),auto);
 await choose(auto==='en'?'es':'en');
 await page.locator('.welcome[open]').waitFor();
 if(auto==='en') await choose('en');
 assert.match(await page.locator('#profile-title').textContent(),/^Your library starts here\./);
 assert.equal(await page.locator('.welcome li').count(),6);
 await page.locator('.welcome [value=skip]').click();
 await page.waitForFunction(()=>localStorage.getItem('enlaces:profile-intro')==='1');
 for(const lang of ['en','es','auto']){
   if(lang!=='en'){
    await page.goto(base+'index.html');
    await page.locator('[data-action=cycle-theme]').first().click();
    await choose(lang);
   }
   await page.locator('h1').first().waitFor();
   const expected=lang==='auto'?auto:lang;
   assert.equal(await page.locator('html').getAttribute('lang'),expected);
   console.log(lang,(await page.locator('body').innerText()).slice(0,320));
   await page.goto(base+'popup.html');
   await page.locator('[name=captureMode]').first().waitFor({state:'attached'});
   assert.equal(await page.locator('html').getAttribute('lang'),expected);
   assert.ok((await page.locator('body').innerText()).includes(expected==='es'?'Pestaña actual':'Current tab'));
   await page.waitForTimeout(280);
   console.log((await page.locator('body').innerText()).slice(0,320));
 }
 assert.deepEqual(errors,[]);
}finally{await context.close()}
