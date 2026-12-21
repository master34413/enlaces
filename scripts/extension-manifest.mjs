import { readFileSync } from 'node:fs';

export const geckoId = '{eb0ec482-8e93-4489-9489-3e34ec0c128b}';

export function extensionManifest(target) {
  const manifest = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url)));
  manifest.version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version;
  if (target === 'extension') return manifest;
  if (target !== 'firefox') throw new Error('Unknown extension target');
  delete manifest.minimum_chrome_version;
  manifest.optional_host_permissions = ['https://*/*'];
  manifest.background = { scripts: ['background.js'], type: 'module' };
  manifest.browser_specific_settings = {
    gecko: { id: geckoId, strict_min_version: '140.0', data_collection_permissions: { required: ['none'] } }
  };
  manifest.content_security_policy.extension_pages += " img-src 'self' data: blob:; connect-src 'self' https:;";
  return manifest;
}
