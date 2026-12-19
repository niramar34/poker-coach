// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

/**
 * Generates dist/sw.js after the build with a precache list of EVERY output
 * file (JS, CSS, icons, manifest, index.html). The cache name contains a hash
 * of all file contents, so a new deploy automatically replaces the old cache.
 * No third-party PWA plugin needed.
 */
function serviceWorkerPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'generate-service-worker',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const f of readdirSync(dir)) {
          const full = join(dir, f);
          if (statSync(full).isDirectory()) walk(full);
          else if (!f.endsWith('.map') && f !== 'sw.js') files.push(full);
        }
      };
      walk(outDir);
      const template = readFileSync('scripts/sw-template.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files.sort()) hash.update(readFileSync(f));
      const version = hash.digest('hex').slice(0, 12);
      const urls = ['./', ...files.map((f) => './' + relative(outDir, f).split('\\').join('/'))];
      const sw = template
        .replace('__CACHE_VERSION__', version)
        .replace('__PRECACHE_URLS__', JSON.stringify(urls, null, 2));
      writeFileSync(join(outDir, 'sw.js'), sw);
      console.log(`\n[sw] precached ${urls.length} files, cache version ${version}`);
    },
  };
}

export default defineConfig({
  // Relative base so the build works at any path (GitHub Pages sub-folder, Netlify, Vercel...).
  base: './',
  plugins: [react(), serviceWorkerPlugin()],
  build: {
    target: 'es2020',
    // One JS bundle: simpler and fully precached.
    rollupOptions: { output: { manualChunks: undefined } },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
  },
});
