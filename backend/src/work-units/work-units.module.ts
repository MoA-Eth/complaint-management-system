import { Module } from '@nestjs/common';
import { PublicWorkUnitsController, WorkUnitAdminController } from './work-units.controller.js';
import { WorkUnitsService } from './work-units.service.js';

@Module({
  controllers: [PublicWorkUnitsController, WorkUnitAdminController],
  providers: [WorkUnitsService],
  exports: [WorkUnitsService],
})
export class WorkUnitsModule {}
