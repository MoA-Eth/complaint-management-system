import type { ComplaintStatus } from '../../../generated/prisma/index.js';
import type { LocalizedName } from '../../categories/categories.service.js';

/** Returned once, right after submission. The tracking code is never shown again. */
export interface SubmittedComplaint {
  referenceNumber: string;
  trackingCode: string;
  submittedAt: string;
}

/**
 * What a complainant may see when tracking (BRD section 12, external view). Never includes
 * internal notes, assignment, sensitivity or the complainant's own contact details.
 */
export interface PublicComplaintStatus {
  referenceNumber: string;
  status: ComplaintStatus;
  submittedAt: string;
  lastUpdatedAt: string;
  /** What kind of wrongdoing was reported (form question 1). */
  tipTypes: LocalizedName[];
  otherTipType: string | null;
  /** Where it happened (question 2). */
  workUnit: LocalizedName;
  /** The target resolution date, once the case is registered and while it is open. */
  expectedResolutionAt: string | null;
  /** The organization's response, once resolved (later release). */
  response: string | null;
  /** What we need from the complainant, while waiting for it; they can answer on the page. */
  infoRequest: string | null;
  /** Once resolved, the complainant can rate how it was handled (US-045). */
  canGiveFeedback: boolean;
  /** Their rating since the case was last resolved. */
  feedback: { rating: number; comment: string | null; givenAt: string } | null;
}
