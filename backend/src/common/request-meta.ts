import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Who made a request and from where, for the audit trail. */
export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export function requestMetaFrom(req: Request): RequestMeta {
  // req.ip honours TRUST_PROXY, so behind Nginx it is the client's address, not Nginx's.
  const id = (req as Request & { id?: unknown }).id;
  return {
    ipAddress: req.ip?.slice(0, 45) ?? null,
    userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
    requestId: typeof id === 'string' ? id.slice(0, 100) : null,
  };
}

/** Injects the RequestMeta of the current HTTP request into a controller method. */
export const ReqMeta = createParamDecorator((_data: unknown, ctx: ExecutionContext) =>
  requestMetaFrom(ctx.switchToHttp().getRequest<Request>()),
);
