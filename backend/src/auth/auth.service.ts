import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StaffPermission, StaffUser } from '../../generated/prisma/index.js';
import { AuditService } from '../audit/audit.service.js';
import type { RequestMeta } from '../common/request-meta.js';
import { validationFailed } from '../common/validation.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { StaffPrincipal } from './auth.decorators.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import { RolePermissionsService } from './role-permissions.service.js';
import { DUMMY_PASSWORD_HASH, hashPassword, passwordProblems, verifyPassword } from './password.js';
import { generateSessionToken, hashSessionToken } from './session-token.js';

/**
 * Default wrong passwords allowed before an account is locked, and for how long (BRD section 14:
 * account lockout). Set LOGIN_MAX_ATTEMPTS and LOGIN_LOCK_MINUTES to change them.
 */
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_MINUTES = 15;

/** lastSeenAt is written at most this often, not on every request. */
const TOUCH_INTERVAL_MS = 60_000;
/** Sessions that never time out (SESSION_NO_EXPIRY_EMAILS) last this long from their last use. */
const NO_EXPIRY_MS = 365 * 24 * 3_600_000;
/** Such a session is pushed ahead again once it has less than this left. */
const NO_EXPIRY_RENEW_MS = 30 * 24 * 3_600_000;

export interface StaffUserView {
  id: string;
  email: string;
  fullName: string;
  role: StaffUser['role'];
  permissions: StaffPermission[];
  workUnitId: string | null;
  mustChangePassword: boolean;
}

export interface SignedIn {
  token: string;
  expiresAt: Date;
  user: StaffUserView;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const toView = (user: StaffUser, permissions: StaffPermission[]): StaffUserView => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role,
  permissions,
  workUnitId: user.workUnitId,
  mustChangePassword: user.mustChangePassword,
});

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly idleMs: number;
  private readonly maxMs: number;
  private readonly noExpiry: Set<string>;
  private readonly maxAttempts: number;
  private readonly lockMs: number;
  /** Shortest password allowed; the web app shows it in the password hint. */
  readonly passwordMinLength: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: RolePermissionsService,
    config: ConfigService<Env, true>,
  ) {
    this.idleMs = config.get('SESSION_IDLE_MINUTES') * 60_000;
    this.maxMs = config.get('SESSION_MAX_HOURS') * 3_600_000;
    this.noExpiry = new Set(config.get('SESSION_NO_EXPIRY_EMAILS'));
    this.maxAttempts = config.get('LOGIN_MAX_ATTEMPTS');
    this.lockMs = config.get('LOGIN_LOCK_MINUTES') * 60_000;
    this.passwordMinLength = config.get('PASSWORD_MIN_LENGTH');
  }

  /**
   * "Forgot password": flags an active account so administrators can reset it. The caller always
   * gets the same answer, so this does not reveal which email addresses have accounts. Unknown
   * addresses are not recorded (they may be someone's personal address mistyped).
   */
  async requestPasswordReset(rawEmail: string, meta: RequestMeta): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const user = await this.prisma.staffUser.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });
    if (!user?.isActive) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.staffUser.update({ where: { id: user.id }, data: { resetRequestedAt: new Date() } });
      await this.audit.record(tx, {
        actorType: 'PUBLIC',
        action: 'auth.password_reset_requested',
        entityType: 'staff_user',
        entityId: user.id,
        meta,
      });
    });
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<SignedIn> {
    const email = normalizeEmail(dto.email);
    const user = await this.prisma.staffUser.findUnique({ where: { email } });
    const now = new Date();

    if (!user) {
      await verifyPassword(dto.password, DUMMY_PASSWORD_HASH);
      await this.audit.record(this.prisma, {
        actorType: 'PUBLIC',
        action: 'auth.login_failed',
        entityType: 'staff_user',
        entityId: 'unknown',
        after: { reason: 'unknown_email' },
        meta,
      });
      throw invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil > now) throw accountLocked(user.lockedUntil);

    const passwordOk = await verifyPassword(dto.password, user.passwordHash);
    if (!passwordOk) {
      await this.recordWrongPassword(user, now, meta);
      throw invalidCredentials();
    }
    if (!user.isActive) {
      await this.audit.record(this.prisma, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'auth.login_failed',
        entityType: 'staff_user',
        entityId: user.id,
        after: { reason: 'inactive' },
        meta,
      });
      // Same answer as a wrong password: do not reveal which accounts exist or are disabled.
      throw invalidCredentials();
    }

    const token = generateSessionToken();
    const expiresAt = new Date(
      now.getTime() + (this.noExpiry.has(user.email.toLowerCase()) ? NO_EXPIRY_MS : this.maxMs),
    );
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.staffSession.deleteMany({ where: { userId: user.id, expiresAt: { lte: now } } });
      await tx.staffSession.create({
        data: {
          id: hashSessionToken(token),
          userId: user.id,
          createdAt: now,
          lastSeenAt: now,
          expiresAt,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      const signedIn = await tx.staffUser.update({
        where: { id: user.id },
        // Signing in means they no longer need the new password they asked for.
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: now,
          resetRequestedAt: null,
        },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'auth.login_succeeded',
        entityType: 'staff_user',
        entityId: user.id,
        meta,
      });
      return signedIn;
    });

    return {
      token,
      expiresAt,
      user: toView(updated, await this.permissions.forRole(updated.role)),
    };
  }

  /**
   * The staff member a session token belongs to, or null when the token is unknown, expired,
   * idle for too long, or the account was disabled. Ended sessions are deleted. With touch off
   * (background requests), the check does not count as activity.
   */
  async resolveSession(token: string, touch = true): Promise<StaffPrincipal | null> {
    const id = hashSessionToken(token);
    const session = await this.prisma.staffSession.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!session) return null;

    const now = Date.now();
    const neverExpires = this.noExpiry.has(session.user.email.toLowerCase());
    const idleExpired = !neverExpires && session.lastSeenAt.getTime() + this.idleMs <= now;
    const timedOut = !neverExpires && session.expiresAt.getTime() <= now;
    if (timedOut || idleExpired || !session.user.isActive) {
      await this.prisma.staffSession.deleteMany({ where: { id } });
      return null;
    }

    // A session that never times out is pushed a year ahead as it is used; the guard then sends
    // the browser a cookie with the new end, so the browser does not drop it either.
    let { expiresAt } = session;
    let sessionRenewed = false;
    if (neverExpires && touch && expiresAt.getTime() - now < NO_EXPIRY_RENEW_MS) {
      expiresAt = new Date(now + NO_EXPIRY_MS);
      sessionRenewed = true;
      await this.prisma.staffSession.updateMany({
        where: { id },
        data: { expiresAt, lastSeenAt: new Date(now) },
      });
    }

    if (touch && now - session.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS) {
      await this.prisma.staffSession.updateMany({
        where: { id },
        data: { lastSeenAt: new Date(now) },
      });
    }

    const { user } = session;
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      permissions: await this.permissions.forRole(user.role),
      workUnitId: user.workUnitId,
      mustChangePassword: user.mustChangePassword,
      sessionId: id,
      sessionExpiresAt: expiresAt,
      sessionRenewed,
    };
  }

  async logout(staff: StaffPrincipal, meta: RequestMeta): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.staffSession.deleteMany({ where: { id: staff.sessionId } });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: staff.id,
        action: 'auth.logout',
        entityType: 'staff_user',
        entityId: staff.id,
        meta,
      });
    });
  }

  /** Changes the password and signs out every other session of the user. */
  async changePassword(
    staff: StaffPrincipal,
    dto: ChangePasswordDto,
    meta: RequestMeta,
  ): Promise<StaffUserView> {
    const user = await this.prisma.staffUser.findUniqueOrThrow({ where: { id: staff.id } });
    if (!(await verifyPassword(dto.currentPassword, user.passwordHash))) {
      throw validationFailed({ currentPassword: ['Your current password is not correct'] });
    }
    const problems = passwordProblems(dto.newPassword, user.email, this.passwordMinLength);
    if (problems.length > 0) throw validationFailed({ newPassword: problems });
    if (dto.newPassword === dto.currentPassword) {
      throw validationFailed({
        newPassword: ['Your new password must be different from your current one'],
      });
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.staffUser.update({
        where: { id: user.id },
        data: { passwordHash, mustChangePassword: false, passwordChangedAt: new Date() },
      });
      await tx.staffSession.deleteMany({
        where: { userId: user.id, id: { not: staff.sessionId } },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'auth.password_changed',
        entityType: 'staff_user',
        entityId: user.id,
        after: { wasTemporary: user.mustChangePassword },
        meta,
      });
      return changed;
    });
    return toView(updated, await this.permissions.forRole(updated.role));
  }

  private async recordWrongPassword(user: StaffUser, now: Date, meta: RequestMeta) {
    await this.prisma.$transaction(async (tx) => {
      const { failedLoginAttempts } = await tx.staffUser.update({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
        select: { failedLoginAttempts: true },
      });
      await this.audit.record(tx, {
        actorType: 'STAFF',
        actorId: user.id,
        action: 'auth.login_failed',
        entityType: 'staff_user',
        entityId: user.id,
        after: { reason: 'wrong_password', failedAttempts: failedLoginAttempts },
        meta,
      });
      if (failedLoginAttempts < this.maxAttempts) return;

      const lockedUntil = new Date(now.getTime() + this.lockMs);
      await tx.staffUser.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil },
      });
      await this.audit.record(tx, {
        actorType: 'SYSTEM',
        action: 'auth.account_locked',
        entityType: 'staff_user',
        entityId: user.id,
        after: { lockedUntil, failedAttempts: failedLoginAttempts },
        meta,
      });
      this.logger.warn({ userId: user.id }, 'Staff account locked after repeated wrong passwords');
    });
  }
}

function invalidCredentials(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'INVALID_CREDENTIALS',
    message: 'The email address or password is not correct.',
  });
}

function accountLocked(until: Date): HttpException {
  return new HttpException(
    {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      code: 'ACCOUNT_LOCKED',
      message: 'Too many wrong passwords. Try again later or ask an administrator to reset it.',
      retryAt: until.toISOString(),
    },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
