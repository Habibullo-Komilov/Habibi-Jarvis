import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    // zwei Seiten: Hauptfenster + kleines Handsteuerungs-Fenster (Teil C)
    rollupOptions: { input: { index: resolve(here, 'src/renderer/index.html'), hand: resolve(here, 'src/renderer/hand.html') } }
  },
  server: { port: 5173, strictPort: false }
});
