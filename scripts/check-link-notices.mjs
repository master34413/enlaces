import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const fixture=JSON.parse(readFileSync('.tmp/layout-shift/routes.json','utf8'));
const browser=await chromium.launch({channel:'chrome',headless:true});
const results=[];
mkdirSync('.tmp/link-notices',{recursive:true});
for(const width of [1440,390]) {
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<680,hasTouch:width<680,storageState:'.tmp/layout-shift/storage.json'});
  await context.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4179'?r.continue():r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'}));
  const page=await context.newPage();
  await page.clock.install();
  await page.goto(`http://127.0.0.1:4179/#org/${fixture.org}/collection/${fixture.collection}`);
  await page.locator('[data-link-card]').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('#pwa-status').textContent.includes('Disponible sin conexión'));
  for(const view of ['cards','list']) {
    await page.locator('#collection-view').selectOption(view);
    assert.ok((await page.locator('.link-card-title').first().evaluate(n=>getComputedStyle(n).textDecorationLine)).includes('underline'));
  }
  await page.clock.runFor(5200);
  assert.equal(await page.locator('#pwa-status').isVisible(),false);
  await page.evaluate(()=>{document.querySelector('#pwa-install').hidden=false;document.querySelector('#pwa-update').hidden=false;});
  assert.equal(await page.locator('#pwa-update').isVisible(),true);
  assert.equal(await page.locator('#pwa-install').isVisible(),true);
  const save=async url=>{
    await page.locator('[data-action=quick-open]').first().click();
    await page.locator('#quick-url').fill(url);
    await page.locator('.quick-capture [type=submit]').click();
    await page.locator('#toast [data-action=undo]').waitFor();
    await page.mouse.move(0,0);
  };
  await save('https://example.test/auto-dismiss');
  await page.clock.runFor(8500);
  assert.equal(await page.locator('#toast').evaluate(n=>n.hidden),true);
  await page.locator('#toast').waitFor({state:'hidden'});
  assert.equal(await page.locator('#toast').isVisible(),false);
  await save('https://example.test/pause-dismiss');
  await page.locator('#toast [data-action=undo]').focus();
  await page.clock.runFor(9000);
  assert.equal(await page.locator('#toast').isVisible(),true);
  await page.locator('#toast [data-action=undo]').click();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Cambio deshecho'));
  await page.locator('#toast [data-action=dismiss-toast]').click();
  await page.locator('#toast').waitFor({state:'hidden'});
  assert.equal(await page.locator('#toast').isVisible(),false);
  await save('https://example.test/resume-dismiss');
  await page.locator('#toast [data-action=undo]').focus();
  await page.clock.runFor(9000);
  await page.locator('#collection-view').focus();
  await page.mouse.move(0,0);
  await page.clock.runFor(8500);
  await page.locator('#toast').waitFor({state:'hidden'});
  assert.equal(await page.locator('#toast').isVisible(),false);
  await page.screenshot({path:`.tmp/link-notices/${width}.png`});
  results.push({width,underlinedInBothViews:true,statusAutoHides:true,pwaActionsRemain:true,undoToastAutoHides:true,focusPauses:true,undoWorks:true,manualClose:true,blurResumes:true});
  await context.close();
}
await browser.close();writeFileSync('.tmp/link-notices/report.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
