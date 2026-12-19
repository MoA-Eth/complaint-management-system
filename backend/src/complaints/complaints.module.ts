import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { ComplaintsService } from './complaints.service.js';
import { PublicComplaintsController } from './public-complaints.controller.js';
import { StaffComplaintsController } from './staff-complaints.controller.js';
import { StaffComplaintsService } from './staff-complaints.service.js';

@Module({
  imports: [CategoriesModule],
  controllers: [PublicComplaintsController, StaffComplaintsController],
  providers: [ComplaintsService, StaffComplaintsService],
})
export class ComplaintsModule {}
