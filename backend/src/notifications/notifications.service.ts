import { Injectable } from '@nestjs/common';
import type { Notification, NotificationKind, Prisma } from '../../generated/prisma/index.js';
import type { StaffPrincipal } from '../auth/auth.decorators.js';
import { SENIOR_MANAGERS } from '../auth/permissions.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface StaffNotification {
  id: string;
  kind: NotificationKind;
  complaintId: string;
  referenceNumber: string;
  createdAt: string;
  read: boolean;
}

export interface NotificationList {
  items: StaffNotification[];
  unread: number;
}

const view = (row: Notification): StaffNotification => ({
  id: row.id,
  kind: row.kind,
  complaintId: row.complaintId,
  referenceNumber: row.referenceNumber,
  createdAt: row.createdAt.toISOString(),
  read: row.readAt !== null,
});

/** How many recent notifications the bell shows. */
const SHOWN = 30;

export function mergeSubmissionRecipients(
  leaders: readonly string[],
  officers: readonly { id: string }[],
): string[] {
  return [...new Set([...leaders, ...officers.map((officer) => officer.id)])];
}

type Tx = Prisma.TransactionClient;

/**
 * In-system notifications (BRD section 12). Written in the same transaction as the change they
 * announce, so a rolled-back step announces nothing. Nobody is told about their own action.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Tell these people about a case. Duplicates and the person acting are left out. */
  async notify(
    tx: Tx,
    recipients: (string | null | undefined)[],
    kind: NotificationKind,
    complaint: { id: string; referenceNumber: string },
    actorId?: string,
  ): Promise<void> {
    const ids = [...new Set(recipients)].filter(
      (id): id is string => typeof id === 'string' && id !== actorId,
    );
    if (ids.length === 0) return;
    await tx.notification.createMany({
      data: ids.map((recipientId) => ({
        recipientId,
        kind,
        complaintId: complaint.id,
        referenceNumber: complaint.referenceNumber,
      })),
    });
  }

  /** Active team leads, who register, assign and resolve; administrators if there are none. */
  async caseManagers(tx: Tx): Promise<string[]> {
    const teamLeads = await tx.staffUser.findMany({
      where: { role: 'TEAM_LEAD', isActive: true },
      select: { id: true },
    });
    if (teamLeads.length > 0) return teamLeads.map((user) => user.id);
    const admins = await tx.staffUser.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: { id: true },
    });
    return admins.map((user) => user.id);
  }

  /** Active senior managers, who make the final decision. */
  async seniorManagers(tx: Tx): Promise<string[]> {
    const users = await tx.staffUser.findMany({
      where: { role: { in: SENIOR_MANAGERS }, isActive: true },
      select: { id: true },
    });
    return users.map((user) => user.id);
  }

  /** Team leads and senior managers, who follow every case from submission and assignment. */
  async leaders(tx: Tx): Promise<string[]> {
    return [...(await this.caseManagers(tx)), ...(await this.seniorManagers(tx))];
  }

  /** Existing leaders plus active case officers, who need to know when a report arrives. */
  async submissionRecipients(tx: Tx): Promise<string[]> {
    const [leaders, officers] = await Promise.all([
      this.leaders(tx),
      tx.staffUser.findMany({
        where: { role: 'CASE_OFFICER', isActive: true },
        select: { id: true },
      }),
    ]);
    return mergeSubmissionRecipients(leaders, officers);
  }

  /** This person's notifications newer than the given one (or time), oldest first. */
  async since(recipientId: string, after: Date): Promise<StaffNotification[]> {
    const rows = await this.prisma.notification.findMany({
      where: { recipientId, createdAt: { gt: after } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: SHOWN,
    });
    return rows.map(view);
  }

  async list(actor: StaffPrincipal): Promise<NotificationList> {
    const [rows, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where: { recipientId: actor.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: SHOWN,
      }),
      this.prisma.notification.count({ where: { recipientId: actor.id, readAt: null } }),
    ]);
    return {
      items: rows.map(view),
      unread,
    };
  }

  /** Mark some (or, without ids, all) of your notifications as read. */
  async markRead(actor: StaffPrincipal, ids?: string[]): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { recipientId: actor.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
      data: { readAt: new Date() },
    });
  }
}
