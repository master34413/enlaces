import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Include the actual build output and public assets in each atomic offline release.
export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'extension' ? {
    outDir: 'dist-extension',
    rollupOptions: {
      input: { index: resolve('index.html'), popup: resolve('popup.html'), background: resolve('src/extension/background.js') },
      output: { entryFileNames: chunk => chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js' },
    },
  } : undefined,
  plugins: [{
    name: 'enlaces-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      if (mode === 'extension') {
        const manifest = JSON.parse(readFileSync('extension/manifest.json', 'utf8'));
        manifest.version = JSON.parse(readFileSync('package.json', 'utf8')).version;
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
