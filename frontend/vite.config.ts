/// <reference types="vitest/config" />
import optimizeLocales from '@react-aria/optimize-locales-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      // React Aria bundles its built-in strings for 30+ languages; keep only English.
      // It has no Amharic strings, so Amharic pages fall back to these (we pass our own labels).
      { ...optimizeLocales.vite({ locales: ['en-US'] }), enforce: 'pre' },
      react(),
      tailwindcss(),
    ],
    resolve: { tsconfigPaths: true },
    server: {
      port: 3010,
      proxy: {
        // Local backend by default (npm run start:dev in backend/, or npm run docker:local)
        '/api': { target: env.VITE_API_URL || 'http://localhost:5010', changeOrigin: true },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
