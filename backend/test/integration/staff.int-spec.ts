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
import type { ReportSummary } from '../../src/reports/reports.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  confidential,
  PDF_BYTES,
  postReport,
  reportIds,
  tipOff,
  type ReportIds,
  type Upload,
} from './reports.js';
import type { UserListItem, UserWithTemporaryPassword } from '../../src/users/users.service.js';
import type { AdminWorkUnit, PublicWorkUnit } from '../../src/work-units/work-units.service.js';

const PASSWORD = 'green fields of teff 2026';
const CSRF = { 'X-CMS-CSRF': '1' };

describe('Staff sign-in, users and modules (real database)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const run = randomUUID().slice(0, 8);

  const http = () => request(app.getHttpServer());
  const agent = () => request.agent(app.getHttpServer());

  /** A ready-to-use account (password already chosen). Emails are unique per test run. */
  async function createStaff(
    role: StaffRole,
    name = `${role} ${run}`,
    workUnitId: string | null = null,
  ) {
    const email = `${role.toLowerCase()}.${randomUUID().slice(0, 8)}@moa.test`;
    const user = await prisma.staffUser.create({
      data: {
        email,
        fullName: name,
        role,
        workUnitId,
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

  let ids: ReportIds;

  async function submitComplaint(overrides: Record<string, unknown> = {}, files: Upload[] = []) {
    const report = tipOff(ids, {
      description: `The store keeper asks for money before releasing fertilizer ${run}.`,
      ...overrides,
    });
    const res = await postReport(app.getHttpServer(), report, files).expect(201);
    const body: SubmittedComplaint = res.body;
    return body;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    ids = await reportIds(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('protection by default', () => {
    it.each([
      '/api/staff/dashboard',
      '/api/staff/reports/summary',
      '/api/staff/complaints',
      '/api/staff/users',
      '/api/auth/me',
    ])('GET %s needs a signed-in user', async (path) => {
      const res = await http().get(path).expect(401);
      expect(res.body.code).toBe('UNAUTHENTICATED');
    });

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

  describe('roles and the case workflow', () => {
    const caseId = async (referenceNumber: string) =>
      (await prisma.complaint.findUniqueOrThrow({ where: { referenceNumber } })).id;
    const step = (session: TestAgent, id: string, body: Record<string, unknown>) =>
      session.post(`/api/staff/complaints/${id}/actions`).set(CSRF).send(body);

    it('takes a case from registration to closure, with the right person at each step', async () => {
      const submitted = await submitComplaint({ ...confidential });
      const id = await caseId(submitted.referenceNumber);
      const officer = await signIn((await createStaff('OFFICER')).email);
      const investigatorUser = await createStaff(
        'INVESTIGATOR',
        `Investigator ${run}`,
        ids.finance,
      );
      const investigator = await signIn(investigatorUser.email);
      const supervisor = await signIn(
        (await createStaff('SUPERVISOR', undefined, ids.finance)).email,
      );
      const otherInvestigator = await signIn(
        (await createStaff('INVESTIGATOR', undefined, ids.finance)).email,
      );

      // Investigators see nothing until a case is theirs.
      await investigator.get(`/api/staff/complaints/${id}`).expect(404);

      await step(officer, id, { action: 'register' }).expect(200);
      const people = await officer
        .get('/api/staff/complaints/assignees')
        .query({ workUnitId: ids.finance })
        .expect(200);
      expect(people.body.map((p: { id: string }) => p.id)).toContain(investigatorUser.id);
      // Someone from another unit cannot be given a Finance case.
      const wrongUnit = await step(officer, id, {
        action: 'assign',
        workUnitId: ids.humanResources,
        assigneeId: investigatorUser.id,
      }).expect(400);
      expect(wrongUnit.body.errors.assigneeId).toBeDefined();
      await step(officer, id, {
        action: 'assign',
        workUnitId: ids.finance,
        assigneeId: investigatorUser.id,
        note: 'Please start this week.',
      }).expect(200);

      const mine = await investigator.get('/api/staff/complaints').query({ assignee: 'me' });
      expect(mine.body.items.map((c: { id: string }) => c.id)).toEqual([id]);
      await otherInvestigator.get(`/api/staff/complaints/${id}`).expect(404);

      // Only the assignee investigates.
      await step(officer, id, { action: 'start' }).expect(403);
      await step(investigator, id, { action: 'start' }).expect(200);
      await investigator
        .post(`/api/staff/complaints/${id}/notes`)
        .set(CSRF)
        .send({ body: 'Visited the store; two farmers confirmed it.' })
        .expect(204);
      const missing = await step(investigator, id, { action: 'propose' }).expect(400);
      expect(Object.keys(missing.body.errors).sort()).toEqual(['response', 'summary']);
      await step(investigator, id, {
        action: 'propose',
        summary: 'The store keeper took payments; referred for discipline.',
        response: 'We looked into your report and action has been taken. Thank you.',
      }).expect(200);

      // The investigator cannot approve their own resolution; the unit's supervisor can.
      await step(investigator, id, { action: 'approve' }).expect(403);
      await step(supervisor, id, { action: 'approve' }).expect(200);
      await step(supervisor, id, { action: 'close' }).expect(403);
      await step(officer, id, { action: 'close' }).expect(200);
      // A step on a case that has moved on is a conflict, not a silent change.
      await step(officer, id, { action: 'close' }).expect(409);

      const detail = await officer.get(`/api/staff/complaints/${id}`).expect(200);
      const c: StaffComplaintDetail = detail.body;
      expect(c.status).toBe('CLOSED');
      expect(c.assignee).toEqual({ id: investigatorUser.id, name: `Investigator ${run}` });
      expect(c.notes.map((n) => n.action)).toEqual(['assign', null]);
      expect(c.resolution.closedAt).not.toBeNull();
      expect(c.allowedActions).toEqual(['reopen']);
      expect(c.history.map((h) => h.action)).toEqual(
        expect.arrayContaining([
          'complaint.assigned',
          'complaint.status_changed',
          'complaint.note_added',
        ]),
      );

      // The complainant sees the response, never the findings or notes.
      const tracked = await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber: submitted.referenceNumber, trackingCode: submitted.trackingCode })
        .expect(200);
      expect(tracked.body.status).toBe('CLOSED');
      expect(tracked.body.response).toBe(
        'We looked into your report and action has been taken. Thank you.',
      );
      expect(JSON.stringify(tracked.body)).not.toContain('store keeper took');
      expect(JSON.stringify(tracked.body)).not.toContain('Visited the store');
    });

    it('needs a reason to reject, and lets officers reopen', async () => {
      const id = await caseId((await submitComplaint()).referenceNumber);
      const officer = await signIn((await createStaff('OFFICER')).email);
      const noReason = await step(officer, id, { action: 'reject' }).expect(400);
      expect(noReason.body.errors.note).toBeDefined();
      await step(officer, id, { action: 'reject', note: 'Not about the Ministry.' }).expect(200);
      await step(officer, id, { action: 'reopen', note: 'New evidence arrived.' }).expect(200);
      const c: StaffComplaintDetail = (await officer.get(`/api/staff/complaints/${id}`)).body;
      expect(c.status).toBe('REOPENED');
      expect(c.allowedActions).toContain('assign');
    });

    it('limits supervisors to their own work unit', async () => {
      const id = await caseId((await submitComplaint()).referenceNumber);
      const officer = await signIn((await createStaff('OFFICER')).email);
      const hrInvestigator = await createStaff('INVESTIGATOR', undefined, ids.humanResources);
      const financeSupervisor = await signIn(
        (await createStaff('SUPERVISOR', undefined, ids.finance)).email,
      );
      await step(officer, id, { action: 'register' }).expect(200);
      await financeSupervisor.get(`/api/staff/complaints/${id}`).expect(404);
      await step(officer, id, {
        action: 'assign',
        workUnitId: ids.humanResources,
        assigneeId: hrInvestigator.id,
      }).expect(200);
      await financeSupervisor.get(`/api/staff/complaints/${id}`).expect(404);
      await financeSupervisor
        .get('/api/staff/complaints/assignees')
        .query({ workUnitId: ids.humanResources })
        .expect(400);
    });

    it('lets auditors read cases without the reporter, and viewers only see figures', async () => {
      const { referenceNumber } = await submitComplaint({ ...confidential });
      const id = await caseId(referenceNumber);
      const auditor = await signIn((await createStaff('AUDITOR')).email);
      const c: StaffComplaintDetail = (await auditor.get(`/api/staff/complaints/${id}`).expect(200))
        .body;
      expect(c.identityHidden).toBe(true);
      expect(c.complainant).toBeNull();
      expect(JSON.stringify(c)).not.toContain('Abebe');
      expect(c.allowedActions).toEqual([]);
      await auditor
        .post(`/api/staff/complaints/${id}/notes`)
        .set(CSRF)
        .send({ body: 'x' })
        .expect(403);
      await auditor.get('/api/staff/audit').expect(200);
      await auditor.get('/api/staff/users').expect(403);

      const viewer = await signIn((await createStaff('VIEWER')).email);
      await viewer.get('/api/staff/dashboard').expect(200);
      await viewer
        .get('/api/staff/reports/summary')
        .query({ from: '2026-12-01', to: '2026-12-02' })
        .expect(200);
      await viewer.get('/api/staff/complaints').expect(403);
      await viewer.get('/api/staff/audit').expect(403);

      const investigator = await signIn(
        (await createStaff('INVESTIGATOR', undefined, ids.finance)).email,
      );
      await investigator.get('/api/staff/dashboard').expect(403);
    });

    it('requires a work unit for investigators and supervisors', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const res = await admin
        .post('/api/staff/users')
        .set(CSRF)
        .send({
          email: `inv.${randomUUID().slice(0, 8)}@moa.test`,
          fullName: 'New Investigator',
          role: 'INVESTIGATOR',
        })
        .expect(400);
      expect(res.body.errors.workUnitId).toBeDefined();
      const ok = await admin
        .post('/api/staff/users')
        .set(CSRF)
        .send({
          email: `inv.${randomUUID().slice(0, 8)}@moa.test`,
          fullName: 'New Investigator',
          role: 'INVESTIGATOR',
          workUnitId: ids.finance,
        })
        .expect(201);
      expect(ok.body.user.workUnitId).toBe(ids.finance);
    });
  });

  describe('forgot password', () => {
    it('flags the account for administrators, giving everyone the same answer', async () => {
      const officer = await createStaff('OFFICER', `Forgetful ${run}`);
      await http().post('/api/auth/forgot-password').send({ email: officer.email }).expect(403); // no CSRF header
      const known = await http()
        .post('/api/auth/forgot-password')
        .set(CSRF)
        .send({ email: `  ${officer.email.toUpperCase()} ` })
        .expect(202);
      const unknown = await http()
        .post('/api/auth/forgot-password')
        .set(CSRF)
        .send({ email: `nobody.${run}@moa.test` })
        .expect(202);
      expect(unknown.text).toBe(known.text);

      const logged = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'auth.password_reset_requested', entityId: officer.id },
      });
      expect(logged.actorType).toBe('PUBLIC');

      const admin = await signIn((await createStaff('ADMIN')).email);
      const listed = await admin
        .get('/api/staff/users')
        .query({ status: 'reset_requested', q: `forgetful ${run}` })
        .expect(200);
      const page: { items: UserListItem[]; total: number } = listed.body;
      expect(page.total).toBe(1);
      expect(page.items[0].resetRequestedAt).not.toBeNull();

      await admin.post(`/api/staff/users/${officer.id}/reset-password`).set(CSRF).expect(200);
      const after = await admin
        .get('/api/staff/users')
        .query({ status: 'reset_requested', q: `forgetful ${run}` })
        .expect(200);
      expect(after.body.total).toBe(0);
    });

    it('clears the request when the user signs in after all', async () => {
      const officer = await createStaff('OFFICER');
      await http()
        .post('/api/auth/forgot-password')
        .set(CSRF)
        .send({ email: officer.email })
        .expect(202);
      await signIn(officer.email);
      const user = await prisma.staffUser.findUniqueOrThrow({ where: { id: officer.id } });
      expect(user.resetRequestedAt).toBeNull();
    });
  });

  describe('user management', () => {
    it('searches, filters and pages the staff list', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const officers = await Promise.all(
        [1, 2, 3].map((n) => createStaff('OFFICER', `Paging ${run} ${n}`)),
      );
      await prisma.staffUser.update({
        where: { id: officers[2].id },
        data: { isActive: false },
      });

      const first = await admin
        .get('/api/staff/users')
        .query({ q: `PAGING ${run}`, pageSize: 2 })
        .expect(200);
      expect(first.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
      // Active accounts first, then by name.
      expect(first.body.items.map((u: { fullName: string }) => u.fullName)).toEqual([
        `Paging ${run} 1`,
        `Paging ${run} 2`,
      ]);

      const disabled = await admin
        .get('/api/staff/users')
        .query({ q: officers[0].email.split('@')[0], status: 'disabled' })
        .expect(200);
      expect(disabled.body.total).toBe(0);

      const byRoleAndStatus = await admin
        .get('/api/staff/users')
        .query({ q: `paging ${run}`, role: 'OFFICER', status: 'disabled' })
        .expect(200);
      expect(byRoleAndStatus.body.items.map((u: { id: string }) => u.id)).toEqual([officers[2].id]);

      const wrong = await admin.get('/api/staff/users').query({ status: 'sleeping' }).expect(400);
      expect(wrong.body.code).toBe('VALIDATION_FAILED');
    });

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
    it('finds reports by reference number, words and filters, newest first', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      const first = await submitComplaint();
      const second = await submitComplaint({
        tipTypeIds: [ids.embezzlement],
        workUnitId: ids.humanResources,
        suspectNames: `Kebede ${run}`,
      });

      const byReference = await officer
        .get('/api/staff/complaints')
        .query({ q: second.referenceNumber.toLowerCase() })
        .expect(200);
      const page: Page<StaffComplaintListItem> = byReference.body;
      expect(page.items.map((c) => c.referenceNumber)).toEqual([second.referenceNumber]);
      expect(page.items[0]).toMatchObject({
        status: 'SUBMITTED',
        channel: 'WEB',
        summary: expect.stringContaining('store keeper'),
        tipTypes: [{ id: ids.embezzlement, isSensitive: true }],
        workUnit: { id: ids.humanResources },
      });

      const byWords = await officer
        .get('/api/staff/complaints')
        .query({ q: `fertilizer ${run}`, pageSize: 100 })
        .expect(200);
      const wordsPage: Page<StaffComplaintListItem> = byWords.body;
      const refs = wordsPage.items.map((c) => c.referenceNumber);
      expect(refs.indexOf(second.referenceNumber)).toBeLessThan(
        refs.indexOf(first.referenceNumber),
      );

      const bySuspect = await officer
        .get('/api/staff/complaints')
        .query({ q: `kebede ${run}` })
        .expect(200);
      expect(bySuspect.body.items.map((c: StaffComplaintListItem) => c.referenceNumber)).toEqual([
        second.referenceNumber,
      ]);

      const filtered = await officer
        .get('/api/staff/complaints')
        .query({ tipTypeId: ids.embezzlement, workUnitId: ids.humanResources, q: run })
        .expect(200);
      expect(filtered.body.items.map((c: StaffComplaintListItem) => c.referenceNumber)).toEqual([
        second.referenceNumber,
      ]);

      await officer.get('/api/staff/complaints').query({ status: 'NOPE' }).expect(400);
      await officer.get('/api/staff/complaints').query({ pageSize: 500 }).expect(400);
    });

    it('shows the complainant to staff, audits the view, and keeps views out of the history', async () => {
      const officerUser = await createStaff('OFFICER');
      const officer = await signIn(officerUser.email);
      const submitted = await submitComplaint({
        isAnonymous: false,
        complainantName: 'Almaz Tesfaye',
        complainantPhone: '0911 22 33 44',
        estimatedLossBirr: 50000,
        suspectWorkUnitId: ids.humanResources,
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
        preferredContact: 'NONE',
        smsConsent: false,
      });
      expect(detail).toMatchObject({
        occurredOn: '2026-11-30',
        incidentStatus: 'ONGOING',
        estimatedLossBirr: '50000.00',
        suspectWorkUnit: { id: ids.humanResources },
        evidence: 'NO_EVIDENCE',
        hasWitnesses: true,
        attachments: [],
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

    it('lets staff download evidence as a file, and audits each download', async () => {
      const officerUser = await createStaff('OFFICER');
      const officer = await signIn(officerUser.email);
      const submitted = await submitComplaint({ evidence: 'HAS_EVIDENCE' }, [
        { name: 'ደረሰኝ.pdf', bytes: PDF_BYTES },
      ]);
      const { id } = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: submitted.referenceNumber },
      });
      const detail: StaffComplaintDetail = (
        await officer.get(`/api/staff/complaints/${id}`).expect(200)
      ).body;
      expect(detail.attachments).toEqual([
        {
          id: expect.any(String),
          name: 'ደረሰኝ.pdf',
          mediaType: 'application/pdf',
          sizeBytes: PDF_BYTES.length,
          sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
        },
      ]);

      const url = `/api/staff/complaints/${id}/attachments/${detail.attachments[0].id}`;
      const file = await officer.get(url).buffer(true).expect(200);
      expect(Buffer.compare(file.body, PDF_BYTES)).toBe(0);
      expect(file.headers['content-type']).toBe('application/pdf');
      expect(file.headers['content-disposition']).toMatch(/^attachment; /);
      expect(file.headers['x-content-type-options']).toBe('nosniff');

      const downloads = await prisma.auditLog.findMany({
        where: { action: 'complaint.attachment_downloaded', entityId: id },
      });
      expect(downloads).toHaveLength(1);
      expect(downloads[0].actorId).toBe(officerUser.id);

      // Another report's file id, or no session: nothing.
      await officer
        .get(`/api/staff/complaints/${randomUUID()}/attachments/${detail.attachments[0].id}`)
        .expect(404);
      await http().get(url).expect(401);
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
      expect(summary.byWorkUnit.reduce((sum, row) => sum + row.count, 0)).toBe(all);
      expect(summary.byTipType.map((row) => row.name?.en)).toContain(
        'Asking for or accepting a bribe',
      );
    });
  });

  describe('reports', () => {
    /** A day no other test files reports on, so the counts are ours alone. */
    const day = new Date(Date.UTC(1990, 0, 1) + Math.floor(Math.random() * 10_000) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const at = (hours: number) => new Date(`${day}T00:00:00+03:00`).getTime() + hours * 3_600_000;

    async function fileOn(hours: number, data: Record<string, unknown>, overrides = {}) {
      const { referenceNumber } = await submitComplaint(overrides);
      await prisma.complaint.update({
        where: { referenceNumber },
        data: { receivedAt: new Date(at(hours)), statusChangedAt: new Date(at(hours)), ...data },
      });
    }

    it('counts complaints received in the period, without personal data', async () => {
      await fileOn(1, { status: 'RESOLVED', statusChangedAt: new Date(at(1 + 48)) });
      await fileOn(2, { status: 'CLOSED', statusChangedAt: new Date(at(2 + 24)) });
      await fileOn(3, { status: 'REJECTED' });
      await fileOn(4, {}, { ...confidential });
      await fileOn(-1, {}); // the day before: left out

      const officer = await signIn((await createStaff('OFFICER')).email);
      const res = await officer
        .get('/api/staff/reports/summary')
        .query({ from: day, to: day })
        .expect(200);
      const report: ReportSummary = res.body;
      expect(report).toMatchObject({
        from: day,
        to: day,
        totals: { received: 4, open: 1, resolved: 2, rejected: 1, anonymous: 3, sensitive: 4 },
        averageDaysToClose: 1.5,
      });
      expect(JSON.stringify(report)).not.toContain('Abebe');
    });

    it('audits each CSV download', async () => {
      const officerUser = await createStaff('OFFICER');
      const officer = await signIn(officerUser.email);
      const res = await officer
        .get('/api/staff/reports/summary.csv')
        .query({ from: day, to: day })
        .expect(200);
      expect(res.get('Content-Type')).toMatch(/^text\/csv/);
      expect(res.get('Content-Disposition')).toBe(
        `attachment; filename="complaints-summary-${day}-to-${day}.csv"`,
      );
      expect(res.text.startsWith('\uFEFFMeasure,Value')).toBe(true);
      expect(res.text).toContain(`Period from,${day}`);

      const logged = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'report.downloaded', actorId: officerUser.id },
      });
      expect(logged.after).toEqual({ from: day, to: day, format: 'csv' });
    });

    it('rejects a period that ends before it starts', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      const res = await officer
        .get('/api/staff/reports/summary')
        .query({ from: '2026-12-10', to: '2026-12-01' })
        .expect(400);
      expect(res.body.errors.to).toBeDefined();
      await officer.get('/api/staff/reports/summary').query({ from: 'soon' }).expect(400);
    });
  });

  describe('audit log', () => {
    it('filters by action prefix and actor, names the actor, and pages', async () => {
      const adminUser = await createStaff('ADMIN', `Auditor ${run}`);
      const admin = await signIn(adminUser.email);
      await admin.post('/api/auth/logout').set(CSRF).expect(204);
      const again = await signIn(adminUser.email);

      const res = await again
        .get('/api/staff/audit')
        .query({ action: 'auth.', actorId: adminUser.id, pageSize: 2 })
        .expect(200);
      const page: AuditPage = res.body;
      expect(page.items.map((row) => row.action)).toEqual(['auth.login_succeeded', 'auth.logout']);
      expect(page.items[0].actor).toEqual({
        id: adminUser.id,
        name: `Auditor ${run}`,
        email: adminUser.email,
      });
      expect(page.items[0].entityLabel).toBe(adminUser.email);
      expect(page).toMatchObject({ total: 3, page: 1, pageSize: 2 });

      const next = await again
        .get('/api/staff/audit')
        .query({ action: 'auth.', actorId: adminUser.id, pageSize: 2, page: 2 })
        .expect(200);
      const nextPage: AuditPage = next.body;
      expect(nextPage.items.map((row) => row.action)).toEqual(['auth.login_succeeded']);
      expect(nextPage).toMatchObject({ total: 3, page: 2 });
    });

    it('finds entries by complaint reference number and by staff name', async () => {
      const adminUser = await createStaff('ADMIN', `Searcher ${run}`);
      const admin = await signIn(adminUser.email);
      const submitted = await submitComplaint();

      const byReference = await admin
        .get('/api/staff/audit')
        .query({ q: submitted.referenceNumber.toLowerCase() })
        .expect(200);
      const referencePage: AuditPage = byReference.body;
      expect(referencePage.items.map((row) => row.entityLabel)).toContain(
        submitted.referenceNumber,
      );
      expect(
        referencePage.items.every((row) => row.entityLabel === submitted.referenceNumber),
      ).toBe(true);

      const byName = await admin
        .get('/api/staff/audit')
        .query({ q: `searcher ${run}`, action: 'auth.login_succeeded' })
        .expect(200);
      const namePage: AuditPage = byName.body;
      expect(namePage.total).toBe(1);
      expect(namePage.items[0]?.actor?.id).toBe(adminUser.id);

      const none = await admin
        .get('/api/staff/audit')
        .query({ q: `nobody-${run}` })
        .expect(200);
      expect(none.body).toMatchObject({ items: [], total: 0 });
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
    it('adds, renames and deactivates a tip type; the public form follows', async () => {
      const admin = await signIn((await createStaff('ADMIN')).email);
      const name = `Nepotism ${run}`;

      const created = await admin
        .post('/api/staff/categories')
        .set(CSRF)
        .send({ nameEn: name, sortOrder: 99, isSensitive: true })
        .expect(201);

      const publicNames = async () => {
        const res = await http().get('/api/public/categories').expect(200);
        const categories: PublicCategory[] = res.body;
        return categories.map((c) => c.name.en);
      };
      expect(await publicNames()).toContain(name);

      await admin
        .patch(`/api/staff/categories/${created.body.id}`)
        .set(CSRF)
        .send({ nameAm: 'የዝምድና አድልዎ', isActive: false })
        .expect(200);
      expect(await publicNames()).not.toContain(name);

      const all = await admin.get('/api/staff/categories').expect(200);
      const tree: AdminCategory[] = all.body;
      const row = tree.find((c) => c.id === created.body.id);
      expect(row).toMatchObject({ isActive: false, name: { en: name, am: 'የዝምድና አድልዎ' } });

      // Counts come from the reports that name the type (earlier tests filed bribery reports).
      const bribery = tree.find((c) => c.code === 'TIP.BRIBERY');
      expect(bribery?.complaintCount).toBeGreaterThan(0);

      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'category.updated', entityId: created.body.id },
      });
      expect(audit.before).toEqual({ nameAm: null, isActive: true });
      expect(audit.after).toEqual({ nameAm: 'የዝምድና አድልዎ', isActive: false });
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

  describe('work unit settings', () => {
    it('adds, renames and deactivates a work unit; the public form follows; only admins change them', async () => {
      const officer = await signIn((await createStaff('OFFICER')).email);
      await officer.get('/api/staff/work-units').expect(200);
      await officer
        .post('/api/staff/work-units')
        .set(CSRF)
        .send({ nameEn: 'Not allowed' })
        .expect(403);

      const admin = await signIn((await createStaff('ADMIN')).email);
      const name = `Seed Quality Directorate ${run}`;
      const created = await admin
        .post('/api/staff/work-units')
        .set(CSRF)
        .send({ nameEn: name, sortOrder: 50 })
        .expect(201);
      expect(created.body.code).toBe(`SEED_QUALITY_DIRECTORATE_${run.toUpperCase()}`);

      const publicNames = async () => {
        const res = await http().get('/api/public/work-units').expect(200);
        const units: PublicWorkUnit[] = res.body;
        return units.map((unit) => unit.name.en);
      };
      expect(await publicNames()).toContain(name);

      await submitComplaint({ workUnitId: created.body.id });
      await admin
        .patch(`/api/staff/work-units/${created.body.id}`)
        .set(CSRF)
        .send({ nameAm: 'የዘር ጥራት', isActive: false })
        .expect(200);
      expect(await publicNames()).not.toContain(name);

      // Reports keep an inactive unit, but new reports cannot choose it.
      const list = await admin.get('/api/staff/work-units').expect(200);
      const units: AdminWorkUnit[] = list.body;
      expect(units.find((unit) => unit.id === created.body.id)).toMatchObject({
        isActive: false,
        reportCount: 1,
        name: { en: name, am: 'የዘር ጥራት' },
      });
      await postReport(app.getHttpServer(), tipOff(ids, { workUnitId: created.body.id })).expect(
        400,
      );

      const audit = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'work_unit.updated', entityId: created.body.id },
      });
      expect(audit.after).toEqual({ nameAm: 'የዘር ጥራት', isActive: false });
    });
  });
});
