/**
 * LOCAL DEMOS ONLY. Creates (or refreshes) one staff account per role, all with the password in
 * DEMO_STAFF_PASSWORD, ready to use without the first-sign-in password change. The investigator
 * joins the first active work unit. Refuses to run unless APP_ENV is "dev".
 *
 *   docker exec -e DEMO_STAFF_PASSWORD="..." cms-backend node dist/cli/seed-demo-staff.js
 *
 * Accounts: admin@demo.local, officer@demo.local, investigator@demo.local,
 * auditor@demo.local, executive@demo.local (senior manager), lawyer@demo.local.
 */
import { NestFactory } from '@nestjs/core';
import type { StaffRole } from '../../generated/prisma/index.js';
import { UNIT_ROLES } from '../auth/permissions.js';
import { AppModule } from '../app.module.js';
import { hashPassword, PASSWORD_MIN_LENGTH } from '../auth/password.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ACCOUNTS: { role: StaffRole; email: string; fullName: string }[] = [
  { role: 'ADMIN', email: 'admin@demo.local', fullName: 'Demo Administrator' },
  { role: 'OFFICER', email: 'officer@demo.local', fullName: 'Demo Officer' },
  { role: 'INVESTIGATOR', email: 'investigator@demo.local', fullName: 'Demo Investigator' },
  { role: 'AUDITOR', email: 'auditor@demo.local', fullName: 'Demo Auditor' },
  { role: 'VIEWER', email: 'executive@demo.local', fullName: 'Demo Senior Manager' },
  { role: 'LAWYER', email: 'lawyer@demo.local', fullName: 'Demo Legal Officer' },
];

const say = (line: string) => process.stdout.write(`${line}\n`);
const fail = (line: string) => {
  process.stderr.write(`${line}\n`);
  process.exit(2);
};

if ((process.env.APP_ENV ?? 'prod') !== 'dev') fail('Refusing to run: APP_ENV is not "dev".');
const password = process.env.DEMO_STAFF_PASSWORD ?? '';
if (password.length < PASSWORD_MIN_LENGTH) {
  fail(`Set DEMO_STAFF_PASSWORD (at least ${PASSWORD_MIN_LENGTH} characters).`);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
try {
  const prisma = app.get(PrismaService);
  const unit = await prisma.workUnit.findFirst({
    where: { isActive: true, code: { not: 'NOT_RECORDED' } },
    orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
  });
  if (!unit) throw new Error('No active work unit to put the investigator in.');
  const passwordHash = await hashPassword(password);

  for (const account of ACCOUNTS) {
    const data = {
      fullName: account.fullName,
      role: account.role,
      passwordHash,
      mustChangePassword: false,
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      passwordChangedAt: new Date(),
      workUnitId: UNIT_ROLES.includes(account.role) ? unit.id : null,
    };
    await prisma.staffUser.upsert({
      where: { email: account.email },
      create: { email: account.email, ...data },
      update: data,
    });
    say(`${account.role.padEnd(12)} ${account.email}`);
  }
  say(`Investigator work unit: ${unit.nameEn}`);
} finally {
  await app.close();
}
