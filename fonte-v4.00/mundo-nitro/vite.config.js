import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 3000,
    rollupOptions: { input: 'src/main.ts', output: { format: 'iife', entryFileNames: 'mundo.js' } }
  }
});
