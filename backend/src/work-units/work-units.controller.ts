import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Public, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_READERS } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { CreateWorkUnitDto, UpdateWorkUnitDto } from './work-unit.dto.js';
import { WorkUnitsService, type AdminWorkUnit, type PublicWorkUnit } from './work-units.service.js';

@ApiTags('Public portal')
@Public()
@Controller('public/work-units')
export class PublicWorkUnitsController {
  constructor(private readonly units: WorkUnitsService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Active work units for the complaint form, in display order' })
  list(): Promise<PublicWorkUnit[]> {
    return this.units.listPublic();
  }
}

// Units are hidden, never deleted: cases, staff and case officer departments point at their ids.
@ApiTags('Work units')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/work-units')
export class WorkUnitAdminController {
  constructor(private readonly units: WorkUnitsService) {}

  // Case staff read the full list (the inbox filters by work unit, cases are assigned to one), and
  // so does anyone with the dashboard, which filters by it too.
  @Get()
  @Roles(...CASE_READERS)
  @ApiOperation({
    summary: 'All work units, including inactive ones, with their place in the structure',
  })
  list(): Promise<AdminWorkUnit[]> {
    return this.units.listAll();
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Add a unit to the organisational structure' })
  create(
    @Body() dto: CreateWorkUnitDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.units.create(dto, actor, meta);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Rename, move, change the level of, reorder or hide a unit' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWorkUnitDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.units.update(id, dto, actor, meta);
  }
}
