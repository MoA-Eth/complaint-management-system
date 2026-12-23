import type {
  ComplaintChannel,
  ComplaintStatus,
  ContactMethod,
  DecisionAction,
  DecisionOutcome,
  EvidenceAvailability,
  IncidentStatus,
  Priority,
  ReportKind,
  StaffRole,
} from '../../../generated/prisma/index.js';
import type { LocalizedName } from '../../categories/categories.service.js';
import type { CaseAction } from '../workflow.js';

export interface StaffTipTypeRef {
  id: string;
  name: LocalizedName;
  isSensitive: boolean;
  /** Usually handled by a committee. */
  committeeByDefault: boolean;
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
  /** A complaint about a service, or a whistleblower tip. */
  kind: ReportKind;
  receivedAt: string;
  isAnonymous: boolean;
  tipTypes: StaffTipTypeRef[];
  otherTipType: string | null;
  /** Where it happened; a tip may not say. */
  workUnit: StaffWorkUnitRef | null;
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
  /** Committee members besides the assignee; 0 when one person handles it. */
  committeeSize: number;
  /** The signed-in person sits on this case's committee. */
  isCommitteeMember: boolean;
}

export interface StaffPersonRef {
  id: string;
  name: string;
}

/** A committee member on a case, with their sign-off once given. */
export interface CommitteeMemberView extends CommitteeCandidate {
  opinion: 'AGREE' | 'AGREE_WITH_CONDITIONS' | 'DISAGREE' | null;
  opinionNote: string | null;
  opinionAt: string | null;
}

/** Someone who can serve on a case committee, with what they do. */
export interface CommitteeCandidate extends StaffPersonRef {
  role: StaffRole;
  jobTitle: string | null;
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
  label: string | null;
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
  /** Null when the reporter did not answer (a tip needs only its description); likewise below. */
  incidentStatus: IncidentStatus | null;
  suspectNames: string | null;
  suspectWorkUnit: StaffWorkUnitRef | null;
  /** Birr as a decimal string, e.g. "125000.00". */
  estimatedLossBirr: string | null;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string | null;
  evidence: EvidenceAvailability | null;
  evidenceNote: string | null;
  attachments: StaffAttachment[];
  hasWitnesses: boolean | null;
  reportedElsewhere: boolean | null;
  reportedElsewhereTo: string | null;
  hasConflictOfInterest: boolean | null;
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
  decisionRecommendation: string | null;
  resolution: {
    summary: string | null;
    response: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
  };
  /** The complainant's appeal of the outcome; response is set when the outcome was kept. */
  appeal: { appealedAt: string; reason: string | null; response: string | null } | null;
  /** The senior managers' final decision, once made. */
  decision: {
    outcome: DecisionOutcome;
    actions: DecisionAction[];
    reason: string | null;
    referredTo: string | null;
    decidedAt: string;
    decidedBy: StaffPersonRef | null;
  } | null;
  decisionResponses: {
    id: string;
    decisionTaken: string;
    decisionDate: string;
    remark: string | null;
    recordedAt: string;
    recordedBy: StaffPersonRef;
  }[];
  /** What the complainant was asked for, while waiting for their answer. */
  infoRequest: string | null;
  /** The complainant's answers, oldest first. */
  replies: { id: string; question: string; body: string; createdAt: string }[];
  /** The complainant's ratings, one per time the case was resolved (US-045). */
  feedback: { id: string; rating: number; comment: string | null; createdAt: string }[];
  notes: CaseNote[];
  /** The workflow steps this user can take now. */
  allowedActions: CaseAction[];
  canAddNote: boolean;
  /** The committee working with the assignee (US-016); empty when one person handles it. */
  committee: CommitteeMemberView[];
  /** This user is on the case committee. */
  isCommitteeMember: boolean;
  /** This user is on the committee and may give or change their opinion now. */
  canGiveOpinion: boolean;
  /** May add investigation files now. */
  canAddFiles: boolean;
  /** Team leads and administrators, on a registered case that is still open. */
  canSetPriority: boolean;
  /** Case managers can give the complainant a new tracking code (the old one stops working). */
  canReissueTrackingCode: boolean;
  history: HistoryEntry[];
}
