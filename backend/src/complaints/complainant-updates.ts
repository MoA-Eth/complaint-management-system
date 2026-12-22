import { Injectable, Logger } from '@nestjs/common';
import type { CaseAction } from './workflow.js';

/** Steps the complainant is told about: their case was accepted, needs them, or was decided. */
export const COMPLAINANT_STEPS: ReadonlySet<CaseAction> = new Set<CaseAction>([
  'register',
  'reject',
  'mark_duplicate',
  'await_info',
  'resolve',
  'reopen',
  'uphold_appeal',
]);

type Listener = (complaintId: string) => Promise<void>;

/**
 * Says that a case reached a step its complainant should hear about, after the change is saved.
 * The SMS link listens; the complaints module does not need to know how the message goes out.
 */
@Injectable()
export class ComplainantUpdates {
  private readonly logger = new Logger(ComplainantUpdates.name);
  private readonly listeners: Listener[] = [];

  listen(listener: Listener): void {
    this.listeners.push(listener);
  }

  /** Fire and forget: a failed message never undoes or delays the case step. */
  changed(complaintId: string, action: CaseAction): void {
    if (!COMPLAINANT_STEPS.has(action)) return;
    for (const listener of this.listeners) {
      listener(complaintId).catch((error: unknown) =>
        this.logger.error({ err: error }, 'Could not send the complainant an update'),
      );
    }
  }
}
