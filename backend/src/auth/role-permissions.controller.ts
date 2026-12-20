import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from './auth.decorators.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { UpdateRolePermissionsDto } from './dto/role-permissions.dto.js';
import { RolePermissionsService, type RolePermissionsView } from './role-permissions.service.js';
import { SESSION_COOKIE } from './session-token.js';

@ApiTags('Settings: roles and permissions')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/role-permissions')
@Roles('ADMIN')
export class RolePermissionsController {
  constructor(private readonly service: RolePermissionsService) {}

  @Get()
  @ApiOperation({ summary: 'What each role may do, and which permissions cannot be changed' })
  view(): Promise<RolePermissionsView> {
    return this.service.view();
  }

  @Put()
  @ApiOperation({ summary: 'Change what roles may do; applies on the next request' })
  update(
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<RolePermissionsView> {
    return this.service.update(dto, actor, meta);
  }
}
