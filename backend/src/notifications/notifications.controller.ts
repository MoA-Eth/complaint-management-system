import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsUUID } from 'class-validator';
import { CurrentStaff, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { NotificationsService, type NotificationList } from './notifications.service.js';

export class MarkReadDto {
  @ApiPropertyOptional({ type: [String], description: 'Leave out to mark all as read' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids?: string[];
}

// Every signed-in staff member has their own notifications; no role limit.
@ApiTags('Notifications')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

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
