// Anonymous structural copy: counts and title lengths from a local backup only.
// No saved URLs, titles or notes enter the fixture or recordings.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const input = process.argv[2];
if (!input) throw new Error('Pass the absolute path of a local v4 backup');
const backup = JSON.parse(readFileSync(input, 'utf8'));
const org = backup.organizations.reduce((a, b) => a.spaces.flatMap(s => s.collections).reduce((n,c)=>n+c.links.length,0) > b.spaces.flatMap(s => s.collections).reduce((n,c)=>n+c.links.length,0) ? a : b);
const sized = (prefix, length) => (prefix + ' · Guía de recursos y referencias para consultar '.repeat(12)).slice(0, Math.max(prefix.length, length));
let sequence = 0;
const organization = { id: 'layout-fixture', name: 'Biblioteca de prueba', tags: [{ id: 'design', name: 'Diseño' }, { id: 'unused', name: 'Sin uso' }], spaces: org.spaces.map((space, si) => {
  const id = si === 0 ? 'personal' : `space-${si}`;
  return { id, name: si === 0 ? 'Personal' : `Espacio ${si}`, collections: space.collections.map((collection, ci) => ({
    id: collection.id.startsWith('inbox:') ? `inbox:${id}` : `col-${si}-${ci}`,
    name: collection.id.startsWith('inbox:') ? 'Sin clasificar' : sized(`Colección ${ci}`, collection.name.length),
    links: collection.links.map(link => ({ id: `link-${++sequence}`, title: sized(`Recurso ${sequence}`, link.title.length), url: `https://example.test/recurso/${sequence}`, createdAt: '2026-01-01T00:00:00Z', tagIds: sequence % 5 === 0 ? ['design'] : [] })),
  })) };
}) };
const workspace = { schemaVersion: 4, revision: 0, organizations: [organization] };
const largest = organization.spaces.flatMap(s => s.collections).reduce((a,b)=>a.links.length>b.links.length?a:b);
const baseURL = 'http://127.0.0.1:4179';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ serviceWorkers: 'block' });
const page = await context.newPage();
await page.goto(baseURL);
await page.locator('h1').waitFor();
await page.evaluate(async (workspace) => {
  const request = indexedDB.open('enlaces-local');
  const db = await new Promise((resolve,reject) => { request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error); });
  await new Promise((resolve,reject) => { const tx=db.transaction('library','readwrite'); tx.objectStore('library').put(workspace,'main'); tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error); });
  localStorage.setItem('enlaces:theme','light');
}, workspace);
mkdirSync('.tmp/layout-shift', { recursive: true });
await context.storageState({ path: '.tmp/layout-shift/storage.json', indexedDB: true });
writeFileSync('.tmp/layout-shift/routes.json', JSON.stringify({ org: organization.id, collection: largest.id, links: sequence, collections: organization.spaces.flatMap(s=>s.collections).length }, null, 2));
await browser.close();
console.log(JSON.stringify({ links: sequence, collections: organization.spaces.flatMap(s=>s.collections).length, largest: largest.links.length }));
