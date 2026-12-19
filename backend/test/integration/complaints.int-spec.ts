import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { AuditService } from '../../src/audit/audit.service.js';
import type { PublicCategory } from '../../src/categories/categories.service.js';
import { MAX_TRACKING_ATTEMPTS } from '../../src/complaints/complaints.service.js';
import type { SubmittedComplaint } from '../../src/complaints/dto/complaint-views.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

describe('Web complaint intake and tracking (real database)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let leafId: string; // SERVICE_DELIVERY.DELAY
  let parentId: string; // SERVICE_DELIVERY (has subcategories)
  let standaloneId: string; // OTHER (no subcategories)

  const http = () => request(app.getHttpServer());

  const complaint = (overrides: Record<string, unknown> = {}) => ({
    categoryId: leafId,
    subject: 'Seed delivery delayed',
    description: 'The improved seed we paid for in March has still not been delivered.',
    region: 'OROMIA',
    locationDetail: 'Adama, Kebele 04',
    isAnonymous: true,
    ...overrides,
  });

  const identified = {
    isAnonymous: false,
    complainantName: 'Abebe Kebede',
    preferredContact: 'SMS',
    complainantPhone: '0911 23 45 67',
    smsConsent: true,
  };

  async function submit(overrides: Record<string, unknown> = {}) {
    const res = await http().post('/api/public/complaints').send(complaint(overrides)).expect(201);
    const body: SubmittedComplaint = res.body;
    return body;
  }

  const sequenceOf = (reference: string) => Number(reference.split('-')[2]);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const byCode = async (code: string) =>
      (await prisma.category.findUniqueOrThrow({ where: { code } })).id;
    leafId = await byCode('SERVICE_DELIVERY.DELAY');
    parentId = await byCode('SERVICE_DELIVERY');
    standaloneId = await byCode('OTHER');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/public/categories', () => {
    it('lists active categories with their subcategories, in display order', async () => {
      const res = await http().get('/api/public/categories').expect(200);
      const categories: PublicCategory[] = res.body;
      const codes = categories.map((c) => c.code);
      expect(codes).toEqual([
        'SERVICE_DELIVERY',
        'STAFF_CONDUCT',
        'FINANCIAL',
        'SYSTEM',
        'PROCUREMENT',
        'FRAUD_CORRUPTION',
        'OTHER',
      ]);
      expect(res.body[0]).toMatchObject({
        name: { en: 'Service delivery', am: null },
        children: expect.arrayContaining([
          expect.objectContaining({ code: 'SERVICE_DELIVERY.DELAY', children: [] }),
        ]),
      });
      expect(res.headers['cache-control']).toBe('public, max-age=300');
    });
  });

  describe('POST /api/public/complaints', () => {
    it('registers an anonymous complaint with a reference number and tracking code', async () => {
      const body = await submit();
      expect(body.referenceNumber).toMatch(/^CMP-\d{4}-\d{8}$/);
      expect(body.trackingCode).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);

      const row = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: body.referenceNumber },
      });
      expect(row).toMatchObject({
        channel: 'WEB',
        status: 'SUBMITTED',
        isAnonymous: true,
        complainantName: null,
        complainantPhone: null,
        preferredContact: 'NONE',
        region: 'OROMIA',
      });
      expect(row.trackingCodeHash).toMatch(/^scrypt\$/);
      expect(row.trackingCodeHash).not.toContain(body.trackingCode.replace('-', ''));
    });

    it('writes an audit entry without personal data in the same transaction (BR-07)', async () => {
      const body = await submit(identified);
      const row = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: body.referenceNumber },
      });
      const audit = await prisma.auditLog.findMany({
        where: { entityType: 'complaint', entityId: row.id },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        actorType: 'PUBLIC',
        action: 'complaint.submitted',
        after: expect.objectContaining({
          referenceNumber: body.referenceNumber,
          categoryCode: 'SERVICE_DELIVERY.DELAY',
          isAnonymous: false,
          preferredContact: 'SMS',
        }),
      });
      expect(audit[0]?.ipAddress).toBeTruthy();
      expect(audit[0]?.requestId).toBeTruthy();
      const logged = JSON.stringify(audit[0]?.after);
      for (const personal of ['Abebe', '911234567', 'Seed delivery', 'improved seed']) {
        expect(logged).not.toContain(personal);
      }
    });

    it('stores an identified complainant with the phone number in E.164 form', async () => {
      const body = await submit(identified);
      const row = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: body.referenceNumber },
      });
      expect(row).toMatchObject({
        isAnonymous: false,
        complainantName: 'Abebe Kebede',
        complainantPhone: '+251911234567',
        preferredContact: 'SMS',
        smsConsent: true,
      });
    });

    it('never stores identity for an anonymous complaint, even if sent (BR-09)', async () => {
      const body = await submit({ ...identified, isAnonymous: true });
      const row = await prisma.complaint.findUniqueOrThrow({
        where: { referenceNumber: body.referenceNumber },
      });
      expect(row).toMatchObject({
        complainantName: null,
        complainantPhone: null,
        preferredContact: 'NONE',
        smsConsent: false,
      });
    });

    it('accepts a category that has no subcategories', async () => {
      await submit({ categoryId: standaloneId });
    });

    it('rejects a category that has subcategories, or does not exist', async () => {
      for (const categoryId of [parentId, '0193f5a2-7c4e-7000-8000-000000000000']) {
        const res = await http()
          .post('/api/public/complaints')
          .send(complaint({ categoryId }))
          .expect(400);
        expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
        expect(Object.keys(res.body.errors)).toEqual(['categoryId']);
      }
    });

    it('returns every invalid field with a message, and rejects unknown fields', async () => {
      const res = await http()
        .post('/api/public/complaints')
        .send({ subject: 'Hi', isAnonymous: false, priority: 'CRITICAL' })
        .expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(Object.keys(res.body.errors)).toEqual(
        expect.arrayContaining([
          'priority',
          'categoryId',
          'subject',
          'description',
          'region',
          'complainantName',
          'preferredContact',
        ]),
      );
    });

    it('gives concurrent submissions unique, consecutive reference numbers (FR-003)', async () => {
      const results = await Promise.all(Array.from({ length: 25 }, () => submit()));
      const sequences = results.map((r) => sequenceOf(r.referenceNumber)).sort((a, b) => a - b);
      expect(new Set(sequences).size).toBe(25);
      expect(sequences.at(-1)! - sequences[0]).toBe(24);
    });

    it('rolls back the complaint and its number if the audit entry cannot be written', async () => {
      const before = sequenceOf((await submit()).referenceNumber);
      const count = await prisma.complaint.count();

      const audit = app.get(AuditService);
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit unavailable'));
      await http().post('/api/public/complaints').send(complaint()).expect(500);
      spy.mockRestore();

      expect(await prisma.complaint.count()).toBe(count);
      expect(sequenceOf((await submit()).referenceNumber)).toBe(before + 1);
    });
  });

  describe('POST /api/public/complaints/track', () => {
    it('shows the public view of a complaint', async () => {
      const { referenceNumber, trackingCode } = await submit(identified);
      const res = await http()
        .post('/api/public/complaints/track')
        .send({
          referenceNumber: referenceNumber.toLowerCase(),
          trackingCode: trackingCode.toLowerCase(),
        })
        .expect(200);

      expect(res.body).toEqual({
        referenceNumber,
        status: 'SUBMITTED',
        submittedAt: expect.any(String),
        lastUpdatedAt: expect.any(String),
        subject: 'Seed delivery delayed',
        category: { en: 'Service delivery', am: null },
        subcategory: { en: 'Service was delayed', am: null },
        expectedResolutionAt: null,
        response: null,
      });
    });

    it('gives the same answer for a wrong code and an unknown reference', async () => {
      const { referenceNumber } = await submit();
      const wrongCode = await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber, trackingCode: 'AAAA-AAAA' })
        .expect(404);
      const unknown = await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber: 'CMP-1999-00000001', trackingCode: 'AAAA-AAAA' })
        .expect(404);
      expect(wrongCode.body).toEqual(unknown.body);
      expect(wrongCode.body.code).toBe('COMPLAINT_NOT_FOUND');
    });

    it('pauses tracking after repeated wrong codes, even for the right code, and audits it', async () => {
      const { referenceNumber, trackingCode } = await submit();
      for (let i = 0; i < MAX_TRACKING_ATTEMPTS; i++) {
        await http()
          .post('/api/public/complaints/track')
          .send({ referenceNumber, trackingCode: 'AAAA-AAAA' })
          .expect(404);
      }
      const locked = await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber, trackingCode })
        .expect(429);
      expect(locked.body).toMatchObject({ code: 'TRACKING_LOCKED', retryAt: expect.any(String) });

      const row = await prisma.complaint.findUniqueOrThrow({ where: { referenceNumber } });
      const entries = await prisma.auditLog.findMany({
        where: { entityId: row.id, action: 'complaint.tracking_locked' },
      });
      expect(entries).toHaveLength(1);
    });

    it('resets the wrong-code count after a successful lookup', async () => {
      const { referenceNumber, trackingCode } = await submit();
      for (let i = 0; i < MAX_TRACKING_ATTEMPTS - 1; i++) {
        await http()
          .post('/api/public/complaints/track')
          .send({ referenceNumber, trackingCode: 'AAAA-AAAA' })
          .expect(404);
      }
      await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber, trackingCode })
        .expect(200);
      const row = await prisma.complaint.findUniqueOrThrow({ where: { referenceNumber } });
      expect(row.trackingFailedAttempts).toBe(0);
    });

    it('rejects a malformed reference number before touching the database', async () => {
      const res = await http()
        .post('/api/public/complaints/track')
        .send({ referenceNumber: '1256', trackingCode: 'AAAA-AAAA' })
        .expect(400);
      expect(Object.keys(res.body.errors)).toEqual(['referenceNumber']);
    });
  });

  describe('database safeguards', () => {
    it('refuses to change or delete audit entries, for any database user (BR-07)', async () => {
      const entry = await prisma.auditLog.findFirstOrThrow();
      await expect(
        prisma.auditLog.update({ where: { id: entry.id }, data: { action: 'tampered' } }),
      ).rejects.toThrow(/append-only/);
      await expect(prisma.auditLog.delete({ where: { id: entry.id } })).rejects.toThrow(
        /append-only/,
      );
      await expect(prisma.$executeRawUnsafe('TRUNCATE "audit_log"')).rejects.toThrow(/append-only/);
    });

    it('refuses an anonymous complaint that carries identity, even written directly (BR-09)', async () => {
      await expect(
        prisma.complaint.create({
          data: {
            referenceNumber: 'CMP-1999-99999999',
            channel: 'WEB',
            categoryId: leafId,
            subject: 'Direct insert',
            description: 'Written without going through the API.',
            region: 'AFAR',
            isAnonymous: true,
            complainantName: 'Someone',
            trackingCodeHash: 'scrypt$x',
          },
        }),
      ).rejects.toThrow(/complaint_anonymous_has_no_identity/);
    });
  });
});
