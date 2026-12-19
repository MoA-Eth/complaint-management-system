import { Injectable } from '@nestjs/common';
import type { AuditActorType, Prisma } from '../../generated/prisma/index.js';
import type { RequestMeta } from '../common/request-meta.js';

export interface AuditEntry {
  actorType: AuditActorType;
  actorId?: string | null;
  /** Dotted action name, e.g. "complaint.submitted". */
  action: string;
  entityType: string;
  entityId: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  meta?: RequestMeta;
}

/**
 * Writes the audit trail (BR-07). Always pass the transaction client of the change being audited,
 * so the change and its audit row are committed or rolled back together.
 * Never put personal data (names, phone numbers, free text) in before/after.
 */
@Injectable()
export class AuditService {
  async record(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void> {
    await tx.auditLog.create({
      data: {
        actorType: entry.actorType,
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: entry.before,
        after: entry.after,
        ipAddress: entry.meta?.ipAddress ?? null,
        userAgent: entry.meta?.userAgent ?? null,
        requestId: entry.meta?.requestId ?? null,
      },
    });
  }
}
