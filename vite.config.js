import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    __SHELFRELAY_ACCOUNTS__: true
  },
  root: fileURLToPath(new URL('./shopify-product-checklist/web', import.meta.url)),
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true
  }
});
