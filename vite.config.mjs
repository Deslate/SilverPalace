import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  server: {
    host: '127.0.0.1',
    port: 5318,
    strictPort: true
  },
  preview: {
    host: '127.0.0.1',
    port: 5318,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 1200
  }
});
