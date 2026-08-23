import { defineConfig } from 'vitest/config';

export default defineConfig({
  // relative base => build chạy được bằng file:// hoặc bất kỳ static host nào
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
