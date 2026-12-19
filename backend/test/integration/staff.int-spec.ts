import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { StaffRole } from '../../generated/prisma/index.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import type { AuditPage } from '../../src/audit/audit-query.service.js';
import { MAX_LOGIN_ATTEMPTS } from '../../src/auth/auth.service.js';
import { hashPassword } from '../../src/auth/password.js';
import { hashSessionToken } from '../../src/auth/session-token.js';
import type { AdminCategory } from '../../src/categories/category-admin.service.js';
import type { PublicCategory } from '../../src/categories/categories.service.js';
import type { SubmittedComplaint } from '../../src/complaints/dto/complaint-views.js';
import type {
  Page,
  StaffComplaintDetail,
  StaffComplaintListItem,
} from '../../src/complaints/dto/staff-complaint-views.js';
import type { DashboardSummary } from '../../src/dashboard/dashboard.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import type { UserWithTemporaryPassword } from '../../src/users/users.service.js';

const PASSWORD = 'green fields of teff 2026';
const CSRF = { 'X-CMS-CSRF': '1' };

describe('Staff sign-in, users and modules (real database)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const run = randomUUID().slice(0, 8);

  const http = () => request(app.getHttpServer());
  const agent = () => request.agent(app.getHttpServer());

  /** A ready-to-use account (password already chosen). Emails are unique per test run. */
  async function createStaff(role: StaffRole, name = `${role} ${run}`) {
    const email = `${role.toLowerCase()}.${randomUUID().slice(0, 8)}@moa.test`;
    const user = await prisma.staffUser.create({
      data: {
        email,
        fullName: name,
        role,
        passwordHash: await hashPassword(PASSWORD),
        mustChangePassword: false,
      },
    });
    return { ...user, email };
  }

  async function signIn(email: string, password = PASSWORD): Promise<TestAgent> {
    const session = agent();
    await session.post('/api/auth/login').set(CSRF).send({ email, password }).expect(200);
    return session;
  }

  async function submitComplaint(overrides: Record<string, unknown> = {}) {
    const leaf = await prisma.category.findUniqueOrThrow({
      where: { code: 'SERVICE_DELIVERY.DELAY' },
    });
    const res = await http()
      .post('/api/public/complaints')
      .send({
        categoryId: leaf.id,
        subject: `Seed delivery delayed ${run}`,
        description: 'The improved seed we paid for in March has still not been delivered.',
        region: 'AMHARA',
        isAnonymous: true,
        ...overrides,
      })
      .expect(201);
    const body: SubmittedComplaint = res.body;
    return body;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('protection by default', () => {
    it.each(['/api/staff/dashboard', '/api/staff/complaints', '/api/staff/users', '/api/auth/me'])(
      'GET %s needs a signed-in user',
      async (path) => {
        const res = await http().get(path).expect(401);
        expect(res.body.code).toBe('UNAUTHENTICATED');
      },
    );

    it('rejects a made-up session cookie', async () => {
      await http().get('/api/auth/me').set('Cookie', 'cms_session=not-a-real-session').expect(401);
    });

    it('keeps the public portal open', async () => {
      await http().get('/api/public/categories').expect(200);
      await http().get('/api/health/live').expect(200);
    });
  });

  describe('sign-in', () => {
    it('sets an httpOnly, SameSite=Strict session cookie and stores only its hash', async () => {
      const officer = await createStaff('OFFICER');
      const res = await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: officer.email.toUpperCase(), password: PASSWORD })
        .expect(200);

      expect(res.body.user).toMatchObject({ id: officer.id, role: 'OFFICER' });
      const cookie = (res.get('Set-Cookie') ?? []).join('\n');
      expect(cookie).toMatch(/^cms_session=[A-Za-z0-9_-]{43};/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).toContain('Path=/api');

      const token = /cms_session=([^;]+)/.exec(cookie)?.[1] ?? '';
      const sessions = await prisma.staffSession.findMany({ where: { userId: officer.id } });
      expect(sessions.map((s) => s.id)).toEqual([hashSessionToken(token)]);

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'auth.login_succeeded', entityId: officer.id },
      });
      expect(audit).toMatchObject({ actorType: 'STAFF', actorId: officer.id });
    });

    it('answers a wrong password and an unknown email the same way', async () => {
      const officer = await createStaff('OFFICER');
      const wrong = await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: officer.email, password: 'not the password' })
        .expect(401);
      const unknown = await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: `nobody.${run}@moa.test`, password: 'not the password' })
        .expect(401);
      expect(wrong.body).toEqual(unknown.body);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
    });

    it('refuses sign-in requests not sent by the web app (CSRF header)', async () => {
      const officer = await createStaff('OFFICER');
      const res = await http()
        .post('/api/auth/login')
        .send({ email: officer.email, password: PASSWORD })
        .expect(403);
      expect(res.body.code).toBe('CSRF_HEADER_MISSING');
    });

    it(`locks the account after ${MAX_LOGIN_ATTEMPTS} wrong passwords, even for the right one`, async () => {
      const officer = await createStaff('OFFICER');
      for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) {
        await http()
          .post('/api/auth/login')
          .set(CSRF)
          .send({ email: officer.email, password: `wrong ${i}` })
          .expect(401);
      }
      const res = await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: officer.email, password: PASSWORD })
        .expect(429);
      expect(res.body.code).toBe('ACCOUNT_LOCKED');
      expect(new Date(res.body.retryAt).getTime()).toBeGreaterThan(Date.now());

      const locked = await prisma.auditLog.count({
        where: { action: 'auth.account_locked', entityId: officer.id },
      });
      expect(locked).toBe(1);
    });

    it('does not sign in disabled accounts', async () => {
      const officer = await createStaff('OFFICER');
      await prisma.staffUser.update({ where: { id: officer.id }, data: { isActive: false } });
      const res = await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: officer.email, password: PASSWORD })
        .expect(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('sessions', () => {
    it('returns the signed-in user and ends the session on sign-out', async () => {
      const officer = await createStaff('OFFICER');
      const session = await signIn(officer.email);
      const me = await session.get('/api/auth/me').expect(200);
      expect(me.body.user).toMatchObject({ email: officer.email, mustChangePassword: false });

      await session.post('/api/auth/logout').set(CSRF).expect(204);
      await session.get('/api/auth/me').expect(401);
      expect(await prisma.staffSession.count({ where: { userId: officer.id } })).toBe(0);
    });

    it('requires the CSRF header on requests that change data', async () => {
      const officer = await createStaff('OFFICER');
      const session = await signIn(officer.email);
      const res = await session.post('/api/auth/logout').expect(403);
      expect(res.body.code).toBe('CSRF_HEADER_MISSING');
    });

    it('ends sessions idle for longer than the timeout', async () => {
      const officer = await createStaff('OFFICER');
      const session = await signIn(officer.email);
      await prisma.staffSession.updateMany({
        where: { userId: officer.id },
        data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) },
      });
      await session.get('/api/auth/me').expect(401);
      expect(await prisma.staffSession.count({ where: { userId: officer.id } })).toBe(0);
    });

    it('ends sessions past their absolute expiry, however active', async () => {
      const officer = await createStaff('OFFICER');
      const session = await signIn(officer.email);
      const [row] = await prisma.staffSession.findMany({ where: { userId: officer.id } });
      await prisma.staffSession.update({
        where: { id: row.id },
        data: { createdAt: new Date(Date.now() - 2 * 60_000), expiresAt: new Date(Date.now() - 1) },
      });
      await session.get('/api/auth/me').expect(401);
    });
  });

  describe('temporary passwords', () => {
    it('lets a new user do nothing but change the temporary password', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const created = await admin
        .post('/api/staff/users')
        .set(CSRF)
        .send({ email: `New.Officer.${run}@MOA.test`, fullName: 'New Officer', role: 'OFFICER' })
        .expect(201);
      const body: UserWithTemporaryPassword = created.body;
      expect(body.user).toMatchObject({
        email: `new.officer.${run}@moa.test`,
        mustChangePassword: true,
      });

      const officer = await signIn(body.user.email, body.temporaryPassword);
      const blocked = await officer.get('/api/staff/dashboard').expect(403);
      expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
      await officer.get('/api/auth/me').expect(200);

      const weak = await officer
        .post('/api/auth/change-password')
        .set(CSRF)
        .send({ currentPassword: body.temporaryPassword, newPassword: 'too short' })
        .expect(400);
      expect(weak.body.errors.newPassword).toEqual(['Use at least 12 characters']);

      const wrongCurrent = await officer
        .post('/api/auth/change-password')
        .set(CSRF)
        .send({ currentPassword: 'not it', newPassword: PASSWORD })
        .expect(400);
      expect(Object.keys(wrongCurrent.body.errors)).toEqual(['currentPassword']);

      const changed = await officer
        .post('/api/auth/change-password')
        .set(CSRF)
        .send({ currentPassword: body.temporaryPassword, newPassword: PASSWORD })
        .expect(200);
      expect(changed.body.user.mustChangePassword).toBe(false);
      await officer.get('/api/staff/dashboard').expect(200);
    });

    it('signs out the other sessions when the password changes', async () => {
      const officer = await createStaff('OFFICER');
      const laptop = await signIn(officer.email);
      const phone = await signIn(officer.email);
      await laptop
        .post('/api/auth/change-password')
        .set(CSRF)
        .send({ currentPassword: PASSWORD, newPassword: `${PASSWORD} new` })
        .expect(200);
      await laptop.get('/api/auth/me').expect(200);
      await phone.get('/api/auth/me').expect(401);
    });
  });

  describe('roles', () => {
    it.each(['/api/staff/users', '/api/staff/audit', '/api/staff/categories'])(
      'officers cannot open %s',
      async (path) => {
        const officer = await signIn((await createStaff('OFFICER')).email);
        const res = await officer.get(path).expect(403);
        expect(res.body.code).toBe('FORBIDDEN');
      },
    );

    it('officers can use the dashboard and the complaints inbox', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      await officer.get('/api/staff/dashboard').expect(200);
      await officer.get('/api/staff/complaints').expect(200);
    });
  });

  describe('user management', () => {
    it('rejects a second account with the same email, whatever the case', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const existing = await createStaff('OFFICER');
      const res = await admin
        .post('/api/staff/users')
        .set(CSRF)
        .send({ email: existing.email.toUpperCase(), fullName: 'Copy', role: 'OFFICER' })
        .expect(400);
      expect(res.body.errors.email).toEqual(['There is already a user with this email address']);
    });

    it('changes roles and disables accounts, signing them out, with an audit trail', async () => {
      const adminUser = await createStaff('ADMIN');
      const admin = await signIn(adminUser.email);
      const target = await createStaff('OFFICER');
      const targetSession = await signIn(target.email);

      const promoted = await admin
        .patch(`/api/staff/users/${target.id}`)
        .set(CSRF)
        .send({ role: 'ADMIN', fullName: 'Promoted Person' })
        .expect(200);
      expect(promoted.body).toMatchObject({ role: 'ADMIN', fullName: 'Promoted Person' });
      await targetSession.get('/api/auth/me').expect(401);

      await admin
        .patch(`/api/staff/users/${target.id}`)
        .set(CSRF)
        .send({ isActive: false })
        .expect(200);
      await http()
        .post('/api/auth/login')
        .set(CSRF)
        .send({ email: target.email, password: PASSWORD })
        .expect(401);

      const audit = await prisma.auditLog.findMany({
        where: { action: 'user.updated', entityId: target.id },
        orderBy: { id: 'asc' },
      });
      expect(audit.map((row) => [row.before, row.after])).toEqual([
        [
          { fullName: target.fullName, role: 'OFFICER' },
          { fullName: 'Promoted Person', role: 'ADMIN' },
        ],
        [{ isActive: true }, { isActive: false }],
      ]);
      expect(audit[0].actorId).toBe(adminUser.id);
    });

    it('does not let administrators remove their own access', async () => {
      const adminUser = await createStaff('ADMIN');
      const admin = await signIn(adminUser.email);
      for (const change of [{ role: 'OFFICER' }, { isActive: false }]) {
        const res = await admin
          .patch(`/api/staff/users/${adminUser.id}`)
          .set(CSRF)
          .send(change)
          .expect(400);
        expect(res.body.code).toBe('CANNOT_CHANGE_OWN_ACCESS');
      }
    });

    it('resets a password: unlocks the account, signs it out, forces a new password', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const target = await createStaff('OFFICER');
      const targetSession = await signIn(target.email);
      await prisma.staffUser.update({
        where: { id: target.id },
        data: { lockedUntil: new Date(Date.now() + 600_000) },
      });

      const res = await admin
        .post(`/api/staff/users/${target.id}/reset-password`)
        .set(CSRF)
        .expect(200);
      const body: UserWithTemporaryPassword = res.body;
      expect(body.user).toMatchObject({ lockedUntil: null, mustChangePassword: true });
      await targetSession.get('/api/auth/me').expect(401);

      const again = await signIn(target.email, body.temporaryPassword);
      const me = await again.get('/api/auth/me').expect(200);
      expect(me.body.user.mustChangePassword).toBe(true);
    });
  });

  describe('complaints inbox', () => {
    it('finds complaints by reference number and filters, newest first', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      const first = await submitComplaint();
      const second = await submitComplaint({ region: 'TIGRAY' });

      const byReference = await officer
        .get('/api/staff/complaints')
        .query({ q: second.referenceNumber.toLowerCase() })
        .expect(200);
      const page: Page<StaffComplaintListItem> = byReference.body;
      expect(page.items.map((c) => c.referenceNumber)).toEqual([second.referenceNumber]);
      expect(page.items[0]).toMatchObject({
        status: 'SUBMITTED',
        channel: 'WEB',
        region: 'TIGRAY',
        category: {
          name: { en: 'Service was delayed' },
          parent: { name: { en: 'Service delivery' } },
        },
      });

      const byTitle = await officer
        .get('/api/staff/complaints')
        .query({ q: `delayed ${run}`, pageSize: 100 })
        .expect(200);
      const titlePage: Page<StaffComplaintListItem> = byTitle.body;
      const refs = titlePage.items.map((c) => c.referenceNumber);
      expect(refs.indexOf(second.referenceNumber)).toBeLessThan(
        refs.indexOf(first.referenceNumber),
      );

      const parent = await prisma.category.findUniqueOrThrow({
        where: { code: 'SERVICE_DELIVERY' },
      });
      const byParent = await officer
        .get('/api/staff/complaints')
        .query({ categoryId: parent.id, region: 'TIGRAY', status: 'SUBMITTED' })
        .expect(200);
      const parentPage: Page<StaffComplaintListItem> = byParent.body;
      expect(parentPage.total).toBeGreaterThanOrEqual(1);

      await officer.get('/api/staff/complaints').query({ status: 'NOPE' }).expect(400);
      await officer.get('/api/staff/complaints').query({ pageSize: 500 }).expect(400);
    });

    it('shows the complainant to staff, audits the view, and keeps views out of the history', async () => {
      const officerUser = await createStaff('OFFICER');
      const officer = await signIn(officerUser.email);
      const submitted = await submitComplaint({
        isAnonymous: false,
        complainantName: 'Almaz Tesfaye',
        preferredContact: 'SMS',
        complainantPhone: '0911 22 33 44',
        smsConsent: true,
      });
      const { id } = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: submitted.referenceNumber },
      });

      const res = await officer.get(`/api/staff/complaints/${id}`).expect(200);
      const detail: StaffComplaintDetail = res.body;
      expect(detail.complainant).toEqual({
        name: 'Almaz Tesfaye',
        phone: '+251911223344',
        email: null,
        preferredContact: 'SMS',
        smsConsent: true,
      });
      expect(detail.history.map((h) => h.action)).toEqual(['complaint.submitted']);
      expect(detail.history[0].actor).toEqual({ type: 'PUBLIC', id: null, name: null });

      const views = await prisma.auditLog.findMany({
        where: { action: 'complaint.viewed', entityId: id },
      });
      expect(views).toHaveLength(1);
      expect(views[0].actorId).toBe(officerUser.id);
    });

    it('shows no complainant for anonymous complaints', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      const submitted = await submitComplaint();
      const { id } = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: submitted.referenceNumber },
      });
      const res = await officer.get(`/api/staff/complaints/${id}`).expect(200);
      expect(res.body.complainant).toBeNull();
      await officer.get(`/api/staff/complaints/${randomUUID()}`).expect(404);
    });
  });

  describe('dashboard', () => {
    it('counts complaints, with today in the 14-day trend', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      await submitComplaint();
      const res = await officer.get('/api/staff/dashboard').expect(200);
      const summary: DashboardSummary = res.body;
      const all = await prisma.complaint.count();

      expect(summary.totals.all).toBe(all);
      expect(summary.totals.receivedToday).toBeGreaterThanOrEqual(1);
      expect(summary.totals.open).toBeLessThanOrEqual(all);
      expect(summary.receivedPerDay).toHaveLength(14);
      expect(summary.receivedPerDay.at(-1)?.count).toBe(summary.totals.receivedToday);
      expect(summary.byStatus.reduce((sum, row) => sum + row.count, 0)).toBe(all);
      expect(summary.byCategory.reduce((sum, row) => sum + row.count, 0)).toBe(all);
      expect(summary.byCategory.map((row) => row.name.en)).toContain('Service delivery');
    });
  });

  describe('audit log', () => {
    it('filters by action prefix and actor, names the actor, and pages by cursor', async () => {
      const adminUser = await createStaff('ADMIN', `Auditor ${run}`);
      const admin = await signIn(adminUser.email);
      await admin.post('/api/auth/logout').set(CSRF).expect(204);
      const again = await signIn(adminUser.email);

      const res = await again
        .get('/api/staff/audit')
        .query({ action: 'auth.', actorId: adminUser.id, limit: 2 })
        .expect(200);
      const page: AuditPage = res.body;
      expect(page.items.map((row) => row.action)).toEqual(['auth.login_succeeded', 'auth.logout']);
      expect(page.items[0].actor).toEqual({
        id: adminUser.id,
        name: `Auditor ${run}`,
        email: adminUser.email,
      });
      expect(page.items[0].entityLabel).toBe(adminUser.email);
      expect(page.nextCursor).not.toBeNull();

      const next = await again
        .get('/api/staff/audit')
        .query({ action: 'auth.', actorId: adminUser.id, limit: 2, cursor: page.nextCursor })
        .expect(200);
      const nextPage: AuditPage = next.body;
      expect(nextPage.items.map((row) => row.action)).toEqual(['auth.login_succeeded']);
      expect(nextPage.nextCursor).toBeNull();
    });

    it('labels complaint entries with the reference number', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const submitted = await submitComplaint();
      const { id } = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: submitted.referenceNumber },
      });
      const res = await admin
        .get('/api/staff/audit')
        .query({ entityType: 'complaint', entityId: id })
        .expect(200);
      const complaintAudit: AuditPage = res.body;
      expect(complaintAudit.items[0]).toMatchObject({
        action: 'complaint.submitted',
        entityLabel: submitted.referenceNumber,
        actorType: 'PUBLIC',
        actor: null,
      });
    });
  });

  describe('category settings', () => {
    it('adds, renames and deactivates a subcategory; the public form follows', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const parent = await prisma.category.findUniqueOrThrow({
        where: { code: 'SERVICE_DELIVERY' },
      });
      const name = `Late payment ${run}`;

      const created = await admin
        .post('/api/staff/categories')
        .set(CSRF)
        .send({ parentId: parent.id, nameEn: name, sortOrder: 99 })
        .expect(201);
      expect(created.body.code).toBe(`SERVICE_DELIVERY.LATE_PAYMENT_${run.toUpperCase()}`);

      const publicNames = async () => {
        const res = await http().get('/api/public/categories').expect(200);
        const categories: PublicCategory[] = res.body;
        return categories
          .find((c) => c.code === 'SERVICE_DELIVERY')
          ?.children.map((c) => c.name.en);
      };
      expect(await publicNames()).toContain(name);

      await admin
        .patch(`/api/staff/categories/${created.body.id}`)
        .set(CSRF)
        .send({ nameAm: 'የዘገየ ክፍያ', isActive: false })
        .expect(200);
      expect(await publicNames()).not.toContain(name);

      const all = await admin.get('/api/staff/categories').expect(200);
      const tree: AdminCategory[] = all.body;
      const row = tree
        .find((c) => c.code === 'SERVICE_DELIVERY')
        ?.children.find((c) => c.id === created.body.id);
      expect(row).toMatchObject({ isActive: false, name: { en: name, am: 'የዘገየ ክፍያ' } });

      // A category's count includes its subcategories (none are filed on the parent itself).
      const serviceDelivery = tree.find((c) => c.code === 'SERVICE_DELIVERY');
      const childTotal = serviceDelivery?.children.reduce((sum, c) => sum + c.complaintCount, 0);
      expect(serviceDelivery?.complaintCount).toBe(childTotal);
      expect(childTotal).toBeGreaterThan(0);

      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'category.updated', entityId: created.body.id },
      });
      expect(audit.before).toEqual({ nameAm: null, isActive: true });
      expect(audit.after).toEqual({ nameAm: 'የዘገየ ክፍያ', isActive: false });
    });

    it('allows only two levels', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const sub = await prisma.category.findUniqueOrThrow({
        where: { code: 'SERVICE_DELIVERY.DELAY' },
      });
      const res = await admin
        .post('/api/staff/categories')
        .set(CSRF)
        .send({ parentId: sub.id, nameEn: 'Too deep' })
        .expect(400);
      expect(res.body.errors.parentId).toEqual([
        'Subcategories cannot have their own subcategories',
      ]);
    });
  });
});
