import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      APP_ENV: 'dev',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      JWT_SECRET: 'e2e-test-secret-at-least-32-characters-long',
      LOG_LEVEL: 'fatal',
      // Evidence files from tests go to a temporary folder, never to backend/uploads.
      UPLOAD_DIR: join(tmpdir(), 'cms-test-uploads'),
    },
  },
});
