import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
import {
  confidential,
  PDF_BYTES,
  postReport,
  reportIds,
  tipOff,
  type ReportIds,
  type Upload,
} from './reports.js';

describe('Web complaint intake and tracking (real database)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let ids: ReportIds;

  const http = () => request(app.getHttpServer());
  const report = (overrides: Record<string, unknown> = {}) => tipOff(ids, overrides);
  const send = (overrides: Record<string, unknown> = {}, files: Upload[] = []) =>
    postReport(app.getHttpServer(), report(overrides), files);

  async function submit(overrides: Record<string, unknown> = {}, files: Upload[] = []) {
    const res = await send(overrides, files).expect(201);
    const body: SubmittedComplaint = res.body;
    return body;
  }

  const rowOf = (referenceNumber: string) =>
    prisma.complaint.findUniqueOrThrow({
      where: { referenceNumber },
      include: { tipTypes: true, attachments: true },
    });

  const storedPath = (storageKey: string) =>
    join(resolve(process.env.UPLOAD_DIR ?? 'uploads'), storageKey);

  const sequenceOf = (reference: string) => Number(reference.split('-')[2]);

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

  describe('GET /api/public/categories and /api/public/work-units', () => {
    it('lists the tip types from the form, in display order', async () => {
      const res = await http().get('/api/public/categories').expect(200);
      const categories: PublicCategory[] = res.body;
      expect(categories.map((c) => c.code).slice(0, 7)).toEqual([
        'TIP.EMBEZZLEMENT',
        'TIP.BRIBERY',
        'TIP.ABUSE_OF_POWER',
        'TIP.UNDUE_DELAY',
        'TIP.CONFLICT_OF_INTEREST',
        'TIP.PROCUREMENT_FRAUD',
        'TIP.DOCUMENT_FRAUD',
      ]);
      expect(categories[1]).toMatchObject({
        name: { en: 'Asking for or accepting a bribe', am: 'ጉቦ መጠየቅ ወይም መቀበል' },
        children: [],
      });
      expect(res.headers['cache-control']).toBe('public, max-age=300');
    });

    it('lists active work units, with "Not sure" last', async () => {
      const res = await http().get('/api/public/work-units').expect(200);
      const units: { code: string }[] = res.body;
      const codes = units.map((unit) => unit.code);
      expect(codes).toContain('FINANCE_PROCUREMENT');
      expect(codes).not.toContain('NOT_RECORDED');
      expect(codes.at(-1)).toBe('NOT_SURE');
    });
  });

  describe('POST /api/public/complaints', () => {
    it('registers an anonymous report with a reference number and tracking code', async () => {
      const body = await submit({ tipTypeIds: [ids.bribery, ids.embezzlement] });
      expect(body.referenceNumber).toMatch(/^CMP-\d{4}-\d{8}$/);
      expect(body.trackingCode).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);

      const row = await rowOf(body.referenceNumber);
      expect(row).toMatchObject({
        channel: 'WEB',
        status: 'SUBMITTED',
        workUnitId: ids.finance,
        incidentStatus: 'ONGOING',
        evidence: 'NO_EVIDENCE',
        hasWitnesses: true,
        isAnonymous: true,
        complainantName: null,
        complainantPhone: null,
        preferredContact: 'NONE',
        declaredTruthful: true,
      });
      expect(row.occurredOn?.toISOString()).toBe('2026-11-30T00:00:00.000Z');
      expect(row.tipTypes.map((t) => t.categoryId).sort()).toEqual(
        [ids.bribery, ids.embezzlement].sort(),
      );
      expect(row.trackingCodeHash).toMatch(/^scrypt\$/);
      expect(row.trackingCodeHash).not.toContain(body.trackingCode.replaceAll('-', ''));
    });

    it('writes an audit entry without personal data in the same transaction (BR-07)', async () => {
      const body = await submit({ ...confidential, suspectNames: 'Kebede Alemu' });
      const row = await rowOf(body.referenceNumber);
      const audit = await prisma.auditLog.findMany({
        where: { entityType: 'complaint', entityId: row.id },
      });
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        actorType: 'PUBLIC',
        action: 'complaint.submitted',
        after: expect.objectContaining({
          referenceNumber: body.referenceNumber,
          tipTypes: ['TIP.BRIBERY'],
          workUnit: 'FINANCE_PROCUREMENT',
          sensitive: true,
          isAnonymous: false,
          attachments: [],
        }),
      });
      expect(audit[0]?.ipAddress).toBeTruthy();
      expect(audit[0]?.requestId).toBeTruthy();
      const logged = JSON.stringify(audit[0]?.after);
      for (const personal of ['Abebe', '911234567', 'Kebede Alemu', 'store keeper']) {
        expect(logged).not.toContain(personal);
      }
    });

    it('stores a confidential reporter with name and phone; email is optional', async () => {
      const body = await submit({ ...confidential, complainantEmail: 'abebe@example.com' });
      expect(await rowOf(body.referenceNumber)).toMatchObject({
        isAnonymous: false,
        complainantName: 'Abebe Kebede',
        complainantPhone: '+251911234567',
        complainantEmail: 'abebe@example.com',
        preferredContact: 'NONE',
        smsConsent: false,
      });
      await submit(confidential);
    });

    it('never stores identity for an anonymous report, even if sent (BR-09)', async () => {
      const body = await submit({ ...confidential, isAnonymous: true });
      expect(await rowOf(body.referenceNumber)).toMatchObject({
        complainantName: null,
        complainantPhone: null,
        complainantEmail: null,
      });
    });

    it('accepts "Other" alone, and stores the loss, harm and earlier report', async () => {
      const body = await submit({
        tipTypeIds: [],
        otherTipType: 'Selling donated seed',
        suspectWorkUnitId: ids.humanResources,
        estimatedLossBirr: '1,250,000.50 ብር',
        harmToPeople: true,
        reportedElsewhere: true,
        reportedElsewhereTo: 'Federal Ethics and Anti-Corruption Commission',
        incidentStatus: 'COMPLETED',
        occurredOn: '',
      });
      const row = await rowOf(body.referenceNumber);
      expect(row).toMatchObject({
        otherTipType: 'Selling donated seed',
        suspectWorkUnitId: ids.humanResources,
        harmToPeople: true,
        harmToInstitution: false,
        reportedElsewhereTo: 'Federal Ethics and Anti-Corruption Commission',
        occurredOn: null,
        tipTypes: [],
      });
      expect(row.estimatedLossBirr?.toFixed(2)).toBe('1250000.50');
    });

    it('needs a complaint type and department, and list answers that exist and are active', async () => {
      // A tip may leave its type out; a complaint must say what it is about and where.
      await send({ tipTypeIds: [] }).expect(201);
      const none = await send({
        ...confidential,
        kind: 'COMPLAINT',
        tipTypeIds: [],
        workUnitId: undefined,
      }).expect(400);
      expect(Object.keys(none.body.errors).sort()).toEqual(['tipTypeIds', 'workUnitId']);

      const retired = await prisma.category.findUniqueOrThrow({
        where: { code: 'SERVICE_DELIVERY.DELAY' },
      });
      const notRecorded = await prisma.workUnit.findUniqueOrThrow({
        where: { code: 'NOT_RECORDED' },
      });
      const res = await send({
        tipTypeIds: [retired.id],
        workUnitId: notRecorded.id,
        suspectWorkUnitId: '0193f5a2-7c4e-7000-8000-000000000000',
      }).expect(400);
      expect(res.body).toMatchObject({ code: 'VALIDATION_FAILED' });
      expect(Object.keys(res.body.errors).sort()).toEqual([
        'suspectWorkUnitId',
        'tipTypeIds',
        'workUnitId',
      ]);
    });

    it('refuses a date in the future', async () => {
      const res = await send({ occurredOn: '2999-01-01' }).expect(400);
      expect(res.body.errors).toEqual({
        occurredOn: ['The date it happened cannot be in the future'],
      });
    });

    it('returns every invalid field with a message, and rejects unknown fields', async () => {
      const res = await postReport(app.getHttpServer(), {
        description: '',
        isAnonymous: false,
        priority: 'CRITICAL',
      }).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(Object.keys(res.body.errors)).toEqual(
        expect.arrayContaining([
          'priority',
          'description',
          'declaredTruthful',
          'complainantName',
          'complainantPhone',
        ]),
      );
    });

    it('explains a request without readable answers', async () => {
      const missing = await http().post('/api/public/complaints').field('x', '1').expect(400);
      expect(Object.keys(missing.body.errors)).toEqual(['report']);
      const broken = await http()
        .post('/api/public/complaints')
        .field('report', '{not json')
        .expect(400);
      expect(broken.body.errors).toEqual({ report: ['The form answers could not be read'] });
    });

    it('gives concurrent submissions unique, consecutive reference numbers (FR-003)', async () => {
      const results = await Promise.all(Array.from({ length: 25 }, () => submit()));
      const sequences = results.map((r) => sequenceOf(r.referenceNumber)).sort((a, b) => a - b);
      expect(new Set(sequences).size).toBe(25);
      expect(sequences.at(-1)! - sequences[0]).toBe(24);
    });

    it('rolls back the report, its number and its files if the audit entry cannot be written', async () => {
      const before = sequenceOf((await submit()).referenceNumber);
      const count = await prisma.complaint.count();
      const files = await prisma.complaintAttachment.count();

      const audit = app.get(AuditService);
      const spy = vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit unavailable'));
      await send({ evidence: 'HAS_EVIDENCE' }, [{ name: 'receipt.pdf', bytes: PDF_BYTES }]).expect(
        500,
      );
      spy.mockRestore();

      expect(await prisma.complaint.count()).toBe(count);
      expect(await prisma.complaintAttachment.count()).toBe(files);
      expect(sequenceOf((await submit()).referenceNumber)).toBe(before + 1);
    });
  });

  describe('evidence files', () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(64),
    ]);

    it('stores files privately under random names, with their checksum', async () => {
      const body = await submit({ evidence: 'HAS_EVIDENCE', evidenceNote: 'Receipts' }, [
        { name: 'ደረሰኝ.pdf', bytes: PDF_BYTES },
        { name: 'photo.png', bytes: png },
      ]);
      const row = await rowOf(body.referenceNumber);
      expect(row.attachments).toHaveLength(2);
      const pdf = row.attachments.find((file) => file.mediaType === 'application/pdf');
      expect(pdf).toMatchObject({ originalName: 'ደረሰኝ.pdf', sizeBytes: PDF_BYTES.length });
      expect(pdf?.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(pdf?.storageKey).toMatch(/^evidence\/\d{4}\/[0-9a-f-]{36}$/);
      expect(existsSync(storedPath(pdf!.storageKey))).toBe(true);
    });

    it('judges files by their content, and refuses files without evidence', async () => {
      const fake = await send({ evidence: 'HAS_EVIDENCE' }, [
        { name: 'invoice.pdf', bytes: Buffer.from('<html>not a pdf</html>') },
      ]).expect(400);
      expect(fake.body.errors.files).toEqual([
        'invoice.pdf is empty or not one of these types: PDF, JPG, PNG, Word (.docx)',
      ]);

      const unexpected = await send({ evidence: 'NO_EVIDENCE' }, [
        { name: 'receipt.pdf', bytes: PDF_BYTES },
      ]).expect(400);
      expect(Object.keys(unexpected.body.errors)).toEqual(['files']);
    });

    it('refuses more than 5 files', async () => {
      const six = Array.from({ length: 6 }, (_, i) => ({ name: `${i}.pdf`, bytes: PDF_BYTES }));
      await send({ evidence: 'HAS_EVIDENCE' }, six).expect(400);
    });

    it('refuses a file over 10 MB', async () => {
      const big = Buffer.concat([PDF_BYTES, Buffer.alloc(10 * 1024 * 1024)]);
      const res = await send({ evidence: 'HAS_EVIDENCE' }, [
        { name: 'big.pdf', bytes: big },
      ]).expect(400);
      expect(res.body.errors.files).toEqual(['big.pdf is larger than 10 MB']);
    });
  });

  describe('POST /api/public/complaints/track', () => {
    /** Same first 4 characters (so it is checked against that report), different secret part. */
    const wrongFor = (code: string) => `${code.slice(0, 4)}-AAAA-AAAA`;

    it('shows the public view of a complaint', async () => {
      const { referenceNumber, trackingCode } = await submit(confidential);
      const res = await http()
        .post('/api/public/complaints/track')
        .send({ trackingCode: trackingCode.toLowerCase() })
        .expect(200);

      expect(res.body).toEqual({
        referenceNumber,
        status: 'SUBMITTED',
        submittedAt: expect.any(String),
        lastUpdatedAt: expect.any(String),
        tipTypes: [{ en: 'Asking for or accepting a bribe', am: 'ጉቦ መጠየቅ ወይም መቀበል' }],
        otherTipType: null,
        workUnit: { en: expect.any(String), am: expect.any(String) },
        response: null,
        infoRequest: null,
        canGiveFeedback: false,
        feedback: null,
        canAppeal: false,
        appealBy: null,
        appeal: null,
      });
    });

    it('gives the same answer for a wrong code and a code that matches no report', async () => {
      const { trackingCode } = await submit();
      const wrongCode = await http()
        .post('/api/public/complaints/track')
        .send({ trackingCode: wrongFor(trackingCode) })
        .expect(404);
      const unknown = await http()
        .post('/api/public/complaints/track')
        .send({ trackingCode: '2222-2222-2222' })
        .expect(404);
      expect(wrongCode.body).toEqual(unknown.body);
      expect(wrongCode.body.code).toBe('COMPLAINT_NOT_FOUND');
    });

    it('pauses tracking after repeated wrong codes, even for the right code, and audits it', async () => {
      const { referenceNumber, trackingCode } = await submit();
      for (let i = 0; i < MAX_TRACKING_ATTEMPTS; i++) {
        await http()
          .post('/api/public/complaints/track')
          .send({ trackingCode: wrongFor(trackingCode) })
          .expect(404);
      }
      const locked = await http()
        .post('/api/public/complaints/track')
        .send({ trackingCode })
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
          .send({ trackingCode: wrongFor(trackingCode) })
          .expect(404);
      }
      await http().post('/api/public/complaints/track').send({ trackingCode }).expect(200);
      const row = await prisma.complaint.findUniqueOrThrow({ where: { referenceNumber } });
      expect(row.trackingFailedAttempts).toBe(0);
    });

    it('rejects a malformed tracking code before touching the database', async () => {
      const res = await http()
        .post('/api/public/complaints/track')
        .send({ trackingCode: 'AAAA-AAAA' })
        .expect(400);
      expect(Object.keys(res.body.errors)).toEqual(['trackingCode']);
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

    const direct = (data: Record<string, unknown>) =>
      prisma.complaint.create({
        data: {
          referenceNumber: `CMP-1999-${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`,
          channel: 'WEB',
          workUnitId: ids.finance,
          incidentStatus: 'ONGOING',
          description: 'Written without going through the API.',
          evidence: 'NO_EVIDENCE',
          hasWitnesses: false,
          reportedElsewhere: false,
          hasConflictOfInterest: false,
          declaredTruthful: true,
          isAnonymous: true,
          trackingCodeHash: 'scrypt$x',
          ...data,
        },
      });

    it('refuses an anonymous report that carries identity, even written directly (BR-09)', async () => {
      await expect(direct({ complainantName: 'Someone' })).rejects.toThrow(
        /complaint_anonymous_has_no_identity/,
      );
    });

    it('refuses a confidential report without name and phone, even written directly', async () => {
      await expect(direct({ isAnonymous: false, complainantName: 'Someone' })).rejects.toThrow(
        /complaint_confidential_has_name_and_phone/,
      );
    });
  });
});
