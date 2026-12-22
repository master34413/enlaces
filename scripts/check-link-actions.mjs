import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const server=await createServer({server:{host:'127.0.0.1',port:4183,strictPort:true}});await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedLink=text}}}));
await page.route('https://example.org/**',route=>route.abort());
mkdirSync('.tmp/link-actions',{recursive:true});
try{
 await page.goto('http://127.0.0.1:4183/');await page.locator('h1').waitFor();
 await page.evaluate(async()=>{const {writeLibrary}=await import('/src/storage.js');const {emptyWorkspace}=await import('/src/organizations.js');const w=emptyWorkspace();w.organizations[0].spaces[0].collections[0].links=[{id:'link',title:'Una referencia con un título bastante largo para comprobar que las acciones no se superponen',url:'https://example.org/article?test=copy'}];await writeLibrary(()=>w)});
 await page.reload();await page.locator('.row-actions').waitFor();
 for(const width of [1440,720,375,320]){
  await page.setViewportSize({width,height:800});
  for(const dir of ['ltr','rtl']){
   await page.evaluate(dir=>document.documentElement.dir=dir,dir);
   const actions=page.locator('.row-actions');
   assert.deepEqual(await actions.locator('a,button').evaluateAll(nodes=>nodes.map(el=>el.dataset.action||'open')),['open','copy-link','link-menu']);
   const rects=await actions.locator('a,button').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}}));
   for(let i=1;i<rects.length;i++)assert(dir==='ltr'?rects[i].left>=rects[i-1].right:rects[i].right<=rects[i-1].left,'controls do not overlap');
   assert(await actions.evaluate(el=>el.scrollWidth<=el.clientWidth));
   assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
   await actions.locator('[data-action=copy-link]').click();
   await page.waitForFunction(()=>window.copiedLink==='https://example.org/article?test=copy');
   await actions.locator('[data-action=link-menu]').click();
   assert.equal(await page.locator('#action-menu [data-action=position-link]').count(),0);
   assert.equal(await page.locator('#action-menu [data-action=update-preview]').count(),0);
   assert(await page.locator('#action-menu [data-action=toggle-pin]').isVisible());
   assert(await page.locator('#action-menu').evaluate(el=>el.scrollWidth<=el.clientWidth));
   await page.keyboard.press('Escape');
  }
  await page.screenshot({path:`.tmp/link-actions/${width}.png`});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({copyDirect:true,menuSimplified:true,widths:[1440,720,375,320],rtl:true,overlap:false,errors}));
}finally{await browser.close();await server.close()}
