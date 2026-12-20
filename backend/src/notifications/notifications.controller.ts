import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Sse,
  type MessageEvent,
} from '@nestjs/common';
import { concat, defer, from, interval, mergeMap, Observable, of, take, takeWhile } from 'rxjs';
import { ApiCookieAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import {
  Background,
  CurrentStaff,
  type StaffPrincipal,
  type StaffRequest,
} from '../auth/auth.decorators.js';
import { AuthService } from '../auth/auth.service.js';
import { readCookie, SESSION_COOKIE } from '../auth/session-token.js';
import { NotificationsService, type NotificationList } from './notifications.service.js';

export class MarkReadDto {
  @ApiPropertyOptional({ type: [String], description: 'Leave out to mark all as read' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids?: string[];
}

const CHECK_EVERY_MS = 5_000;
const PING_EVERY_TICKS = 5;
const STREAM_FOR_MS = 10 * 60_000;
const RECONNECT_MS = 5_000;

// Every signed-in staff member has their own notifications; no role limit.
@ApiTags('Notifications')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly auth: AuthService,
  ) {}

  /**
   * New notifications as they happen (server-sent events), so the app can show them at once.
   * Checks every few seconds, which works with several API servers and needs no message broker.
   * The stream ends when the session does, and after a while in any case; the browser reconnects
   * by itself and the session check runs again. It never keeps an idle session alive.
   */
  @Sse('stream')
  @Background()
  @Header('X-Accel-Buffering', 'no')
  @ApiOperation({ summary: 'Live notifications (text/event-stream)' })
  stream(
    @CurrentStaff() actor: StaffPrincipal,
    @Req() req: StaffRequest,
  ): Observable<MessageEvent> {
    const token = readCookie(req, SESSION_COOKIE) ?? '';
    let after = new Date();
    const ticks = Math.floor(STREAM_FOR_MS / CHECK_EVERY_MS);
    const check = () =>
      defer(async () => {
        if (!(await this.auth.resolveSession(token, false))) return null;
        const fresh = await this.notifications.since(actor.id, after);
        if (fresh.length > 0) after = new Date(fresh[fresh.length - 1].createdAt);
        return fresh;
      });
    return concat(
      of<MessageEvent>({ type: 'ready', data: {}, retry: RECONNECT_MS }),
      interval(CHECK_EVERY_MS).pipe(
        take(ticks),
        mergeMap(check, 1),
        // A finished session ends the stream; the reconnect then gets 401.
        takeWhile((fresh): fresh is NonNullable<typeof fresh> => fresh !== null),
        mergeMap((fresh, i) =>
          fresh.length > 0
            ? from(
                fresh.map((item): MessageEvent => ({
                  id: item.id,
                  type: 'notification',
                  data: item,
                })),
              )
            : // A comment-like ping now and then keeps proxies from closing a quiet stream.
              i % PING_EVERY_TICKS === 0
              ? of<MessageEvent>({ type: 'ping', data: {} })
              : from([]),
        ),
      ),
    );
  }

  @Get()
  @ApiOperation({ summary: 'Your latest notifications and how many are unread' })
  list(@CurrentStaff() actor: StaffPrincipal): Promise<NotificationList> {
    return this.notifications.list(actor);
  }

  @Post('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark notifications as read' })
  markRead(@Body() dto: MarkReadDto, @CurrentStaff() actor: StaffPrincipal): Promise<void> {
    return this.notifications.markRead(actor, dto.ids);
  }
}
