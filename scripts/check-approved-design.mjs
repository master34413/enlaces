import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,mkdtempSync,cpSync} from 'node:fs';
import {resolve} from 'node:path';
mkdirSync('.tmp/approved-design',{recursive:true});
let server,browser,context,url;
if(process.env.ORGANUM_TEST_EXTENSION==='1'){
 const fixture=mkdtempSync(resolve('.tmp/approved-design/extension-'));
 cpSync(resolve('dist-extension'),fixture,{recursive:true});cpSync(resolve('src'),resolve(fixture,'src'),{recursive:true});
 context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/approved-design/profile-')),{channel:'chromium',headless:true,viewport:{width:1440,height:900},reducedMotion:'reduce',args:[`--disable-extensions-except=${fixture}`,`--load-extension=${fixture}`]});
 browser=context.browser();const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');url=`chrome-extension://${new URL(worker.url()).host}/index.html`;
}else{
 server=await createServer({server:{watch:null,host:'127.0.0.1',port:4185,strictPort:true}});await server.listen();
 browser=await chromium.launch({channel:process.env.ORGANUM_TEST_BROWSER||'chrome',headless:true});
 context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});url='http://127.0.0.1:4185/';
}
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await context.route('https://**/*',r=>r.abort());
try{
 await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('h1').waitFor();
 await page.evaluate(async()=>{
  const {writeLibrary}=await import('/src/storage.js');const {emptyWorkspace,makeOrganization}=await import('/src/organizations.js');
  const w=emptyWorkspace(),org=w.organizations[0];org.name='Compras';org.tags=[{id:'tag',name:'Papelería',color:'ambar'}];org.spaces[0].name='Mercado libre';
  org.spaces[0].collections.push({id:'c1',name:'Papelería',color:'rosa',links:Array.from({length:35},(_,i)=>({id:`link-${i}`,url:`https://example.org/${i}`,title:i===1?'Referenzmaterialien und modulare Schreibtischorganisatoren für mein nächstes Projekt':`Referencia guardada ${i+1}`,tagIds:['tag']}))},{id:'c2',name:'Ideas y referencias',color:'verde',links:[{id:'idea',url:'https://example.net/',title:'Una idea para mi próximo proyecto'}]});
  w.organizations.push(makeOrganization('Trabajo','work'));await writeLibrary(()=>w);location.hash='#org/biblioteca-personal/space/personal';
 });
 await page.reload();await page.locator('.collection-card').first().waitFor();
 const cardTop=await page.locator('.collection-card').first().evaluate(el=>el.getBoundingClientRect().top);assert(cardTop<=273,`V38 desktop grid below the approved 272px position: ${cardTop}`);
 assert.equal(await page.locator('.topbar #search').count(),0);assert.equal(await page.locator('.sidebar-search').count(),1);assert.equal(await page.locator('.pinned-head [data-action=pin-manage]').count(),0);
 const ax=await page.locator('.nav-head [data-action=pin-picker],.nav-head [data-action=create-space]').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return r.x+r.width/2}));assert(Math.abs(ax[0]-ax[1])<1,'Plus controls align');
 const themeIds=['light','dark','bruma','lino','grafito','ciruela','marino','slate'];
 for(const id of themeIds){
  await page.locator('[data-action=cycle-theme]').click();
  await page.locator(`[data-theme-choice=${id}]`).check();
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),id);
  assert.equal(await page.locator('.theme-choice:has(:checked)').count(),1);
  assert(await page.locator('.theme-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.locator('[data-theme-close]').last().click();await page.screenshot({path:`.tmp/approved-design/${id}.png`});
 }
 await page.reload();await page.locator('h1').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'slate');
 const second=await context.newPage();await second.goto(url);await second.locator('h1').waitFor();
 await page.locator('[data-action=cycle-theme]').click();await page.locator('[data-theme-choice=marino]').check();await second.waitForFunction(()=>document.documentElement.dataset.theme==='marino');
 await page.locator('#theme-system').check();await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');assert.equal(await page.locator('.theme-choice:has(:checked)').count(),0);
 await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 await page.locator('[data-theme-choice=marino]').check();await page.emulateMedia({colorScheme:'dark'});assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'marino');await page.keyboard.press('Escape');
 assert(await page.locator('[data-action=cycle-theme]').evaluate(el=>el===document.activeElement));
 await second.close();
 // Capture by URL reuses existing links and never needs a title field.
 await page.locator('[data-action=pin-picker]').first().click();assert.equal(await page.locator('.pin-url-form input').count(),1);
 await page.locator('#pin-url').fill('javascript:alert(1)');await page.locator('.pin-url-form [type=submit]').click();await page.locator('#pin-url-error').waitFor({state:'visible'});
 await page.locator('#pin-url').fill('https://example.org/0');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.pinned-shortcut').length===1);
 let stats=await page.evaluate(async()=>{const w=await (await import('/src/storage.js')).readLibrary();return w.organizations[0].spaces[0].collections.reduce((s,c)=>s+c.links.length,0)});assert.equal(stats,36,'Reuses metadata');
 await page.locator('[data-action=pin-picker]').first().click();await page.locator('#pin-url').fill('https://example.org/new');await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.pinned-shortcut').length===2);
 await page.locator('.pinned-shortcut').first().click({button:'right'});assert(await page.locator('#action-menu [data-action=toggle-pin]').isVisible());await page.keyboard.press('Escape');
 // Collapsing keeps image nodes, scroll position and loaded links.
 const refs=await page.locator('[data-collection-card=c1] .site-favicon').elementHandles();
 const region=page.locator('[data-collection-card=c1] .card-links');await region.evaluate(el=>el.scrollTop=80);
 await page.locator('[data-action=toggle-collection][data-id=c1]').click();await page.locator('[data-action=toggle-collection][data-id=c1]').click();
 assert(await region.evaluate(el=>el.scrollTop>=70));for(const ref of refs)assert(await ref.evaluate(el=>el.isConnected));
 await page.locator('[data-action=quick-open][data-id=c2]').click();await page.locator('#quick-url').fill('https://example.org/inline');await page.locator('.quick-capture [type=submit]').click();await page.waitForFunction(()=>!document.querySelector('.quick-capture'));
 await page.locator('[data-collection-card=c1] .card-links').evaluate(el=>el.scrollTop=0);
 const handle=page.locator('[data-collection-card=c1] [data-link-id=link-0] [data-drag-kind=link]');
 await handle.hover();const sourceBox=await handle.boundingBox(),targetBox=await page.locator('[data-collection-card=c2] .card-links').boundingBox();
 await page.mouse.move(sourceBox.x+sourceBox.width/2,sourceBox.y+sourceBox.height/2);await page.mouse.down();await page.mouse.move(sourceBox.x+30,sourceBox.y+20,{steps:3});await page.locator('.drag-ghost').waitFor();
 await page.mouse.move(targetBox.x+targetBox.width/2,targetBox.y+20,{steps:12});await page.mouse.up();
 await page.locator('[data-collection-card=c2] [data-link-id=link-0]').waitFor();
 const foldAll=page.locator('[data-action=toggle-all]');
 const foldWidth=await foldAll.evaluate(el=>el.offsetWidth);
 assert.equal(await foldAll.locator('svg.lucide-chevron-up').count(),1);
 await foldAll.click();
 assert.equal(await page.locator('.collection-card:not(.collapsed)').count(),0);
 assert.equal(await foldAll.locator('svg.lucide-chevron-down').count(),1);
 assert.equal(await foldAll.evaluate(el=>el.offsetWidth),foldWidth);
 await foldAll.click();
 assert.equal(await foldAll.locator('svg.lucide-chevron-up').count(),1);
 const menuButton=page.locator('[data-action=collection-menu][data-id=c1]');await menuButton.click();assert(await page.locator('#action-menu').evaluate(el=>el.matches(':popover-open')));await menuButton.click();assert(!await page.locator('#action-menu').evaluate(el=>el.matches(':popover-open')));
 await page.keyboard.press('Control+k');await page.locator('#command-query').fill('#papelería');
 const prior=page.url();
 await page.locator('#command-type').selectOption('tag');
 await page.locator('#command-results [role=option] strong').filter({hasText:/^Papelería$/}).first().click({timeout:5000});
 await page.waitForURL(/\/tag\/tag$/,{timeout:5000});
 await page.goto(prior);
 await page.locator('.collection-card').first().waitFor();
 const layout=[];
 for(const width of [1440,1024,720,680,375,320]){
  await page.setViewportSize({width,height:900});
  for(const dir of ['ltr','rtl']){
   await page.evaluate(d=>document.documentElement.dir=d,dir);
   assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),`Overflow ${width} ${dir}`);
   if(width<=680)await page.locator('.topbar [data-action=toggle-nav]').click();
   await page.locator('[data-action=cycle-theme]').click();
   assert(await page.locator('.theme-dialog').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight+1}));
   await page.keyboard.press('Escape');
   await page.locator('[data-action=pin-picker]').first().click();
   assert(await page.locator('#pin-url').isVisible());assert(await page.locator('.pin-url-form').evaluate(el=>el.scrollWidth<=el.clientWidth));await page.keyboard.press('Escape');
   if(width<=680)await page.keyboard.press('Escape');
   layout.push({width,dir});
  }
  await page.screenshot({path:`.tmp/approved-design/width-${width}.png`});
 }
 await page.setViewportSize({width:720,height:450});await page.evaluate(()=>document.documentElement.dir='ltr');await page.locator('[data-action=cycle-theme]').click();assert(await page.locator('[data-theme-close]').last().isVisible());await page.keyboard.press('Escape');
 await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>document.documentElement.style.zoom='2');assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'200% layout overflow');await page.locator('[data-action=cycle-theme]').click();assert(await page.locator('.theme-dialog').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}),'200% selector fits');await page.keyboard.press('Escape');await page.evaluate(()=>document.documentElement.style.zoom='');
 // Concurrent pin transactions cannot exceed capacity or leave orphan links.
 await page.evaluate(async()=>{const {writeLibrary}=await import('/src/storage.js');const {pinUrl}=await import('/src/pinned-links.js');await writeLibrary(w=>{const o=w.organizations[0];o.pinnedLinkIds=[];for(let i=0;i<8;i++)pinUrl(o,`https://example.org/${i}`)});const results=await Promise.allSettled([writeLibrary(w=>pinUrl(w.organizations[0],'https://example.org/concurrent-a')&&undefined),writeLibrary(w=>pinUrl(w.organizations[0],'https://example.org/concurrent-b')&&undefined)]);if(results.filter(r=>r.status==='fulfilled').length!==1)throw Error('capacity race');});
 await page.reload();await page.locator('h1').waitFor();await page.locator('[data-action=pin-picker]').first().click();assert(await page.locator('.pin-url-limit').isVisible());await page.keyboard.press('Escape');
 assert.deepEqual(errors,[]);const result={themes:8,automatic:true,crossTab:true,urlOnly:true,atomicCapacity:true,reusedLinks:true,scrollAndFaviconIdentity:true,inlineCapture:true,layout,errors,cardTop};writeFileSync('.tmp/approved-design/result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();await server?.close();}
