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
      enforce: 'pre' as const,
      transform(code: string, id: string) {
        const sourcePath = id.split('?')[0].replace(/\\\\/g, '/');
        if (sourcePath.endsWith('/src/renderer/main.tsx')) {
          return { code: `import './web-api';\\n${code}`, map: null };
        }
        return null;
      },
    }] : []),
  ],
  build: {
    outDir: path.resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
}));
