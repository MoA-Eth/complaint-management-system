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
  subject: string;
  category: LocalizedName;
  subcategory: LocalizedName | null;
  /** Set once an SLA applies (later release). */
  expectedResolutionAt: string | null;
  /** The organization's response, once resolved (later release). */
  response: string | null;
}
