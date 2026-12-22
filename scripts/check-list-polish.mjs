import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

// Exercise the compiled extension stylesheet order using isolated synthetic data.
const server = await createServer({ root: 'dist-extension', server: { host: '127.0.0.1', port: 4187, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
await context.route('https://**/*', r => r.abort());
const page = await context.newPage(), errors = [], results = [];
page.on('pageerror', e => errors.push(e.message));
mkdirSync('.tmp/list-polish', { recursive: true });
try {
  await page.goto('http://127.0.0.1:4187/'); await page.locator('h1').waitFor();
  await page.evaluate(async () => {
    const w = { schemaVersion: 4, revision: 1, organizations: [{ id: 'biblioteca-personal', name: 'Biblioteca personal', tags: [{ id: 't1', name: 'Papelería', color: 'ambar' }], spaces: [
      { id: 'personal', name: 'Personal', collections: [{ id: 'inbox:personal', name: 'Sin clasificar', links: [] }, { id: 'c1', name: 'Papelería', color: 'rosa', links: Array.from({ length: 80 }, (_, i) => ({ id: `l${i}`, url: `https://example.org/${i}`, title: i === 1 ? 'Anillos de carpeta para hojas sueltas · Referenzmaterialien und modulare Schreibtischorganisatoren für mein nächstes Projekt' : `Referencia guardada ${i + 1}`, tagIds: i % 2 ? ['t1'] : [] })) }] },
      { id: 'other', name: 'Referencias', collections: [{ id: 'inbox:other', name: 'Sin clasificar', links: [] }] }
    ] }] };
    await new Promise((resolve, reject) => { const r = indexedDB.open('enlaces-local'); r.onsuccess = () => { const db = r.result, tx = db.transaction('library', 'readwrite'); tx.objectStore('library').put(w, 'main'); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error); }; r.onerror = () => reject(r.error); });
    localStorage.setItem('enlaces:collection-view', 'list'); localStorage.setItem('enlaces:theme', 'ciruela'); location.hash = '#org/biblioteca-personal/collection/c1';
  });
  await page.reload(); await page.locator('.link-list-content').first().waitFor();
  assert.equal(await page.locator('.link-card-item').count(), 60); assert.equal(await page.locator('#library-filter').count(),1);
  const first = page.locator('[data-link-id=l0]');
  await first.locator('[data-action=copy-link]').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'https://example.org/0');
  await first.locator('[data-action=link-menu]').click(); assert(await page.locator('#action-menu').evaluate(el => el.matches(':popover-open'))); await page.keyboard.press('Escape');
  await page.locator('[data-action=more-links]').click(); assert.equal(await page.locator('.link-card-item').count(), 80);
  const ref = await first.elementHandle(); await page.locator('#collection-tag-filter').selectOption('t1'); assert.equal(await page.locator('.link-card-item').count(), 40); await page.locator('#collection-tag-filter').selectOption(''); assert(await ref.evaluate(el => el.isConnected), 'Reuses rows when restoring filters');
  for (const theme of ['light', 'dark', 'bruma', 'lino', 'grafito', 'ciruela', 'marino', 'slate']) {
    await page.locator('[data-action=cycle-theme]').click(); await page.locator(`[data-theme-choice=${theme}]`).check(); await page.keyboard.press('Escape');
    await page.mouse.move(315, 60);
    const tag=page.locator('.first-tag').first();
    for(const color of ['neutral','violeta','azul','turquesa','verde','ambar','naranja','rosa']){
      await tag.evaluate((el,color)=>el.dataset.tagColor=color,color);await tag.hover();
      const hoverContrast=await tag.evaluate(el=>{const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});const lum=c=>{ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)};const s=getComputedStyle(el),[a,b]=[lum(s.color),lum(s.backgroundColor)].sort((a,b)=>a-b);return (b+.05)/(a+.05)});assert(hoverContrast>=4.5,`${theme}/${color} hover contrast`);
      await page.mouse.move(315,60);
      const appearance=await tag.evaluate(el=>{const s=getComputedStyle(el),dot=getComputedStyle(el,'::before'),ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});const lum=c=>{ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)};const[a,b]=[lum(s.color),lum(s.backgroundColor)].sort((a,b)=>a-b);return{contrast:(b+.05)/(a+.05),padding:s.paddingInlineStart,border:s.borderTopWidth,shadow:s.boxShadow,dotWidth:dot.width,dotPosition:dot.position}});
      assert(appearance.contrast>=4.5,`${theme}/${color} contrast`);assert.equal(appearance.padding,'17px');assert.equal(appearance.border,'0px');assert.equal(appearance.shadow,'none');assert.equal(appearance.dotWidth,'5px');assert.equal(appearance.dotPosition,'absolute');
    }
    await tag.evaluate(el=>el.dataset.tagColor='ambar');
    const counts = await page.locator('.nav-count').evaluateAll(els => els.map(el => { const s=getComputedStyle(el);return {shadow:s.boxShadow,bg:s.backgroundColor,width:s.width,size:s.fontSize,weight:s.fontWeight,numeric:s.fontVariantNumeric,color:s.color,muted:getComputedStyle(document.documentElement).getPropertyValue('--muted').trim()};}));
    for(const count of counts){assert.equal(count.shadow,'none');assert.equal(count.bg,'rgba(0, 0, 0, 0)');assert.equal(count.width,'46px');assert.equal(count.size,'11px');assert.equal(count.weight,'400');assert(count.numeric.includes('tabular-nums'));}
    const style = await first.locator('.link-card').evaluate(el => ({ border: getComputedStyle(el).borderTopWidth, background: getComputedStyle(el).backgroundColor })); assert.equal(style.border, '0px'); assert.equal(style.background, 'rgba(0, 0, 0, 0)');
    const active = page.locator('.space-links [aria-current=page]'), other = page.locator('.space-links a:not([aria-current])');
    const before = await active.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, h: el.getBoundingClientRect().height, x: el.getBoundingClientRect().x }));
    await other.hover(); const hover = await other.evaluate(el => getComputedStyle(el).backgroundColor); assert.notEqual(hover, before.bg, 'Hover is distinct from active');
    assert.deepEqual(await active.evaluate(el => ({ bg: getComputedStyle(el).backgroundColor, h: el.getBoundingClientRect().height, x: el.getBoundingClientRect().x })), before, 'Active row remains stable');
    assert.equal(await page.locator('.space-links').evaluate(el => getComputedStyle(el).gap), '4px'); assert.equal(await active.evaluate(el=>getComputedStyle(el).boxShadow),'none'); assert.equal(await page.locator('.org-shortcut[aria-current]').evaluate(el=>getComputedStyle(el,'::before').content),'none');
    await page.evaluate(() => scrollTo(0, 0)); await page.mouse.move(315, 60); await page.screenshot({ path: `.tmp/list-polish/${theme}.png` }); results.push({ theme, active: before.bg, hover });
  }
  for (const width of [1440, 1024, 720, 680, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dir of ['ltr', 'rtl']) { await page.evaluate(dir => document.documentElement.dir = dir, dir); assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), `${width} ${dir} overflow`); assert(await first.locator('.link-list-actions').evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.getBoundingClientRect().left >= 0)); }
  }
  await page.evaluate(() => { document.documentElement.dir = 'ltr'; document.documentElement.style.zoom = '2'; }); await page.setViewportSize({ width: 1280, height: 900 }); assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), '200% zoom overflow'); await page.evaluate(() => document.documentElement.style.zoom = '');
  await page.setViewportSize({ width: 1440, height: 900 }); await page.locator('[data-action=set-collection-view][data-id=cards]').click(); assert.equal(await page.locator('.link-list-content').count(), 0);
  assert.equal(await page.locator('.link-card-refined').count(),60); assert(await first.locator('.link-card-footer [data-action=copy-link]').isVisible());
  await first.locator('.link-card-footer [data-action=copy-link]').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()),'https://example.org/0');
  const favicon=await first.locator('.site-favicon').elementHandle(); await page.locator('#collection-tag-filter').selectOption('t1'); await page.locator('#collection-tag-filter').selectOption(''); if(favicon)assert(await favicon.evaluate(el=>el.isConnected),'Preserves V9 favicon nodes across filtering');
  for(const theme of ['light','dark','bruma','lino','grafito','ciruela','marino','slate']){
    await page.locator('[data-action=cycle-theme]').click();await page.locator(`[data-theme-choice=${theme}]`).check();await page.keyboard.press('Escape');await page.mouse.move(315,60);await page.evaluate(()=>scrollTo(0,0));
    assert.equal(await first.locator('.link-card-header > .link-symbol').evaluate(el=>Math.round(el.getBoundingClientRect().width)),40);await page.screenshot({path:`.tmp/list-polish/cards-${theme}.png`});
  }
  for(const width of [1440,1024,720,390,320]){await page.setViewportSize({width,height:900});assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));}
  await page.setViewportSize({width:1440,height:900});await page.locator('[data-action=set-collection-view][data-id=list]').click(); assert.equal(await page.locator('.link-list-content').count(), 60);
  await page.evaluate(() => scrollTo(0, 0));
  const handle = first.locator('.drag-handle'), from = await handle.boundingBox(), to = await page.locator('[data-link-id=l2]').boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down(); await page.mouse.move(from.x + 30, from.y + 10, { steps: 3 }); await page.locator('.drag-ghost').waitFor(); await page.mouse.move(to.x + to.width / 2, to.y + to.height - 5, { steps: 12 }); await page.mouse.up();
  await page.waitForFunction(() => [...document.querySelectorAll('.link-card-item')].slice(0, 3).map(el => el.dataset.linkId).join(',') === 'l1,l2,l0');
  const touchContext = await browser.newContext({ storageState: await context.storageState({ indexedDB: true }), viewport: { width: 320, height: 900 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await touchContext.route('https://**/*', r => r.abort()); const touch = await touchContext.newPage(); await touch.goto('http://127.0.0.1:4187/#org/biblioteca-personal/collection/c1'); await touch.locator('.link-list-content').first().waitFor(); assert(!await touch.evaluate(() => document.documentElement.scrollWidth > innerWidth)); assert(await touch.locator('.link-list-actions .icon-button').evaluateAll(els => els.every(el => el.getBoundingClientRect().height >= 44 && el.getBoundingClientRect().width >= 44))); assert.equal(await touch.locator('.tag-count:visible').count(), 0, 'No duplicate tag count on touch'); await touch.screenshot({ path: '.tmp/list-polish/mobile-320.png' }); await touchContext.close();
  await page.locator('.space-links a').first().click(); await page.locator('.collection-card').first().waitFor(); assert(await page.locator('.collection-card .folder-symbol svg.lucide-folder').count()); assert(await page.locator('[data-action=create-collection] svg.lucide-copy-plus').count());
  await page.evaluate(()=>scrollTo(0,0));const cardRows=page.locator('.collection-card .card-link-row');const drag=cardRows.first().locator('.drag-handle');const start=await drag.boundingBox(),end=await cardRows.nth(2).boundingBox(),height=end.height;
  await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down();await page.mouse.move(start.x+30,start.y+10,{steps:3});await page.locator('.drag-ghost').waitFor();await page.mouse.move(end.x+end.width/2,end.y+end.height-5,{steps:8});
  const marked=page.locator('.card-link-row.drop-after,.card-link-row.drop-before');await marked.waitFor();const insertion=await marked.evaluate(el=>{const s=getComputedStyle(el,'::after');return {height:s.height,radius:s.borderRadius,position:s.position,shadow:getComputedStyle(el).boxShadow,rowHeight:el.getBoundingClientRect().height};});assert.equal(insertion.height,'2px');assert.equal(insertion.radius,'0px');assert.equal(insertion.position,'absolute');assert.equal(insertion.shadow,'none');assert.equal(insertion.rowHeight,height);await page.screenshot({path:'.tmp/list-polish/drag-straight.png'});await page.keyboard.press('Escape');await page.mouse.up();assert.equal(await page.locator('.drop-before,.drop-after,.drop-target').count(),0);
  assert.deepEqual(errors, []); writeFileSync('.tmp/list-polish/results.json', JSON.stringify({ results, widths: [1440, 1024, 720, 680, 390, 320], rtl: true, zoom: '200%', errors }, null, 2)); console.log('List V10: 8 themes, hover/active, copy, menu, filters, pagination, view switching, icons, RTL and 200% zoom passed.');
} finally { await context.close(); await browser.close(); await server.close(); }
