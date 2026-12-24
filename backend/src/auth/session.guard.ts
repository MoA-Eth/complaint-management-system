import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { StaffPermission, StaffRole } from '../../generated/prisma/index.js';
import {
  ALLOW_PENDING_PASSWORD,
  BACKGROUND,
  IS_PUBLIC,
  PERMISSION,
  ROLES,
  type StaffRequest,
} from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { hasCsrfHeader, readCookie, SESSION_COOKIE } from './session-token.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard: every route needs a signed-in staff member unless it is marked @Public().
 * Deny by default, so a new controller cannot be exposed by forgetting a decorator.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<StaffRequest>();
    const token = readCookie(req, SESSION_COOKIE);
    // Background requests check the session without keeping it alive.
    const background =
      this.reflector.getAllAndOverride<boolean>(BACKGROUND, targets) ||
      req.headers['x-cms-background'] === '1';
    const staff = token ? await this.auth.resolveSession(token, !background) : null;
    if (!staff) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
      });
    }

    if (!SAFE_METHODS.has(req.method) && !hasCsrfHeader(req)) {
      throw new ForbiddenException({
        code: 'CSRF_HEADER_MISSING',
        message: 'This request was not sent by the EthicsPoint web app.',
      });
    }

    const allowPending = this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD, targets);
    if (staff.mustChangePassword && !allowPending) {
      throw new ForbiddenException({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Change your temporary password to continue.',
      });
    }

    const roles = this.reflector.getAllAndOverride<StaffRole[] | undefined>(ROLES, targets);
    const permission = this.reflector.getAllAndOverride<StaffPermission | undefined>(
      PERMISSION,
      targets,
    );
    if (
      (roles && !roles.includes(staff.role)) ||
      (permission && !staff.permissions.includes(permission))
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not have permission to do this.',
      });
    }

    req.staff = staff;
    return true;
  }
}
