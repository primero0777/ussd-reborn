import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Bundles the Vercel handler (api/_src/ussd.ts) and ussd-core into one ESM file,
 * api/_build/ussd.mjs, re-exported by api/ussd.js. Node built-ins stay external;
 * every other import is inlined, so the function needs no node_modules at runtime.
 */
export default defineConfig({
  publicDir: false,
  ssr: {
    noExternal: true,
    target: 'node',
  },
  build: {
    ssr: fileURLToPath(new URL('../api/_src/ussd.ts', import.meta.url)),
    outDir: fileURLToPath(new URL('../api/_build', import.meta.url)),
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    copyPublicDir: false,
    rollupOptions: {
      output: {
        format: 'es',
        entryFileNames: 'ussd.mjs',
      },
    },
  },
});
