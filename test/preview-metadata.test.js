import test from 'node:test';
import assert from 'node:assert/strict';
import { previewMetadata, publicPreviewUrl } from '../src/preview-metadata.js';
test('reads Open Graph independent of attribute order/case and decodes URL entities', () => {
  const html = `<META content='/cover.png?a=1&amp;b=2' PROPERTY='og:image'><meta name="description" content="Una &quot;guía&quot; útil"><meta content="Una guía &#225;gil" property="og:description">`;
  assert.deepEqual(previewMetadata(html,'https://example.org/article'), {image:'https://example.org/cover.png?a=1&b=2',description:'Una guía ágil'});
});
test('uses Twitter fallback, resolves protocol-relative images and ignores markup in comments/scripts', () => {
  const html = `<!-- <meta property="og:image" content="/wrong"> --><script>const x='<meta property="og:image" content="/bad">'</script><meta name=twitter:image content=//cdn.example.org/photo.webp>`;
  assert.equal(previewMetadata(html,'https://example.org').image,'https://cdn.example.org/photo.webp');
  assert.equal(previewMetadata('<html><title>No image</title></html>','https://example.org').image,'');
});
test('refuses unsafe protocols, credentials and private-network images', () => {
  for (const value of ['javascript:alert(1)','data:image/png;base64,abc','file:///a','https://user:pass@example.org/a','http://localhost/a','http://127.0.0.1/a','http://10.1.2.3/a','http://192.168.1.2/a','http://172.20.1.1/a','http://[::1]/a']) assert.equal(publicPreviewUrl(value),'',value);
  assert.equal(previewMetadata('<meta property="og:image" content="javascript:alert(1)">','https://example.org').image,'');
});
test('metadata extraction never supplies or replaces a saved title', () => {
  const result=previewMetadata('<meta property="og:title" content="A different title"><meta property="og:image" content="/image.jpg">','https://example.org');
  assert.deepEqual(Object.keys(result),['image','description']);
});
test('handles a large unterminated metadata tag without extracting a preview', () => {
  assert.deepEqual(previewMetadata('<meta '+ ' '.repeat(1024*1024),'https://example.org'),{image:'',description:''});
});
