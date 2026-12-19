import type {
  ComplaintChannel,
  ComplaintStatus,
  ContactMethod,
} from '../../../generated/prisma/index.js';
import type { LocalizedName } from '../../categories/categories.service.js';

export interface StaffCategoryRef {
  id: string;
  name: LocalizedName;
  isSensitive: boolean;
  parent: { id: string; name: LocalizedName } | null;
}

export interface StaffComplaintListItem {
  id: string;
  referenceNumber: string;
  subject: string;
  status: ComplaintStatus;
  channel: ComplaintChannel;
  region: string;
  receivedAt: string;
  isAnonymous: boolean;
  category: StaffCategoryRef;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface HistoryEntry {
  id: string;
  occurredAt: string;
  action: string;
  actor: { type: 'PUBLIC' | 'STAFF' | 'SYSTEM'; id: string | null; name: string | null };
  before: unknown;
  after: unknown;
}

export interface StaffComplaintDetail extends StaffComplaintListItem {
  description: string;
  locationDetail: string | null;
  relatedOffice: string | null;
  statusChangedAt: string;
  /** Null for anonymous complaints (BR-09). */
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
