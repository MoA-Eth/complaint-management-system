import request from 'supertest';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

/** Ids of the seeded tip types and work units the tests file reports under. */
export interface ReportIds {
  bribery: string;
  embezzlement: string;
  finance: string;
  humanResources: string;
}

export async function reportIds(prisma: PrismaService): Promise<ReportIds> {
  const category = async (code: string) =>
    (await prisma.category.findUniqueOrThrow({ where: { code } })).id;
  const unit = async (code: string) =>
    (await prisma.workUnit.findUniqueOrThrow({ where: { code } })).id;
  return {
    bribery: await category('TIP.BRIBERY'),
    embezzlement: await category('TIP.EMBEZZLEMENT'),
    finance: await unit('FINANCE_PROCUREMENT'),
    humanResources: await unit('HUMAN_RESOURCES'),
  };
}

/** A complete anonymous tip-off report; override any answer. */
export const tipOff = (ids: ReportIds, overrides: Record<string, unknown> = {}) => ({
  tipTypeIds: [ids.bribery],
  workUnitId: ids.finance,
  occurredOn: '2026-11-30',
  incidentStatus: 'ONGOING',
  description: 'The store keeper asks farmers for money before releasing fertilizer.',
  evidence: 'NO_EVIDENCE',
  hasWitnesses: true,
  reportedElsewhere: false,
  hasConflictOfInterest: false,
  isAnonymous: true,
  declaredTruthful: true,
  ...overrides,
});

export const confidential = {
  isAnonymous: false,
  complainantName: 'Abebe Kebede',
  complainantPhone: '0911 23 45 67',
};

export interface Upload {
  name: string;
  bytes: Buffer;
}

export const PDF_BYTES = Buffer.from('%PDF-1.7\n%test evidence\n');

/** Sends a report the way the web form does: multipart, answers as JSON, files beside them. */
export function postReport(
  app: Parameters<typeof request>[0],
  report: Record<string, unknown>,
  files: Upload[] = [],
) {
  let req = request(app).post('/api/public/complaints').field('report', JSON.stringify(report));
  for (const file of files) req = req.attach('files', file.bytes, file.name);
  return req;
}
