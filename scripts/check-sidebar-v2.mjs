import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const server = await createServer({ server: { host: '127.0.0.1', port: 4185, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.route('https://example.org/**', route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="teal"/></svg>' }));
const page = await context.newPage();page.on('pageerror', e => errors.push(e.message));
mkdirSync('.tmp/sidebar-v2', { recursive: true });
const base = 'http://127.0.0.1:4185';
const openSidebarDialog = async action => { await page.locator(`.rail [data-action="${action}"]:visible`).first().click(); await page.locator('.sidebar-dialog').waitFor(); };
const closeSidebarDialog = async () => { await page.locator('[data-sidebar-close]').click(); await page.waitForFunction(() => !document.querySelector('.sidebar-dialog').open); };
try {
 await page.goto(base);await page.locator('h1').waitFor();
 await page.evaluate(async () => {
  const { writeLibrary } = await import('/src/storage.js');const { emptyWorkspace, makeOrganization } = await import('/src/organizations.js');
  const workspace = emptyWorkspace(), org = workspace.organizations[0];org.name = 'Compras';
  org.tags = [{ id: 'tag', name: 'Investigación', color: 'rosa' }];
  org.spaces[0].collections[0].links = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, title: `Página ${i}`, url: `https://example.org/${i}`, tagIds: i === 0 ? ['tag'] : [] }));
  workspace.organizations.push(makeOrganization('Otra', 'other'));
  await writeLibrary(() => workspace);
 });
 await page.reload();await page.locator('h1').waitFor();
 assert.equal(await page.locator('.rail-header').evaluate(el => Math.round(el.getBoundingClientRect().height)), 52);
 assert(await page.locator('.pinned-section').evaluate(el => el.getBoundingClientRect().top < el.parentElement.querySelector('.nav-section-label:not(.pinned-head .nav-section-label)').getBoundingClientRect().top));
 await openSidebarDialog('pin-picker');
 for (let i = 0; i < 9; i++) {
  await page.locator(`[data-pin-add="l${i}"]`).click();
  await page.waitForFunction(n => document.querySelectorAll('.pinned-shortcut').length === n, i + 1);
 }
 assert(await page.locator('[data-pin-add="l9"]').isDisabled());assert.match(await page.locator('.pin-limit').textContent(), /9 anclados/);
 await closeSidebarDialog();
 await openSidebarDialog('pin-manage');
 await page.locator('[data-pin-up="l1"]').click();
 await page.waitForFunction(() => document.querySelector('[data-pin-row]').dataset.pinRow === 'l1');
 // Native drag ordering plus accessible buttons act on the same ordered IDs.
 await page.locator('[data-pin-row="l8"]').dragTo(page.locator('[data-pin-row="l1"]'));
 await page.waitForFunction(() => document.querySelector('[data-pin-row]').dataset.pinRow === 'l8');
 await page.locator('[data-pin-remove="l0"]').click();await page.waitForFunction(() => document.querySelectorAll('.pinned-shortcut').length === 8);
 assert.equal(await page.evaluate(async () => (await (await import('/src/storage.js')).readLibrary()).organizations[0].spaces[0].collections[0].links.length), 12);
 await closeSidebarDialog();
 await page.locator('[data-action=undo]').click();await page.waitForFunction(() => document.querySelectorAll('.pinned-shortcut').length === 9);
 await page.reload();await page.locator('.pinned-shortcut').first().waitFor();assert.equal(await page.locator('.pinned-shortcut').count(), 9);
 // Atomic writes from separate transactions cannot overshoot the maximum.
 const concurrent = await page.evaluate(async () => {
  const { writeLibrary, readLibrary } = await import('/src/storage.js');const { setPinned } = await import('/src/pinned-links.js');
  await writeLibrary(w => { w.organizations[0].pinnedLinkIds = Array.from({length:8},(_,i)=>`l${i}`); });
  const results = await Promise.allSettled([8,9].map(i => writeLibrary(w => setPinned(w.organizations[0],`l${i}`,true))));
  return { success: results.filter(r=>r.status==='fulfilled').length, count:(await readLibrary()).organizations[0].pinnedLinkIds.length };
 });assert.deepEqual(concurrent, { success: 1, count: 9 });
 await page.reload();await page.locator('.pinned-shortcut').first().waitFor();
 await page.keyboard.press('Control+k');await page.locator('#command-query').fill('#investigacion');
 await page.locator('[data-search-type=tag]').waitFor();
 await page.waitForFunction(() => document.querySelectorAll('.command-group [data-search-result]').length === 2);
 await page.locator('[data-search-type=tag]').click();assert.equal(await page.locator('[role=option]').count(), 1);
 await page.locator('#command-query').press('Enter');await page.waitForURL('**/tag/tag');assert.match(await page.locator('h1').textContent(), /Investigación/);
 await page.locator('[data-action=activate-org][data-id=other]').click();assert.equal(await page.locator('.pinned-shortcut').count(), 0);
 await page.locator('[data-action=activate-org][data-id=biblioteca-personal]').click();await page.waitForFunction(()=>document.querySelectorAll('.pinned-shortcut').length===9);
 assert.equal(await page.locator('[data-action=toggle-sidebar]').count(),0);assert.ok(await page.locator('.space-links').isVisible());
 await openSidebarDialog('sidebar-tools');assert.equal(await page.locator('[data-sidebar-export]').count(), 1);await closeSidebarDialog();
 await page.screenshot({path:'.tmp/sidebar-v2/desktop-light.png'});
 await page.locator('[data-action=cycle-theme]').click();await page.locator('[data-action=cycle-theme]').click();await page.screenshot({path:'.tmp/sidebar-v2/desktop-dark.png'});
 // Small windows: footer and a single central scroller stay reachable.
 await page.setViewportSize({width:1024,height:600});
 assert(await page.locator('.rail-footer').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
 await page.setViewportSize({width:375,height:667});await page.locator('.topbar [data-action=toggle-nav]').click();
 await openSidebarDialog('pin-manage');await page.keyboard.press('Escape');
 assert(await page.locator('.rail').isVisible());assert.equal(await page.locator('.sidebar-dialog').evaluate(el=>el.open), false);
 await page.screenshot({path:'.tmp/sidebar-v2/mobile.png'});
 await page.keyboard.press('Escape');assert.equal(await page.locator('.rail').isVisible(), false);
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 // Long catalogs use one central scroll and retain its position after writes.
 await page.setViewportSize({width:1024,height:600});
 await page.evaluate(async()=>{
  const {writeLibrary}=await import('/src/storage.js');const {makeSpace}=await import('/src/library.js');
  await writeLibrary(w=>{for(let i=0;i<45;i++)w.organizations[0].spaces.push(makeSpace(`Espacio de investigación con nombre largo ${i}`,`stress-${i}`));});
 });
 await page.reload();await page.locator('.space-links a').last().waitFor();
 await page.locator('.navigation').evaluate(el=>el.scrollTop=el.scrollHeight);
 const scrollBefore=await page.locator('.navigation').evaluate(el=>el.scrollTop);
 await openSidebarDialog('sidebar-tools');await closeSidebarDialog();
 assert.equal(await page.locator('.navigation').evaluate(el=>el.scrollTop),scrollBefore);
 await page.setViewportSize({width:320,height:568});await page.locator('.topbar [data-action=toggle-nav]').click();
 await page.locator('.navigation').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert(await page.locator('.rail-footer').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 assert.deepEqual(errors, []);console.log(JSON.stringify({sidebar:true,pinsLimit:9,persistence:true,orderDragAndKeyboard:true,undo:true,concurrentWrites:true,tagSearch:true,fixedSidebar:true,mobile:true,errors}));
} finally { await context.close();await browser.close();await server.close(); }
