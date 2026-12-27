import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
  version: string;
};

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@noble/') || id.includes('sm-crypto')) return 'vendor-crypto';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react') || id.includes('scheduler') || id.includes('zustand')) {
              return 'vendor-react';
            }
          }
          if (
            id.includes('/src/engine/') || id.includes('\\src\\engine\\') ||
            id.includes('/src/i18n/') || id.includes('\\src\\i18n\\')
          ) {
            return 'engine-runtime';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5179,
    strictPort: true,
  },
  test: {
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      reportsDirectory: 'coverage',
      include: ['src/engine/**/*.ts', 'src/worker/**/*.ts'],
      exclude: [
        'src/engine/types/**',
        'src/engine/types.ts',
        'src/engine/pipeline/types.ts',
        'src/engine/presets/**',
        'src/engine/presets.ts',
        'src/engine/saveStorage.ts',
        'src/worker/simWorker.ts',
      ],
      thresholds: {
        statements: 75,
        lines: 75,
        branches: 65,
        functions: 85,
      },
    },
  },
});
