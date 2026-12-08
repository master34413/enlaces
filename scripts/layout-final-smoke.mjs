import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results=[];
for (const [name, width, height] of [['mobile',390,844], ['desktop',1440,900]]) {
  const context = await browser.newContext({ viewport:{width,height}, isMobile:name==='mobile', storageState:'.tmp/layout-shift/storage.json' });
  const page = await context.newPage();
  await context.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4179' ? route.continue() : route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>'}));
  await page.goto('http://127.0.0.1:4179/#org/layout-fixture/space/personal');
  await page.locator('h1').waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => document.querySelector('#pwa-status').textContent.includes('Disponible sin conexión'));
  const statusBefore = await page.locator('#pwa-status').boundingBox();
  // Exercise both conditional buttons together; this is a geometry test,
  // not a fabricated browser installation or a real update activation.
  await page.evaluate(() => { document.querySelector('#pwa-install').hidden=false; document.querySelector('#pwa-update').hidden=false; });
  const statusAfter = await page.locator('#pwa-status').boundingBox();
  assert.deepEqual(statusAfter,statusBefore,'PWA buttons must not move status');
  if (width<680) await page.locator('.topbar [data-action=toggle-nav]').click();
  await page.locator('[data-action=create-space]').click();
  // Compare validation at rest, excluding the intended modal entrance transform.
  await page.locator('#dialog').evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => {}))); });
  const submit = page.locator('#dialog [type=submit]');
  const before = await submit.boundingBox();
  await submit.click(); await page.locator('#form-error').waitFor({state:'visible'});
  assert.deepEqual(await submit.boundingBox(),before,'Validation moved submit');
  await page.locator('#dialog [data-action=close-dialog]').first().click();
  await page.locator('[data-action=quick-open]').first().click();
  await page.locator('#quick-url').fill('https://example.test/layout-smoke');
  await page.locator('.quick-capture [type=submit]').click();
  await page.locator('#toast').waitFor({state:'visible'});
  const toast = await page.locator('#toast').boundingBox(), actions = await page.locator('.pwa-actions').boundingBox();
  assert.ok(toast.y+toast.height <= actions.y,'Toast overlaps installation/update controls');
  mkdirSync('.tmp/layout-shift/smoke',{recursive:true});
  await page.screenshot({path:`.tmp/layout-shift/smoke/${name}.png`});
  await page.locator('#toast [data-action=undo]').click();
  await page.waitForFunction(() => document.querySelector('[data-collection-card] .collection-label span').textContent.includes('0 enlaces'));
  await page.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight));
  // Check actual content, excluding the main pane's reserved PWA clearance.
  const last = await page.locator('#contenido > :last-child').boundingBox(), panel = await page.locator('.pwa-actions').boundingBox();
  assert.ok(last.y+last.height <= panel.y,'The bottom of the content is covered by the PWA controls');
  results.push({width:name,normalPwaReady:true,statusStable:true,validationStable:true,toastClear:true,contentClear:true});
  await context.close();
}
await browser.close();
writeFileSync('.tmp/layout-shift/smoke/report.json',JSON.stringify(results,null,2));
console.log(JSON.stringify(results));
