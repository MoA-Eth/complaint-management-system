import type {
  ComplaintChannel,
  ComplaintStatus,
  ContactMethod,
  EvidenceAvailability,
  IncidentStatus,
} from '../../../generated/prisma/index.js';
import type { LocalizedName } from '../../categories/categories.service.js';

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
  /** Null for anonymous reports (BR-09). */
  complainant: {
    name: string | null;
    phone: string | null;
    email: string | null;
    preferredContact: ContactMethod;
    smsConsent: boolean;
  } | null;
  preferredLanguage: string;
  history: HistoryEntry[];
}
