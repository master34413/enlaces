import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {build} from 'vite';

const [{output}] = await build({
  configFile:false,
  publicDir:false,
  build:{write:false,lib:{entry:'src/ui-fragment.js',name:'OrganumUI',formats:['iife']}},
});
let browser;
try {
  browser = await chromium.launch({channel:'chromium'});
  const page = await browser.newPage();
  await page.addScriptTag({content:output[0].code});
  const result = await page.evaluate(async () => {
    const {uiFragment} = window.OrganumUI;
    const tree = uiFragment(`<form><input name="url" value="A &amp; B"><input name="itemName" value="animacion"><input name="linkTitle" value="Design">
      <local-site-icon data-origin="https://example.org"><span>A</span></local-site-icon>
      <svg style="color:light-dark(color-mix(in srgb,#549cff 65%,black),#549cff)"><path d="M0 0h10"/></svg>
      <span style="width:50%">A &lt; B</span>
      <style></style><iframe></iframe><unknown-widget></unknown-widget>
      <b style="display:none" onclick="">plain</b></form>`);
    return {
      fields:Object.fromEntries(new FormData(tree.querySelector('form'))),
      text:tree.querySelector('span[style]')?.textContent,
      value:tree.querySelector('input')?.value,
      origin:tree.querySelector('local-site-icon')?.dataset.origin,
      folder:!!tree.querySelector('svg[style] path'),
      disallowed:tree.querySelectorAll('style,iframe,unknown-widget,b[style],[onclick]').length,
    };
  });
  assert.deepEqual(result,{fields:{url:'A & B',itemName:'animacion',linkTitle:'Design'},text:'A < B',value:'A & B',origin:'https://example.org',folder:true,disallowed:0});
} finally {
  await browser?.close();
}
