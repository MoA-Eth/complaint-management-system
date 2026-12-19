/**
 * Creates an administrator account and prints its one-time temporary password.
 * Used once to set up a new installation; after that, administrators add users in Settings.
 *
 *   npm run build && npm run user:create-admin -- --email admin@moa.gov.et --name "Full Name"
 *   docker exec -it cms-backend node dist/cli/create-admin.js --email ... --name "..."
 */
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { UsersService } from '../users/users.service.js';

const { values } = parseArgs({
  options: { email: { type: 'string' }, name: { type: 'string' } },
});

const say = (line: string) => process.stdout.write(`${line}\n`);
const fail = (line: string) => process.stderr.write(`${line}\n`);

if (!values.email || !values.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
  fail('Usage: create-admin --email <email> --name "<full name>"');
  process.exit(2);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const users = app.get(UsersService);
  const { user, temporaryPassword } = await users.create(
    { email: values.email, fullName: values.name.trim(), role: 'ADMIN' },
    null,
  );
  say(`Administrator created: ${user.email}`);
  say(`Temporary password:    ${temporaryPassword}`);
  say('They must choose a new password the first time they sign in.');
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await app.close();
}
