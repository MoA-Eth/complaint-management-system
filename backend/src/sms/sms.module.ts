import { Module } from '@nestjs/common';
import { ComplaintsModule } from '../complaints/complaints.module.js';
import { SmppLink } from './smpp-link.service.js';
import { KannelGateway } from './kannel-gateway.service.js';
import { KannelController } from './kannel.controller.js';
import { SmsController } from './sms.controller.js';
import { SmsService } from './sms.service.js';

/**
 * Reports and status checks by SMS, and case updates to complainants who texted in, through the
 * operator's SMS centre (SMPP).
 */
@Module({
  imports: [ComplaintsModule],
  controllers: [SmsController, KannelController],
  providers: [SmsService, SmppLink, KannelGateway],
})
export class SmsModule {}
