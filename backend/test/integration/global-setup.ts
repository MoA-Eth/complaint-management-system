import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

/** Applies all migrations to the test database before any test runs. */
export default function setup(): void {
  // Run the Prisma CLI with this Node binary directly: no shell, works the same on every OS.
  const prismaCli = createRequire(import.meta.url).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
    stdio: 'inherit',
  });
}
