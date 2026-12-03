import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// paperboat: the loading page (index.html, decision D18) measures download progress against the total size of the
// game's assets. This writes that total into the page in dev and in the build.
function bootBytes() {
  const total = () => {
    let n = 0;
    const walk = (d) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) walk(p); else n += fs.statSync(p).size;
      }
    };
    for (const d of ['public/models', 'public/textures']) if (fs.existsSync(d)) walk(d);
    return n;
  };
  return { name: 'paperboat-boot-bytes', transformIndexHtml: (html) => html.replace('%PAPERBOAT_BOOT_BYTES%', String(total())) };
}

export default defineConfig({
  base: './',
  plugins: [bootBytes()],
  server: { port: 5273, host: '127.0.0.1', open: false },
  preview: { port: 4273, host: '127.0.0.1', open: false },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
