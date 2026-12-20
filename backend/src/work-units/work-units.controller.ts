import { Controller, Get, Header } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, Roles } from '../auth/auth.decorators.js';
import { CASE_READERS, DASHBOARD_ROLES } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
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

// The list is read-only: it changes only through a migration, because cases, staff and
// investigator departments all point at unit ids.
@ApiTags('Work units')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/work-units')
export class WorkUnitAdminController {
  constructor(private readonly units: WorkUnitsService) {}

  // Case staff read the full list (the inbox filters by work unit, cases are assigned to one), and
  // so does anyone with the dashboard, which filters by it too.
  @Get()
  @Roles(...new Set([...CASE_READERS, ...DASHBOARD_ROLES]))
  @ApiOperation({ summary: 'All work units, including inactive ones, with report counts' })
  list(): Promise<AdminWorkUnit[]> {
    return this.units.listAll();
  }
}
