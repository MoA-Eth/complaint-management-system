import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from './client';

export const COMPLAINT_STATUSES = [
  'SUBMITTED',
  'REGISTERED',
  'UNDER_REVIEW',
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'AWAITING_INFORMATION',
  'RESOLUTION_PROPOSED',
  'AWAITING_DECISION',
  'DECISION_MADE',
  'RESOLVED',
  'CLOSED',
  'ESCALATED',
  'REOPENED',
  'REJECTED',
  'WITHDRAWN',
  'DUPLICATE',
  'REFERRED',
  'APPEALED',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export interface LocalizedName {
  en: string;
  am: string | null;
}

export interface Category {
  id: string;
  code: string;
  name: LocalizedName;
  children: Category[];
}

export interface WorkUnit {
  id: string;
  code: string;
  name: LocalizedName;
}

/** Mirrors backend/src/complaints/dto/submit-complaint.dto.ts. */
export const INCIDENT_STATUSES = ['COMPLETED', 'ONGOING'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export const EVIDENCE_OPTIONS = ['HAS_EVIDENCE', 'NO_EVIDENCE', 'KNOWS_LOCATION'] as const;
export type EvidenceOption = (typeof EVIDENCE_OPTIONS)[number];

/** Mirrors backend/src/complaints/evidence-files.ts. */
export const EVIDENCE_LIMITS = {
  files: 5,
  bytes: 10 * 1024 * 1024,
  extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.docx'],
} as const;

/** The answers on the complaint form. Sent as JSON next to the evidence files. */
export interface SubmitComplaintRequest {
  tipTypeIds: string[];
  otherTipType?: string;
  workUnitId: string;
  occurredOn?: string;
  incidentStatus: IncidentStatus;
  description: string;
  suspectNames?: string;
  suspectWorkUnitId?: string;
  estimatedLossBirr?: string;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm?: string;
  evidence: EvidenceOption;
  evidenceNote?: string;
  hasWitnesses: boolean;
  reportedElsewhere: boolean;
  reportedElsewhereTo?: string;
  hasConflictOfInterest: boolean;
  isAnonymous: boolean;
  complainantName?: string;
  complainantPhone?: string;
  complainantEmail?: string;
  declaredTruthful: true;
  preferredLanguage?: 'en' | 'am';
}

export interface SubmittedComplaint {
  referenceNumber: string;
  trackingCode: string;
  submittedAt: string;
}

export interface TrackComplaintRequest {
  referenceNumber: string;
  trackingCode: string;
}

export interface PublicComplaintStatus {
  referenceNumber: string;
  status: ComplaintStatus;
  submittedAt: string;
  lastUpdatedAt: string;
  tipTypes: LocalizedName[];
  otherTipType: string | null;
  workUnit: LocalizedName;
  expectedResolutionAt: string | null;
  response: string | null;
  /** What we need from the complainant, while waiting for it. */
  infoRequest: string | null;
}

export function useCategories() {
  return useQuery({
    queryKey: ['public', 'categories'],
    queryFn: () => api.get<Category[]>('/public/categories'),
    staleTime: 5 * 60_000,
  });
}

export function useWorkUnits() {
  return useQuery({
    queryKey: ['public', 'work-units'],
    queryFn: () => api.get<WorkUnit[]>('/public/work-units'),
    staleTime: 5 * 60_000,
  });
}

export function useSubmitComplaint() {
  return useMutation({
    mutationFn: ({ report, files }: { report: SubmitComplaintRequest; files: File[] }) => {
      const form = new FormData();
      form.append('report', JSON.stringify(report));
      for (const file of files) form.append('files', file, file.name);
      return api.postForm<SubmittedComplaint>('/public/complaints', form);
    },
  });
}

/** The complainant's answer to a request for information, with optional files. */
export function useReplyComplaint() {
  return useMutation({
    mutationFn: ({
      reply,
      files,
    }: {
      reply: TrackComplaintRequest & { message: string };
      files: File[];
    }) => {
      const form = new FormData();
      form.append('reply', JSON.stringify(reply));
      for (const file of files) form.append('files', file, file.name);
      return api.postForm<PublicComplaintStatus>('/public/complaints/reply', form);
    },
  });
}

export function useTrackComplaint() {
  return useMutation({
    mutationFn: (body: TrackComplaintRequest) =>
      api.post<PublicComplaintStatus>('/public/complaints/track', body),
  });
}
