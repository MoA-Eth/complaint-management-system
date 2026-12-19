import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Public, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_READERS } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { CreateWorkUnitDto, UpdateWorkUnitDto } from './dto/work-unit.dto.js';
import { WorkUnitsService, type AdminWorkUnit, type PublicWorkUnit } from './work-units.service.js';

@ApiTags('Public portal')
@Public()
@Controller('public/work-units')
export class PublicWorkUnitsController {
  constructor(private readonly units: WorkUnitsService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Active work units for the tip-off form, in display order' })
  list(): Promise<PublicWorkUnit[]> {
    return this.units.listPublic();
  }
}

@ApiTags('Settings: work units')
@ApiCookieAuth(SESSION_COOKIE)
@Roles('ADMIN')
@Controller('staff/work-units')
export class WorkUnitAdminController {
  constructor(private readonly units: WorkUnitsService) {}

  // Case staff read the full list too: the inbox filters by work unit, and cases are assigned to one.
  @Get()
  @Roles(...CASE_READERS)
  @ApiOperation({ summary: 'All work units, including inactive ones, with report counts' })
  list(): Promise<AdminWorkUnit[]> {
    return this.units.listAll();
  }

  @Post()
  @ApiOperation({ summary: 'Add a work unit' })
  create(
    @Body() dto: CreateWorkUnitDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.units.create(dto, actor, meta);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename, reorder or deactivate a work unit' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkUnitDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.units.update(id, dto, actor, meta);
  }
}
