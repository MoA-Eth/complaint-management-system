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
  workUnit: LocalizedName | null;
  /** The organization's response, once resolved (later release). */
  response: string | null;
  /** What we need from the complainant, while waiting for it; they can answer on the page. */
  infoRequest: string | null;
  /** Once resolved, the complainant can rate how it was handled (US-045). */
  canGiveFeedback: boolean;
  /** Their rating since the case was last resolved. */
  feedback: { rating: number; comment: string | null; givenAt: string } | null;
  /** The complainant can still appeal the outcome; appealBy is the last moment to do so. */
  canAppeal: boolean;
  appealBy: string | null;
  /** Their appeal, once made; response is the answer when the outcome was kept. */
  appeal: { appealedAt: string; response: string | null } | null;
}
