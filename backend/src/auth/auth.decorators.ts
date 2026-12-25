import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { StaffPermission, StaffRole } from '../../generated/prisma/index.js';

/** A signed-in staff member, as attached to the request by SessionGuard. */
export interface StaffPrincipal {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  /** What the role may do, read on every request so changes apply at once. */
  permissions: StaffPermission[];
  /** Case officers' work unit. */
  workUnitId: string | null;
  mustChangePassword: boolean;
  /** Hash of the current session token (the session row id). */
  sessionId: string;
  sessionExpiresAt: Date;
  /** The session's end was just moved (sessions that never time out); the cookie needs it too. */
  sessionRenewed?: boolean;
}

export type StaffRequest = Request & { staff?: StaffPrincipal };

export const IS_PUBLIC = 'auth:public';
export const ROLES = 'auth:roles';
export const PERMISSION = 'auth:permission';
export const ALLOW_PENDING_PASSWORD = 'auth:allowPendingPassword';

/** No sign-in needed (public portal, health checks, the sign-in route itself). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Only these roles may call the route. Without it, any signed-in staff member may. */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES, roles);

/** Only staff whose role has this permission may call the route. */
export const RequirePermission = (permission: StaffPermission) =>
  SetMetadata(PERMISSION, permission);

/** Still reachable when the user must change a temporary password first. */
export const AllowPendingPasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD, true);

export const BACKGROUND = 'auth:background';
/**
 * Requests the app makes by itself (live notifications, refreshing counts). They need a valid
 * session but do not count as activity, so the idle timeout still signs out an unattended screen.
 * The web app marks its own background requests with the X-CMS-Background header instead.
 */
export const Background = () => SetMetadata(BACKGROUND, true);

/** The signed-in staff member. Only on routes protected by SessionGuard. */
export const CurrentStaff = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const staff = ctx.switchToHttp().getRequest<StaffRequest>().staff;
  if (!staff) throw new Error('CurrentStaff used on a route without a signed-in user');
  return staff;
});
