import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Prisma, type NotificationKind } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FINISHED_STATUSES, overdueWhere } from './sla.js';

/** How often open cases are checked against their target dates. */
const SWEEP_EVERY_MS = 15 * 60_000;
/** The first check runs shortly after start-up, not during it. */
const FIRST_SWEEP_AFTER_MS = 30_000;
/** Warn once this share of the time to the target date has passed (BRD section 11). */
const WARN_AT_SHARE = 0.8;

interface Due {
  id: string;
  referenceNumber: string;
  assigneeId: string | null;
  dueAt: Date | null;
}

/**
 * Escalation (BRD section 11): the case officer is warned when most of the time to a case's target
 * date has passed, and when the date passes, the case officer, team leads and senior managers
 * are told. Each warning is sent once per target date; a new target date (priority change,
 * resuming after a pause, reopening) starts over. Safe to run on several servers at once: each case
 * is claimed with a conditional update before anyone is told.
 */
@Injectable()
export class EscalationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EscalationService.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    const run = () => {
      this.sweep().catch((error: unknown) =>
        this.logger.error({ err: error }, 'Escalation check failed'),
      );
    };
    const first = setTimeout(run, FIRST_SWEEP_AFTER_MS);
    const every = setInterval(run, SWEEP_EVERY_MS);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy(): void {
    for (const timer of this.timers) clearTimeout(timer);
  }

  /** Warn about cases nearing their target date, then escalate those past it. */
  async sweep(now = new Date()): Promise<{ warned: number; escalated: number }> {
    const dueSoon = await this.prisma.$queryRaw<Due[]>`
      SELECT "id", "reference_number" AS "referenceNumber", "assignee_id" AS "assigneeId", "due_at" AS "dueAt"
      FROM "complaint"
      WHERE "due_at" > ${now}
        AND "sla_paused_at" IS NULL
        AND "sla_warned_at" IS NULL
        AND "status"::text NOT IN (${Prisma.join(FINISHED_STATUSES)})
        AND "due_at" - ${now}::timestamptz <= ("due_at" - "received_at") * ${1 - WARN_AT_SHARE}::float8`;
    let warned = 0;
    for (const complaint of dueSoon) {
      if (await this.flag(complaint, 'slaWarnedAt', 'DUE_SOON', now)) warned += 1;
    }

    const overdue = await this.prisma.complaint.findMany({
      where: { ...overdueWhere(now), escalatedAt: null },
      select: { id: true, referenceNumber: true, assigneeId: true, dueAt: true },
    });
    let escalated = 0;
    for (const complaint of overdue) {
      if (await this.flag(complaint, 'escalatedAt', 'OVERDUE', now)) escalated += 1;
    }
    if (warned + escalated > 0) this.logger.log({ warned, escalated }, 'Escalation check');
    return { warned, escalated };
  }

  private async flag(
    complaint: Due,
    field: 'slaWarnedAt' | 'escalatedAt',
    kind: NotificationKind,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.complaint.updateMany({
        where: { id: complaint.id, [field]: null },
        data: { [field]: now },
      });
      if (claimed.count === 0) return false;

      const managers = await this.notifications.caseManagers(tx);
      const recipients =
        kind === 'OVERDUE'
          ? [complaint.assigneeId, ...managers, ...(await this.notifications.seniorManagers(tx))]
          : complaint.assigneeId
            ? [complaint.assigneeId]
            : managers;
      await this.notifications.notify(tx, recipients, kind, complaint);
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: kind === 'OVERDUE' ? 'complaint.escalated' : 'complaint.due_soon',
        entityType: 'complaint',
        entityId: complaint.id,
        after: {
          at: now.toISOString(),
          dueAt: complaint.dueAt?.toISOString() ?? null,
          notified: new Set(recipients.filter(Boolean)).size,
        },
      });
      return true;
    });
  }
}
