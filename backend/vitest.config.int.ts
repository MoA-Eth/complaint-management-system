import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Integration tests: the full app against a real PostgreSQL database, migrated from scratch.
 * Set TEST_DATABASE_URL to a database used only for tests; its data is not cleaned up
 * (the audit log cannot be deleted from), so never point it at a real database.
 */
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(
    'Set TEST_DATABASE_URL to a dedicated test database, e.g. ' +
      'postgresql://cms_user:<password>@localhost:5440/cms_test?schema=public',
  );
}

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    environment: 'node',
    globalSetup: ['test/integration/global-setup.ts'],
    // One app and one database: run files one after another.
    fileParallelism: false,
    testTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      APP_ENV: 'dev',
      DATABASE_URL: databaseUrl,
      JWT_SECRET: 'integration-test-secret-at-least-32-characters',
      LOG_LEVEL: 'fatal',
      // Evidence files from tests go to a temporary folder, never to backend/uploads.
      UPLOAD_DIR: join(tmpdir(), 'cms-test-uploads'),
      RATE_LIMIT_ENABLED: 'false',
    },
  },
});
