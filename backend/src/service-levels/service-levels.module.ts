import { Module } from '@nestjs/common';
import { ServiceLevelsController } from './service-levels.controller.js';
import { ServiceLevelsService } from './service-levels.service.js';

@Module({
  controllers: [ServiceLevelsController],
  providers: [ServiceLevelsService],
  exports: [ServiceLevelsService],
})
export class ServiceLevelsModule {}
