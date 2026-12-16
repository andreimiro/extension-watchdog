import path from 'node:path';
import { defineWorkersConfig, readD1Migrations } from '@cloudflare/vitest-pool-workers/config';

export default defineWorkersConfig(async () => {
  const migrations = await readD1Migrations(path.join(__dirname, 'migrations'));
  return {
    test: {
      include: ['test/**/*.test.ts'],
      setupFiles: ['./test/apply-migrations.setup.ts'],
      poolOptions: {
        workers: {
          main: './src/index.ts',
          singleWorker: true,
          miniflare: {
            compatibilityDate: '2025-09-01',
            d1Databases: { DB: 'TEST_DB' },
            bindings: {
              // Test-only binding so the setup file can apply the real migrations.
              TEST_MIGRATIONS: migrations,
            },
          },
        },
      },
    },
  };
});
