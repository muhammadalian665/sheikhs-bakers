import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup-env.ts'],
    // One shared test database: run files one after another
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
