import type {
  ComplaintChannel,
  ComplaintStatus,
  ContactMethod,
  DecisionAction,
  DecisionOutcome,
  EvidenceAvailability,
  IncidentStatus,
  Priority,
} from '../../../generated/prisma/index.js';
import type { LocalizedName } from '../../categories/categories.service.js';
import type { CaseAction } from '../workflow.js';

export interface StaffTipTypeRef {
  id: string;
  name: LocalizedName;
  isSensitive: boolean;
}

export interface StaffWorkUnitRef {
  id: string;
  name: LocalizedName;
}

export interface StaffComplaintListItem {
  id: string;
  referenceNumber: string;
  /** The start of the description, for scanning a list. */
  summary: string;
  status: ComplaintStatus;
  channel: ComplaintChannel;
  receivedAt: string;
  isAnonymous: boolean;
  tipTypes: StaffTipTypeRef[];
  otherTipType: string | null;
  workUnit: StaffWorkUnitRef;
  /** The unit handling it, once assigned. */
  responsibleUnit: StaffWorkUnitRef | null;
  assignee: StaffPersonRef | null;
  /** Set when the case is registered (BRD section 8). */
  priority: Priority | null;
  /** Target resolution date (BRD section 11). */
  dueAt: string | null;
  /** Past the target date and still open. */
  overdue: boolean;
  /** Waiting for information: the clock is stopped. */
  slaPaused: boolean;
  /** When an open case was escalated for passing its target date. */
  escalatedAt: string | null;
}

export interface StaffPersonRef {
  id: string;
  name: string;
}

/** An internal note; never shown to the complainant (BR-08). */
export interface CaseNote {
  id: string;
  /** The step it gives the reason for, e.g. "reject"; null for a plain note. */
  action: CaseAction | null;
  body: string;
  author: StaffPersonRef;
  createdAt: string;
}

export type { Page } from '../../common/paging.js';

export interface HistoryEntry {
  id: string;
  occurredAt: string;
  action: string;
  actor: { type: 'PUBLIC' | 'STAFF' | 'SYSTEM'; id: string | null; name: string | null };
  before: unknown;
  after: unknown;
}

export interface StaffAttachment {
  id: string;
  name: string;
  mediaType: string;
  sizeBytes: number;
  sha256: string;
  addedAt: string;
  /** Staff member who added it during the investigation; null when the reporter sent it. */
  uploadedBy: StaffPersonRef | null;
}

export interface StaffComplaintDetail extends StaffComplaintListItem {
  description: string;
  /** YYYY-MM-DD, or null if the reporter did not give a date. */
  occurredOn: string | null;
  incidentStatus: IncidentStatus;
  suspectNames: string | null;
  suspectWorkUnit: StaffWorkUnitRef | null;
  /** Birr as a decimal string, e.g. "125000.00". */
  estimatedLossBirr: string | null;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string | null;
  evidence: EvidenceAvailability;
  evidenceNote: string | null;
  attachments: StaffAttachment[];
  hasWitnesses: boolean;
  reportedElsewhere: boolean;
  reportedElsewhereTo: string | null;
  hasConflictOfInterest: boolean;
  statusChangedAt: string;
  /** Null for anonymous reports (BR-09), and when identityHidden. */
  complainant: {
    name: string | null;
    phone: string | null;
    email: string | null;
    preferredContact: ContactMethod;
    smsConsent: boolean;
  } | null;
  preferredLanguage: string;
  /** True when this user may not see who reported it (auditors). */
  identityHidden: boolean;
  resolution: {
    summary: string | null;
    response: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
  };
  /** The executives' final decision, once made. */
  decision: {
    outcome: DecisionOutcome;
    actions: DecisionAction[];
    reason: string | null;
    referredTo: string | null;
    decidedAt: string;
    decidedBy: StaffPersonRef | null;
  } | null;
  /** What the complainant was asked for, while waiting for their answer. */
  infoRequest: string | null;
  /** The complainant's answers, oldest first. */
  replies: { id: string; question: string; body: string; createdAt: string }[];
  notes: CaseNote[];
  /** The workflow steps this user can take now. */
  allowedActions: CaseAction[];
  canAddNote: boolean;
  /** May add investigation files now. */
  canAddFiles: boolean;
  /** Officers and administrators, on a registered case that is still open. */
  canSetPriority: boolean;
  history: HistoryEntry[];
}
