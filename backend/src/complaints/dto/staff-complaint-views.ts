import type {
  ComplaintChannel,
  ComplaintStatus,
  ContactMethod,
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
  /** Name of the staff member who last acted on the complaint. */
  lastActorName: string | null;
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
}

export interface InternalComplaintNote {
  id: string;
  note: string;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export interface InvestigatorAttachment {
  id: string;
  name: string;
  mediaType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  uploadedBy: { id: string; name: string; role: string };
}

export interface ComplaintCommitteeView {
  id: string;
  name: string;
  chair: { id: string; name: string; role: string };
  members: Array<{ id: string; name: string; role: string }>;
  decision: string | null;
  decisionOutcome: string | null;
  decisionAt: string | null;
  createdAt: string;
}

export interface AssignableStaffUser {
  id: string;
  name: string;
  role: string;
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
  notes: CaseNote[];
  /** The workflow steps this user can take now. */
  allowedActions: CaseAction[];
  canAddNote: boolean;
  /** Officers and administrators, on a registered case that is still open. */
  canSetPriority: boolean;
  history: HistoryEntry[];
  internalNotes: InternalComplaintNote[];
  investigatorAttachments: InvestigatorAttachment[];
  committee: ComplaintCommitteeView | null;
  assignee: AssignableStaffUser | null;
}
