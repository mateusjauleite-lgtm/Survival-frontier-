import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  // Capacitor loads the built app from a local WebView origin.
  base: './',
  publicDir: false,
  resolve: {
    // Keep the imported game's vendored Three.js r160. Do not silently
    // replace it with a newer npm release from the Principal project.
    alias: {
      three: fileURLToPath(new URL('./lib/three.module.js', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: fileURLToPath(new URL('./index.html', import.meta.url)),
    },
  },
  plugins: [{
    name: 'copy-star-frontier-runtime-assets',
    closeBundle() {
      const dist = fileURLToPath(new URL('./dist', import.meta.url));
      mkdirSync(dist, { recursive: true });

      // These paths are loaded by URL at runtime rather than imported by JS.
      for (const directory of ['assets', 'lib']) {
        cpSync(
          fileURLToPath(new URL('./' + directory, import.meta.url)),
          fileURLToPath(new URL('./dist/' + directory, import.meta.url)),
          { recursive: true },
        );
      }

      // publicDir is intentionally disabled for this imported game, so copy
      // the generated Earth visual asset explicitly into Capacitor's webDir.
      const earthSource = fileURLToPath(new URL('./public/earth', import.meta.url));
      const earthTarget = fileURLToPath(new URL('./dist/earth', import.meta.url));
      cpSync(earthSource, earthTarget, { recursive: true, errorOnExist: false });
    },
  }],
});
