import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const server=await createServer({cacheDir:'.tmp/vite36real',server:{watch:null,host:'127.0.0.1',port:49337,strictPort:true},optimizeDeps:{entries:['index.html']}})
await server.listen()
const b=await chromium.launch({channel:'chrome'})
const errors=[]
try {
 const page=await b.newPage({viewport:{width:1280,height:800}})
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('http://127.0.0.1:49337/',{waitUntil:'domcontentloaded',timeout:90000})
 await page.locator('#contenido h1').first().waitFor()
 await page.evaluate(async()=>{
 const {writeLibrary}=await import('/src/storage.js'),{makeCollection}=await import('/src/library.js'),{ensureCaptureInbox}=await import('/src/organize-later.js'),{assignTagNames}=await import('/src/tags.js')
 await writeLibrary(ws=>{
 let org=ws.organizations[0],col=makeCollection('Referencias')
 org.spaces[0].collections.push(col)
 for(let i=0;i<3;i++){
 const link={id:crypto.randomUUID(),url:'https://example.org/'+i,title:'Lectura '+i}
 assignTagNames(org,link,['Diseño','Recursos'])
 ;(i===0?col:ensureCaptureInbox(org).collection).links.push(link)
 }
 })
 location.hash='#org/biblioteca-personal/space/personal'
 })
 await page.reload()
 const q=s=>page.locator(s).first(),c=s=>q(s).click()
 for(const key of ['cancel','Escape']){
 await c('[data-action=quick-open]')
 await q('#quick-url').fill('test.org')
 if(key==='cancel')await c('[data-action=quick-cancel]');else await page.keyboard.press(key)
 assert.equal(await page.locator('.quick-capture').count(),0)
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.action),'quick-open')
 }
 await c('[data-action=add-link]');await q('#dialog input[name=url]').fill('example.org/book')
 await q('#dialog [name=collection]').selectOption({label:'Referencias'})
 await c('#tag-editor input');await c('[data-tag-option]')
 await q('#tag-editor input').press('ArrowDown');await page.keyboard.press('Enter')
 await c('#dialog [type=submit]');await q('[href="https://example.org/book"]').waitFor()
 await page.reload()
 await c('.card-link-row:has([href="https://example.org/book"]) [data-action=link-menu]');await c('[data-action=edit-link]')
 assert.equal(await page.locator('[data-tag-remove]').count(),2)
 await c('[data-tag-remove]');await c('#tag-editor input');await c('[data-tag-option]')
 await c('#dialog [type=submit]');await q('#dialog').waitFor({state:'hidden'})
 await c('a[href$="/later"]');await c('[data-org-select]');await c('[data-org-action=move-selected]')
 await page.locator('.organizer-destination').filter({hasText:'Referencias'}).first().click()
 await c('.organizer-dialog [type=submit]')
 await page.locator('.organizer-row').nth(1).waitFor({state:'detached'})
 assert.equal(await page.locator('.organizer-row').count(),1)
 assert.equal(await page.locator('[data-org-select]:visible').count(),0)
 await c('[data-action=undo]')
 await page.locator('.organizer-row').nth(1).waitFor()
 assert.equal(await page.locator('.organizer-row').count(),2)
 assert.equal(new Set(await page.locator('.organizer-link-copy > a').allTextContents()).size,2)
 await page.reload()
 await page.locator('.organizer-row').nth(1).waitFor()
 assert.equal(await page.locator('.organizer-row').count(),2)
 assert.deepEqual(errors,[])
 console.log('OK cancel, focus, add, reload, edit, move, undo, reload')
} finally {await b.close();await server.close()}
