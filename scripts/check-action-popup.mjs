import { chromium } from 'playwright-core';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

mkdirSync('.tmp/action-popup',{recursive:true});
const extension=resolve('dist-extension');
const context=await chromium.launchPersistentContext(mkdtempSync(resolve('.tmp/action-popup/profile-')),{
  ...(process.env.EXTENSION_CHROMIUM?{executablePath:process.env.EXTENSION_CHROMIUM}:{channel:'chromium'}),
  locale:'es-ES',
  headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});
try {
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const tab=await context.newPage();
  await tab.route('https://example.org/**',route=>route.fulfill({contentType:'text/html',body:'<title>Página de prueba</title><h1>Prueba de guardado</h1>'}));
  await tab.goto('https://example.org/article');
  const cdp=await context.browser().newBrowserCDPSession();
  await worker.evaluate(async()=>{
    await chrome.storage.session.set({'capture:action-test':{url:'https://example.org/article',title:'Una página con un título largo para comprobar que se limita a dos líneas y deja todos los controles y la acción de guardar a la vista',createdAt:Date.now()}});
    await chrome.action.setPopup({popup:'popup.html?capture=capture%3Aaction-test'});
    await chrome.action.openPopup();
  });
  await new Promise(resolve=>setTimeout(resolve,500));
  const targets=(await cdp.send('Target.getTargets')).targetInfos;
  const target=targets.find(item=>item.url.includes('popup.html'));
  if(!target)throw new Error('Native action popup target not found');
  const {sessionId}=await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:false});
  let sequence=0;const pending=new Map();
  cdp.on('Target.receivedMessageFromTarget',event=>{if(event.sessionId!==sessionId)return;const message=JSON.parse(event.message);if(message.id&&pending.has(message.id)){const {resolve,reject}=pending.get(message.id);pending.delete(message.id);if(message.error)reject(new Error(JSON.stringify(message.error)));else resolve(message.result);}});
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});void cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method,params})}).catch(reject);});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  async function waitFor(expression) {for(let i=0;i<100;i++){if(await evaluate(expression))return;await new Promise(resolve=>setTimeout(resolve,20));}throw new Error(`Timed out: ${expression}`);}
  async function click(selector) {
    const point=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing click target');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,reachable:e.contains(document.elementFromPoint(x,y))};})()`);
    assert.ok(point.reachable,`Unreachable native popup control: ${selector}`);
    await call('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  }
  const screenshot=async name=>writeFileSync(`.tmp/action-popup/${name}.png`,Buffer.from((await call('Page.captureScreenshot')).data,'base64'));
  const inspect=()=>evaluate(`(()=>{const rect=s=>{const e=document.querySelector(s);return e?{...e.getBoundingClientRect().toJSON(),scrollWidth:e.scrollWidth,scrollHeight:e.scrollHeight}:null};return {width:innerWidth,height:innerHeight,body:rect('body'),main:rect('#capture-main'),form:rect('#capture-form'),submit:rect('#capture-submit'),theme:rect('.theme-dialog'),horizontal:document.documentElement.scrollWidth>innerWidth+1};})()`);
  await waitFor(`!document.querySelector('#capture-form').hidden`);
  const initial=await inspect();
  assert.ok(initial.width>=320&&initial.width<=420&&initial.height>=440&&initial.height<=600,JSON.stringify(initial));
  assert.equal(initial.horizontal,false);assert.ok(initial.submit.bottom<=initial.height,JSON.stringify(initial));assert.ok(initial.main.scrollHeight<=initial.main.height+1,JSON.stringify(initial));assert.equal(await evaluate("getComputedStyle(document.body).borderRadius"),"18px");
  await screenshot('fixed-initial');
  await click('[data-action="cycle-theme"]');
  await waitFor(`document.querySelector('.theme-dialog').open`);
  const theme=await inspect();
  assert.ok(theme.theme.top>=0&&theme.theme.bottom<=theme.height&&theme.theme.right<=theme.width,JSON.stringify(theme));
  assert.ok(theme.theme.scrollWidth<=theme.theme.width,JSON.stringify(theme));
  await screenshot('fixed-theme');
  for(const name of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']) {
    await click(`.theme-choice:has([data-theme-choice="${name}"])`);
    await waitFor(`document.documentElement.dataset.theme===${JSON.stringify(name)}`);
    assert.equal((await inspect()).horizontal,false);
  }
  await screenshot('fixed-theme-slate');
  await click('.theme-dialog-footer [data-theme-close]');
  await waitFor(`!document.querySelector('.theme-dialog').open`);
  assert.equal(await evaluate("document.querySelector('#edit-page')!==null||document.querySelector('#capture-preview')!==null"),false);
  assert.equal(await evaluate("document.querySelector('#capture-destination-fields').hidden"),false);
  await click('#collection-trigger');
  await waitFor(`document.querySelector('#collection-popover').matches(':popover-open')`);
  await waitFor(`document.activeElement===document.querySelector('#capture-search')`);
  const collectionSearch=await evaluate(`(()=>{const input=document.querySelector('#capture-search'),style=getComputedStyle(input),container=getComputedStyle(input.closest('.capture-search'));return{focused:document.activeElement===input,appearance:style.appearance,border:style.borderWidth,outline:style.outlineStyle,shadow:style.boxShadow,radius:container.borderRadius};})()`);
  assert.equal(collectionSearch.focused,true);assert.equal(collectionSearch.appearance,'none');assert.equal(collectionSearch.border,'0px');assert.equal(collectionSearch.outline,'none');assert.equal(collectionSearch.shadow,'none');assert.equal(collectionSearch.radius,'10px');
  await screenshot('fixed-collection-picker');
  await click('[data-create="collection"]');
  await waitFor(`document.querySelector('#capture-create').open`);
  await evaluate(`document.querySelector('#create-name').value='Investigación'`);
  await screenshot('fixed-create');
  await click('#create-confirm');
  await waitFor(`!document.querySelector('#capture-create').open&&document.querySelector('#collection-name').textContent==='Investigación'`);
  await click('#collection-trigger');
  await waitFor(`document.querySelector('[data-collection-choice="__quick__"]')!==null`);
  await click('[data-collection-choice="__quick__"]');
  await click('#capture-submit');
  await waitFor(`!document.querySelector('#capture-success').hidden`);
  const final=await evaluate(`new Promise((resolve,reject)=>{const r=indexedDB.open('enlaces-local');r.onsuccess=()=>{const db=r.result,t=db.transaction('library'),q=t.objectStore('library').get('main');q.onsuccess=()=>resolve(q.result);t.oncomplete=()=>db.close()};r.onerror=()=>reject(r.error)})`);
  const quick=final.organizations[0].spaces[0].collections.find(col=>col.sourceKey==='organum:organize-later');
  assert.equal(quick.links.length,1);
  assert.equal(final.organizations[0].spaces[0].collections.find(col=>col.name==='Investigación').links.length,0);
  await screenshot('fixed-saved');
  // Native action targets can keep the browser's OS locale despite the context override.
  await evaluate("localStorage.setItem('organum-language','es')");
  await worker.evaluate(()=>chrome.storage.session.set({'capture:action-test':{url:'https://example.org/article',title:'Página ya guardada',createdAt:Date.now()}}));
  await call('Page.reload');
  await waitFor(`document.querySelector('#capture-duplicate') && !document.querySelector('#capture-duplicate').hidden && document.querySelector('#capture-submit')?.textContent==='Ver enlace guardado'`);
  const duplicateLayout=await inspect();
  assert.equal(duplicateLayout.horizontal,false);
  assert(duplicateLayout.main.scrollHeight<=duplicateLayout.main.height+1,JSON.stringify(duplicateLayout));
  assert(duplicateLayout.submit.bottom<=duplicateLayout.height);
  await screenshot('fixed-duplicate-notice');
  const report={collectionSearch,actualActionPopup:true,compactWithoutFormScroll:true,roundedContent:true,openedWith:'chrome.action.openPopup',viewportNeverOverridden:true,initial,theme,duplicateLayout,duplicateNoticeNative:true,allEightThemes:true,quickSave:true,createDestination:true,visibleDestination:true,removedEditAndImage:true};
  writeFileSync('.tmp/action-popup/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
} finally {await context.close();}
