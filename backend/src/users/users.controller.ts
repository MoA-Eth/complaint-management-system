import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto.js';
import {
  UsersService,
  type UserListItem,
  type UserWithTemporaryPassword,
} from './users.service.js';

@ApiTags('Settings: users')
@ApiCookieAuth(SESSION_COOKIE)
@Roles('ADMIN')
@Controller('staff/users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'All staff accounts' })
  list(): Promise<UserListItem[]> {
    return this.users.list();
  }

  @Post()
  @ApiOperation({ summary: 'Create a staff account; returns its one-time temporary password' })
  create(
    @Body() dto: CreateUserDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<UserWithTemporaryPassword> {
    return this.users.create(dto, actor, meta);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change name or role, or disable / enable an account' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<UserListItem> {
    return this.users.update(id, dto, actor, meta);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue a new temporary password; unlocks and signs out the account' })
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<UserWithTemporaryPassword> {
    return this.users.resetPassword(id, actor, meta);
  }
}
