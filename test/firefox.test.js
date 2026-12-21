import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extensionManifest, geckoId} from '../scripts/extension-manifest.mjs';
import {extensionAPI} from '../src/extension/platform.js';

test('Gecko keeps the same capture UI and commands, with an event page instead of the Chromium worker', () => {
  const chrome = extensionManifest('extension');
  const firefox = extensionManifest('firefox');
  assert.equal(chrome.minimum_chrome_version,'120');
  assert.equal(chrome.background.service_worker,'background.js');
  assert.equal(chrome.browser_specific_settings,undefined);
  assert.deepEqual(firefox.background,{scripts:['background.js'],type:'module'});
  assert.equal(firefox.minimum_chrome_version,undefined);
  for (const key of ['version','action','commands','chrome_url_overrides','icons'])
    assert.deepEqual(firefox[key],chrome[key]);
  assert.equal(geckoId,'{eb0ec482-8e93-4489-9489-3e34ec0c128b}');
  assert.equal(firefox.browser_specific_settings.gecko.id,geckoId);
  assert.throws(()=>extensionManifest('unknown'));
});

test('Gecko keeps HTTPS access optional and limits network and images', () => {
  const m = extensionManifest('firefox');
  assert.deepEqual(m.optional_permissions,['tabs']);
  assert.deepEqual(m.optional_host_permissions,['https://*/*']);
  assert.equal(m.host_permissions,undefined);
  assert.deepEqual(m.browser_specific_settings.gecko.data_collection_permissions.required,['none']);
  assert.match(m.content_security_policy.extension_pages,/connect-src 'self' https:;/);
  assert.match(m.content_security_policy.extension_pages,/img-src 'self' data: blob:;/);
  assert.deepEqual(extensionManifest('extension').optional_host_permissions,['https://*/*']);
});

test('extension APIs are isolated from the PWA and use the correct promise namespace', () => {
  const scope={location:{protocol:'https:'},browser:{runtime:{id:'one'}},chrome:{runtime:{id:'two'}}};
  assert.equal(extensionAPI(scope,false),undefined);
  assert.equal(extensionAPI(scope,true),undefined);
  scope.location.protocol='moz-extension:';
  assert.equal(extensionAPI(scope,true),scope.browser);
  assert.equal(extensionAPI(scope,false),undefined);
  scope.location.protocol='chrome-extension:';
  assert.equal(extensionAPI(scope,false),scope.chrome);
  delete scope.chrome.runtime.id;
  assert.equal(extensionAPI(scope,false),undefined);
});
