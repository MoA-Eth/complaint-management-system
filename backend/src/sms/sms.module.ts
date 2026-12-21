import { Module } from '@nestjs/common';
import { ComplaintsModule } from '../complaints/complaints.module.js';
import { SmppLink } from './smpp-link.service.js';
import { SmsService } from './sms.service.js';

/** Reports and status checks by SMS, through the operator's SMS centre (SMPP). */
@Module({
  imports: [ComplaintsModule],
  providers: [SmsService, SmppLink],
})
export class SmsModule {}
