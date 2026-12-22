import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { extensionManifest } from './scripts/extension-manifest.mjs';

// Include the actual build output and public assets in each atomic offline release.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { __ORGANUM_GECKO__: JSON.stringify(mode === 'firefox') },
  build: ['extension', 'firefox'].includes(mode) ? {
    outDir: mode === 'firefox' ? 'dist-extension-firefox' : 'dist-extension',
    rollupOptions: {
      input: { index: resolve('index.html'), popup: resolve('popup.html'), captureOverlay: resolve('capture-overlay.html'), background: resolve('src/extension/background.js') },
      output: { entryFileNames: chunk => chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js' },
    },
  } : undefined,
  plugins: [{
    name: 'enlaces-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      this.emitFile({ type:'asset', fileName:'DOMPURIFY-LICENSE.txt', source:readFileSync('node_modules/dompurify/LICENSE','utf8') });
      this.emitFile({ type:'asset', fileName:'STREAM-PARSER-LICENSE.txt', source:readFileSync('node_modules/@streamparser/json/LICENSE','utf8') });
      if (['extension', 'firefox'].includes(mode)) {
        const manifest = extensionManifest(mode);
        for (const name of readdirSync('extension/site-icons')) {
          if (/^[a-z]+\.(png|ico)$/.test(name)) this.emitFile({
            type:'asset', fileName:'site-icons/'+name, source:readFileSync('extension/site-icons/'+name)
          });
        }
        for (const lang of ['en','es']) {
          const fileName = `_locales/${lang}/messages.json`;
          this.emitFile({ type:'asset', fileName, source:readFileSync('extension/'+fileName,'utf8') });
        }
        this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest, null, 2) });
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source: readFileSync('LICENSE', 'utf8') });
        this.emitFile({ type: 'asset', fileName: 'LUCIDE-LICENSE', source: readFileSync('node_modules/lucide-static/LICENSE', 'utf8') });
        this.emitFile({ type: 'asset', fileName: 'PRIVACY.md', source: readFileSync('docs/PRIVACY.md', 'utf8') });
        return;
      }
      const publicFiles = readdirSync('public', { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => resolve(entry.parentPath, entry.name));
      const publicRoot = resolve('public');
      const urls = [...Object.keys(bundle).map((name) => `/${name}`),
        ...publicFiles.map((name) => `/${name.slice(publicRoot.length + 1).replaceAll('\\', '/')}`)].sort();
      const hash = createHash('sha256');
      for (const name of Object.keys(bundle).sort()) {
        hash.update(name);
        hash.update(bundle[name].type === 'chunk' ? bundle[name].code : bundle[name].source);
      }
      for (const name of publicFiles.sort()) hash.update(readFileSync(name));
      const template = readFileSync('scripts/service-worker.js', 'utf8');
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: template
        .replace('__CACHE_NAME__', JSON.stringify(`enlaces-shell-${hash.digest('hex').slice(0, 16)}`))
        .replace('__PRECACHE_URLS__', JSON.stringify(urls)) });
    },
  }],
}));
