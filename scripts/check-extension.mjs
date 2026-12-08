import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const extension = resolve('dist-extension');
mkdirSync('.tmp/extension',{recursive:true});
const profile = mkdtempSync(resolve('.tmp/extension/profile-'));
const executablePath = process.env.EXTENSION_CHROMIUM;
const context = await chromium.launchPersistentContext(profile, {
  ...(executablePath ? {executablePath} : {channel:'chromium'}),
  headless: true,
  args: [`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
try {
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent('serviceworker');
  const id = new URL(worker.url()).host;
  const root = `chrome-extension://${id}`;
  const errors=[];
  context.on('page', page=>page.on('pageerror',error=>errors.push(error.message)));
  const library = await context.newPage();
  await library.goto('chrome://newtab/');
  await library.locator('h1').waitFor();
  assert.equal(await library.locator('h1').textContent(),'Todos los enlaces');
  assert.equal(await library.locator('.pwa-panel').isVisible(),false);
  assert.equal(await library.evaluate(()=>document.querySelector('script:not([src])')!==null),false);
  const capture = await context.newPage();
  await capture.setViewportSize({width:400,height:600});
  await capture.goto(`${root}/popup.html`);
  await capture.locator('#capture-form').waitFor();
  await capture.locator('[name=url]').fill('https://example.org/extension-test');
  await capture.locator('[name=title]').fill('Página guardada desde la extensión');
  await capture.locator('#edit-apply').click();
  await capture.locator('[name=organization]').selectOption('__new__');
  await capture.locator('#create-name').fill('Trabajo');
  await capture.locator('#create-confirm').click();
  await capture.waitForFunction(()=>document.querySelector('[name=organization]').selectedOptions[0].textContent==='Trabajo');
  await capture.locator('[name=space]').selectOption('__new__');
  await capture.locator('#create-name').fill('Investigación');
  await capture.locator('#create-confirm').click();
  await capture.waitForFunction(()=>document.querySelector('[name=space]').selectedOptions[0].textContent==='Investigación');
  await capture.locator('#collection-trigger').click();
  await capture.locator('[data-create=collection]').click();
  await capture.locator('#create-name').fill('Lecturas');
  await capture.locator('#create-confirm').click();
  await capture.waitForFunction(()=>document.querySelector('[name=collection]').selectedOptions[0].textContent==='Lecturas');
  await capture.locator('#tag-add').click();
  await capture.locator('#capture-tags input').fill('Desarrollo');
  await capture.locator('#tag-popover [popovertargetaction=hide]').click();
  await capture.locator('#capture-submit').click();
  await capture.waitForFunction(()=>document.querySelector('#capture-form').hidden);
  const dest = await capture.evaluate(async()=> (await chrome.storage.local.get('lastDestination')).lastDestination);
  await library.goto(`${root}/index.html#org/${dest.organizationId}/collection/${dest.collectionId}`);
  await library.locator('.link-card-title').waitFor();
  assert.equal(await library.locator('.link-card-title').textContent(),'Página guardada desde la extensión');
  assert.equal(await library.locator('.tag-chip.first-tag').textContent(),'Desarrollo');
  // A second popup keeps its destination and duplicate rejection stays in the form.
  await capture.reload();
  await capture.locator('#capture-form').waitFor();
  assert.equal(await capture.locator('[name=collection]').inputValue(),dest.collectionId);
  await capture.locator('[name=url]').fill('https://example.org/extension-test');
  await capture.locator('#edit-apply').click();
  await capture.locator('#capture-submit').click();
  await capture.locator('#capture-error:not([hidden])').waitFor();
  assert.ok((await capture.locator('#capture-error').textContent()).includes('ya está'));
  // Background context-menu payload and popup share the extension origin.
  const key = await worker.evaluate(async()=>{
    const key='capture:test';
    await chrome.storage.session.set({[key]:{url:'https://example.org/context',title:'Captura contextual',createdAt:Date.now()}});
    return key;
  });
  await capture.goto(`${root}/popup.html?capture=${encodeURIComponent(key)}`);
  await capture.locator('#capture-form').waitFor();
  assert.equal(await capture.locator('[name=url]').inputValue(),'https://example.org/context');
  assert.equal(await capture.locator('[name=title]').inputValue(),'Captura contextual');
  await capture.locator('#capture-submit').click();
  await capture.waitForFunction(()=>document.querySelector('#capture-form').hidden);
  await library.waitForFunction(()=>document.querySelectorAll('[data-link-card]').length===2);
  assert.equal(await worker.evaluate(async key=>Boolean((await chrome.storage.session.get(key))[key]),key),false);
  await library.screenshot({path:'.tmp/extension/newtab.png'});
  await capture.locator('#capture-another').click();
  await capture.locator('[name=url]').fill('https://example.org/another');
  await capture.locator('[name=title]').fill('Otra página que merece la pena guardar');
  await capture.locator('#edit-apply').click();
  await capture.screenshot({path:'.tmp/extension/popup.png'});
  assert.ok(await capture.evaluate(()=>document.documentElement.scrollHeight<=620),'Capture panel should fit without a long form');
  await capture.locator('[data-theme-choice=dark]').click();
  assert.equal(await capture.evaluate(()=>document.documentElement.dataset.theme),'dark');
  assert.equal(await library.evaluate(()=>document.documentElement.dataset.theme),'dark');
  await capture.screenshot({path:'.tmp/extension/popup-dark.png'});
  await capture.locator('[data-theme-choice=light]').click();
  assert.deepEqual(errors,[]);
  const report={extensionId:id,newTabOverride:true,csp:true,sharedIndexedDB:true,organizationsSpacesCollections:true,taggedCapture:true,rememberedDestination:true,duplicateRejected:true,contextPayload:true,liveRefresh:true};
  writeFileSync('.tmp/extension/report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
} finally {await context.close();}
