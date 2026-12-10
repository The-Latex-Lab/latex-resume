import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { fileURLToPath } from 'node:url';
import { copyFileSync } from 'node:fs';

const page = (name: string) => fileURLToPath(new URL(`./${name}.html`, import.meta.url));

// Two ways to build:
//   npm run dev / npm run build      the dev server and a standalone copy
//   npm run build:wp                 the copy the WordPress theme loads (VITE_TLL_HOST=wp)
const wp = process.env.VITE_TLL_HOST === 'wp';

// The licences of the open-source code in the editor ask for their notices to travel with it,
// so the theme build puts them next to the built files. The editor's menu opens it ("Open-source
// licences", through window.TLL_RESUME.noticesUrl).
const notices = {
  name: 'tll-third-party-notices',
  apply: 'build' as const,
  closeBundle() {
    copyFileSync(fileURLToPath(new URL('./THIRD-PARTY-NOTICES.txt', import.meta.url)), fileURLToPath(new URL('./dist-wp/THIRD-PARTY-NOTICES.txt', import.meta.url)));
  },
};

export default defineConfig({
  // On the site the files live inside the theme, under assets/resume/app/.
  base: wp ? '/wp-content/themes/thelatexlab/assets/resume/app/' : '/',
  // The dev server serves the template pictures from public/ (made by npm run previews).
  // The WordPress build copies nothing: the site's theme has its own copy.
  publicDir: wp ? false : fileURLToPath(new URL('./public', import.meta.url)),
  plugins: wp ? [preact(), notices] : [preact()],
  resolve: {
    alias: {
      'blake3-wasm/browser.js': fileURLToPath(new URL('./blake3-disabled.js', import.meta.url)),
    },
    dedupe: ['@siglum/filesystem'],
  },
  define: { global: 'globalThis' },
  // pdf.js's worker (src/ui/pdf-worker.ts) is a module worker: built as one ES module file.
  worker: { format: 'es' },
  build: {
    target: 'esnext',
    outDir: wp ? 'dist-wp' : 'dist',
    // The theme reads this list to find the built file names. A plain name, not the
    // default hidden .vite folder, so it cannot be missed when the files are uploaded.
    manifest: wp ? 'manifest.json' : false,
    rollupOptions: {
      input: wp ? { editor: page('editor') } : { index: page('index'), editor: page('editor'), bench: page('bench') },
      output: {
        // The PDF viewer's worker ships as .mjs. Not every web server sends the
        // JavaScript type for that ending, and a module worker refuses anything else,
        // so it is written out as .js.
        assetFileNames: info => ((info.names?.[0] ?? '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  server: { port: 5183, strictPort: true, host: '127.0.0.1' },
  preview: { port: 5183, strictPort: true, host: '127.0.0.1' },
});
