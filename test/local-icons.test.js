import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { bundledIcon, inlineIcon } from '../src/local-icons.js';

test('Known sites use packaged artwork even for previously saved URLs', () => {
  for (const [host,file] of Object.entries({
    'chatgpt.com':'chatgpt.png','chat.openai.com':'chatgpt.png',
    'www.google.com':'google.ico','amazon.com.mx':'amazon.ico','mail.google.com':'gmail.png',
    'drive.google.com':'drive.png','github.com':'github.png','www.youtube.com':'youtube.png'
  })) {
    const path = bundledIcon('https://'+host+'/private?query=secret');
    assert.equal(path,'/site-icons/'+file);
    assert.ok(existsSync('extension'+path));
  }
  for (const url of ['https://google.com.example.org','https://fakegoogle.com','file:///foo','bad','https://a@google.com'])
    assert.equal(bundledIcon(url),'');
});

test('Only bounded inline raster icons can enter the local cache', () => {
  const png = 'data:image/png;base64,AAAA';
  assert.equal(inlineIcon(png),png);
  for (const value of [undefined,'https://example.org/icon','data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,<>',png+'A'.repeat(262144),'blob:example','javascript:void(0)'])
    assert.equal(inlineIcon(value),'');
});
