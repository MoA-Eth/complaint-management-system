import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ServiceLevelsModule } from '../service-levels/service-levels.module.js';
import { WorkUnitsModule } from '../work-units/work-units.module.js';
import { ComplainantUpdates } from './complainant-updates.js';
import { EscalationService } from './escalation.service.js';
import { ComplaintsService } from './complaints.service.js';
import { EvidenceStore } from './evidence-store.js';
import { EvidencePolicy } from './evidence-policy.js';
import { PublicComplaintsController } from './public-complaints.controller.js';
import { StaffComplaintsController } from './staff-complaints.controller.js';
import { StaffComplaintsService } from './staff-complaints.service.js';

@Module({
  imports: [
    AuthModule,
    CategoriesModule,
    WorkUnitsModule,
    ServiceLevelsModule,
    NotificationsModule,
  ],
  controllers: [PublicComplaintsController, StaffComplaintsController],
  providers: [
    ComplaintsService,
    StaffComplaintsService,
    EvidenceStore,
    EvidencePolicy,
    EscalationService,
    ComplainantUpdates,
  ],
  exports: [ComplaintsService, ComplainantUpdates],
})
export class ComplaintsModule {}
