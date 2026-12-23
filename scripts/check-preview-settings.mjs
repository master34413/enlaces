import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const dir=resolve('dist-extension');
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,locale:'es-ES',args:['--disable-extensions-except='+dir,'--load-extension='+dir]});
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000});
 const page=await ctx.newPage();
 page.setDefaultTimeout(4500);
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('chrome-extension://'+new URL(worker.url()).host+'/index.html');
 const open=async()=>{
   await page.locator('[data-action=sidebar-tools]').first().click();
   await page.locator('[data-preview-settings]').click();
   await page.waitForSelector('[data-cover-setting]:enabled');
 };
 await page.locator('.welcome [value=skip]').click();
 await open();
 const modal=page.locator('.preview-settings').first();
 const switches=modal.getByRole('switch');
 assert.equal(await switches.count(),2);
 if(process.env.SETTINGS_SCREENSHOT) await modal.screenshot({path:process.env.SETTINGS_SCREENSHOT});
 await page.evaluate(()=>{chrome.permissions.request=async()=>false});
 await page.keyboard.press('Tab');
 assert.ok(await switches.first().evaluate(el=>el===document.activeElement));
 await page.keyboard.press('Space');
 await page.waitForFunction(()=>document.querySelector('[data-cover-status]').textContent.includes('HTTPS'));
 assert.equal(await switches.first().isChecked(),false);
 await page.evaluate(()=>{chrome.permissions.request=async()=>true});
 for(const control of await switches.all()){
   await control.click();
   await page.waitForSelector('[data-clear-previews]:enabled');
 }
 await page.keyboard.press('Escape');
 await modal.waitFor({state:'detached'});
 assert.ok(await page.locator('[data-preview-settings]').evaluate(el=>el===document.activeElement));
 await page.locator('[data-preview-settings]').click();
 await page.waitForSelector('[data-clear-previews]:enabled');
 assert.equal(await switches.first().isChecked(),true);
 await page.setViewportSize({width:320,height:600});
 assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await page.locator('[data-clear-previews]').click();
 await page.keyboard.press('Escape');
 assert.ok(await switches.first().isChecked());
 await page.locator('[data-clear-previews]').click();
 await page.locator('.preview-actions button').last().click();
 await page.waitForFunction(()=>!document.querySelector('[data-cover-setting]').checked);
 assert.ok(await switches.last().isChecked());
 console.log('Settings OK');
}finally{await ctx.close()}
