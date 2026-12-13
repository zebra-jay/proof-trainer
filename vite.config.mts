import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ mode }) => ({
  root: path.resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [
    react(),
    ...(mode === 'web' ? [{
      name: 'proof-trainer-web-api-bridge',
      transformIndexHtml: {
        order: 'pre' as const,
        handler() {
          return {
            tags: [{
              tag: 'script',
              attrs: { type: 'module', src: '/web-api.ts' },
              injectTo: 'head-prepend' as const,
            }],
          };
        },
      },
    }] : []),
  ],
  build: {
    outDir: path.resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
}));
