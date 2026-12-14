import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    fileParallelism: false,
    testTimeout: 15000,
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      PG_SCHEMA: 'peyroo_test',
      REDIS_URL: '',
      REDIS_KEY_PREFIX: 'test:',
    },
  },
});
