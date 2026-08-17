import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    globals: true,
    transformMode: {
      web: [/\.[jt]sx$/],
    },
    deps: {
      inline: [
        'react-native',
        '@testing-library/react-native',
        '@csstools/css-calc',
        '@csstools/css-color-parser',
        '@csstools/css-parser-algorithms',
        '@csstools/css-tokenizer',
        '@csstools/color-helpers',
        '@asamuzakjp/css-color',
      ],
      optimizer: {
        web: {
          include: [
            '@csstools/css-calc',
            '@csstools/css-color-parser',
            '@csstools/css-parser-algorithms',
            '@csstools/css-tokenizer',
            '@csstools/color-helpers',
            '@asamuzakjp/css-color',
          ],
        },
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'vitest.setup.ts',
        'vitest.config.ts',
        'src/**/*.d.ts',
        'src/types/**',
        'src/context/index.tsx',
      ],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});