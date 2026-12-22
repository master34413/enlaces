import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const server=await createServer({server:{host:'127.0.0.1',port:4184,strictPort:true}});await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900}});
await context.route('https://example.org/**',route=>route.abort());
const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
mkdirSync('.tmp/pin-picker',{recursive:true});
try{
 await page.goto('http://127.0.0.1:4184/');await page.locator('h1').waitFor();
 await page.evaluate(async()=>{const {writeLibrary}=await import('/src/storage.js');const {emptyWorkspace}=await import('/src/organizations.js');const w=emptyWorkspace();w.organizations[0].name='Compras';w.organizations[0].spaces[0].collections[0].links=Array.from({length:65},(_,i)=>({id:`link-${i}`,title:`${i} · Anillos de Carpeta de Hojas Sueltas para organizar artículos y referencias de un proyecto muy largo`,url:`https://example.org/item/${i}`}));await writeLibrary(()=>w)});
 await page.reload();await page.locator('.rail [data-action=pin-picker]').first().click();
 await page.locator('.sidebar-dialog.command-search').waitFor();
 assert.equal(await page.locator('.pin-results [data-pin-add]').count(),50);
 const input=page.locator('.sidebar-dialog input');
 await input.fill('12 ·');await page.waitForFunction(()=>document.querySelectorAll('[data-pin-add]').length===1);
 await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.pinned-shortcut').length===1);
 assert.equal(await input.evaluate(el=>el===document.activeElement),true);
 await input.fill('no-existe');assert.equal(await page.locator('.sidebar-dialog .command-empty').count(),1);
 await input.fill('');await input.press('ArrowDown');
 assert(await input.getAttribute('aria-activedescendant'));
 await input.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.pinned-shortcut').length===2);
 await page.waitForTimeout(350);await page.screenshot({path:'.tmp/pin-picker/desktop.png'});
 const overflow=await page.locator('.sidebar-dialog').evaluate(el=>el.scrollWidth>el.clientWidth);assert(!overflow);
 await page.keyboard.press('Escape');
 // Both table and collection cards share a visible pin/unpin action.
 for(const width of [1440,320]){
  await page.setViewportSize({width,height:700});
  await page.locator('[data-action=link-menu]').first().click();
  const menu=page.locator('#action-menu');await menu.waitFor();
  const operations=await menu.locator('[data-action]').evaluateAll(nodes=>nodes.map(el=>el.dataset.action));
  assert.equal(operations[1],'copy-link');assert.equal(operations[2],'toggle-pin');
  assert(await menu.locator('[data-action=toggle-pin]').isVisible());
  assert(await menu.evaluate(el=>el.scrollWidth<=el.clientWidth));
  assert(await menu.locator('button').evaluateAll(buttons=>buttons.every(el=>el.scrollWidth<=el.clientWidth)));
  await page.waitForTimeout(350);await page.screenshot({path:`.tmp/pin-picker/menu-${width}.png`});
  await page.keyboard.press('Escape');
 }
 await page.setViewportSize({width:375,height:667});await page.locator('.topbar [data-action=toggle-nav]').click();
 await page.locator('.rail [data-action=pin-picker]').first().click();await page.waitForTimeout(350);await page.screenshot({path:'.tmp/pin-picker/mobile.png'});
 assert(await page.locator('.sidebar-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await page.setViewportSize({width:1440,height:900});
 await page.goto('http://127.0.0.1:4184/#org/biblioteca-personal/collection/inbox%3Apersonal');
 await page.locator('[data-action=link-menu]').first().click();assert(await page.locator('#action-menu [data-action=toggle-pin]').isVisible());
 assert.deepEqual(errors,[]);console.log(JSON.stringify({commandStylePicker:true,searchKeyboard:true,pinFromListAndCards:true,horizontalOverflow:false,mobile:true,errors}));
}finally{await context.close();await browser.close();await server.close()}
