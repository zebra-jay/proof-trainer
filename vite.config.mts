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
      transformIndexHtml(html: string) {
        const rendererEntry = '<script type="module" src="./main.tsx"></script>';
        if (!html.includes(rendererEntry)) {
          throw new Error('Could not find the renderer entry point for the web API bridge.');
        }
        return html.replace(
          rendererEntry,
          '<script type="module" src="./web-api.js"></script>\n    ' + rendererEntry,
        );
      },
    }] : []),
  ],
  build: {
    outDir: path.resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
}));
