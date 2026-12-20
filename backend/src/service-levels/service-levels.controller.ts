import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentStaff, Roles, type StaffPrincipal } from '../auth/auth.decorators.js';
import { CASE_READERS } from '../auth/permissions.js';
import { SESSION_COOKIE } from '../auth/session-token.js';
import { ReqMeta, type RequestMeta } from '../common/request-meta.js';
import { DateParamPipe } from './date-param.pipe.js';
import { AddHolidayDto, UpdateServiceLevelsDto } from './service-levels.dto.js';
import {
  ServiceLevelsService,
  type Holiday,
  type ServiceLevels,
} from './service-levels.service.js';

@ApiTags('Settings: service levels')
@ApiCookieAuth(SESSION_COOKIE)
@Controller('staff/service-levels')
export class ServiceLevelsController {
  constructor(private readonly service: ServiceLevelsService) {}

  // Case staff see the targets when they set a priority.
  @Get()
  @Roles(...CASE_READERS)
  @ApiOperation({ summary: 'Target resolution time per priority, in working days' })
  levels(): Promise<ServiceLevels> {
    return this.service.levels();
  }

  @Put()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Change the targets (applies to cases registered afterwards)' })
  update(
    @Body() dto: UpdateServiceLevelsDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<ServiceLevels> {
    return this.service.updateLevels(dto, actor, meta);
  }

  @Get('holidays')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Public holidays that do not count as working days' })
  holidays(): Promise<Holiday[]> {
    return this.service.holidays();
  }

  @Post('holidays')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Add a public holiday' })
  addHoliday(
    @Body() dto: AddHolidayDto,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<Holiday> {
    return this.service.addHoliday(dto, actor, meta);
  }

  @Delete('holidays/:date')
  @Roles('ADMIN')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remove a public holiday' })
  removeHoliday(
    @Param('date', DateParamPipe) date: string,
    @CurrentStaff() actor: StaffPrincipal,
    @ReqMeta() meta: RequestMeta,
  ): Promise<void> {
    return this.service.removeHoliday(date, actor, meta);
  }
}
