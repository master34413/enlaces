import test from 'node:test';
import assert from 'node:assert/strict';
import { faviconSource } from '../src/favicons.js';

test('requests icons at the site origin without leaking the saved path or query', () => {
  assert.equal(faviconSource('https://github.com/private/path?token=secret#section'), 'https://github.com/favicon.ico');
  assert.equal(faviconSource('https://docs.example.org:8443/article'), 'https://docs.example.org:8443/favicon.ico');
  assert.equal(faviconSource('http://example.org/path'), 'http://example.org/favicon.ico');
});

test('does not load icons from unsafe URLs or URLs containing credentials', () => {
  for (const url of ['javascript:alert(1)', 'file:///secret', 'https://user:pass@example.com', 'not a URL', null]) {
    assert.equal(faviconSource(url), '');
  }
});
