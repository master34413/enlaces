import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const template = await readFile(new URL('../scripts/service-worker.js', import.meta.url), 'utf8');

function worker({ failInstall = false } = {}) {
  const events = {};
  const calls = { deleted: [], fetched: [], claimed: 0, skipped: 0 };
  const cache = {
    addAll: async (requests) => {
      calls.precache = Array.from(requests, (request) => new URL(request.url).pathname);
      if (failInstall) throw new Error('Incomplete download');
    },
    match: async (path) => ({ cached: path }),
  };
  const self = {
    location: { origin: 'http://127.0.0.1:4173' },
    addEventListener: (name, callback) => { events[name] = callback; },
    clients: { claim: async () => { calls.claimed++; } },
    skipWaiting: async () => { calls.skipped++; },
  };
  vm.runInNewContext(template.replace('__CACHE_NAME__', '"enlaces-shell-new"')
    .replace('__PRECACHE_URLS__', '["/index.html", "/assets/app.js"]'), {
    self, URL,
    Request: class extends Request {
      constructor(url, options) { super(new URL(url, self.location.origin), options); }
    },
    caches: {
      open: async () => cache,
      keys: async () => ['enlaces-shell-old', 'enlaces-shell-new', 'other-app'],
      delete: async (name) => { calls.deleted.push(name); },
    },
    fetch: async (request) => { calls.fetched.push(request); },
  });
  const dispatch = async (name, properties = {}) => {
    let task;
    events[name]({ ...properties, waitUntil: (value) => { task = value; },
      respondWith: (value) => { task = value; } });
    return task;
  };
  return { calls, dispatch };
}

test('offline release waits for all assets and does not force an update', async () => {
  const { calls, dispatch } = worker();
  await dispatch('install');
  assert.deepEqual(calls.precache, ['/index.html', '/assets/app.js']);
  assert.equal(calls.skipped, 0);
  await assert.rejects(worker({ failInstall: true }).dispatch('install'), /Incomplete download/);
});

test('activation removes only this app’s old shell caches', async () => {
  const { calls, dispatch } = worker();
  await dispatch('activate');
  assert.deepEqual(calls.deleted, ['enlaces-shell-old']);
  assert.equal(calls.claimed, 1);
  await dispatch('message', { data: { type: 'ACTIVATE_UPDATE' } });
  assert.equal(calls.skipped, 1);
});

test('navigation and bundled files work offline; saved websites are untouched', async () => {
  const { calls, dispatch } = worker();
  const request = (path, mode = 'cors') => ({
    url: new URL(path, 'http://127.0.0.1:4173').href, method: 'GET', mode,
  });
  assert.equal((await dispatch('fetch', { request: request('/?source=installed', 'navigate') })).cached, '/index.html');
  assert.equal((await dispatch('fetch', { request: request('/assets/app.js') })).cached, '/assets/app.js');
  assert.equal(await dispatch('fetch', { request: request('https://example.com/') }), undefined);
  assert.equal(await dispatch('fetch', { request: request('/unrelated') }), undefined);
  assert.deepEqual(calls.fetched, []);
});
