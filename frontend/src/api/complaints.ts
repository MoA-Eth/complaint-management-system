import type { Language } from '@/i18n';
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
  /** Afaan Oromo, Tigrinya, Somali and Afar, where an administrator has entered them. */
  om?: string | null;
  ti?: string | null;
  so?: string | null;
  aa?: string | null;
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

/** A complaint about a service (ቅሬታ), or a whistleblower tip (ጥቆማ). */
export const REPORT_KINDS = ['COMPLAINT', 'TIP'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

/** Mirrors backend/src/complaints/dto/submit-complaint.dto.ts. */
export const INCIDENT_STATUSES = ['COMPLETED', 'ONGOING'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export const EVIDENCE_OPTIONS = ['HAS_EVIDENCE', 'NO_EVIDENCE', 'KNOWS_LOCATION'] as const;
export type EvidenceOption = (typeof EVIDENCE_OPTIONS)[number];

export interface UploadLimits {
  files: number;
  bytes: number;
  extensions: readonly string[];
}

/** The API's defaults, used until its configured limits have loaded. */
export const EVIDENCE_LIMITS: UploadLimits = {
  files: 5,
  bytes: 10 * 1024 * 1024,
  extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.docx'],
};

/** How many files of which types and size can be attached (set by the Ministry, US-005). */
export function useUploadLimits(): UploadLimits {
  const limits = useQuery({
    queryKey: ['public', 'upload-limits'],
    queryFn: () => api.get<UploadLimits>('/public/complaints/upload-limits'),
    staleTime: 10 * 60_000,
  });
  return limits.data ?? EVIDENCE_LIMITS;
}

const TYPE_NAMES: Record<string, string> = {
  '.pdf': 'PDF',
  '.jpg': 'JPG',
  '.jpeg': 'JPG',
  '.png': 'PNG',
  '.docx': 'Word (.docx)',
};

/** The values the file hints and errors show: {{max}}, {{mb}} and {{types}}. */
export function limitsText(limits: UploadLimits, language = 'en') {
  const names = [
    ...new Set(limits.extensions.map((ext) => TYPE_NAMES[ext] ?? ext.slice(1).toUpperCase())),
  ];
  return {
    max: limits.files,
    mb: Math.round(limits.bytes / 1024 / 1024),
    types: names.join(language.startsWith('am') ? '፣ ' : ', '),
  };
}

/**
 * The answers on the form. Sent as JSON next to the evidence files. Questions left out are
 * recorded as not answered; the API checks what each kind of report needs.
 */
export interface SubmitComplaintRequest {
  kind: ReportKind;
  tipTypeIds?: string[];
  otherTipType?: string;
  workUnitId?: string;
  occurredOn?: string;
  incidentStatus?: IncidentStatus;
  description: string;
  suspectNames?: string;
  suspectWorkUnitId?: string;
  estimatedLossBirr?: string;
  harmToInstitution?: boolean;
  harmToPeople?: boolean;
  otherHarm?: string;
  evidence?: EvidenceOption;
  evidenceNote?: string;
  hasWitnesses?: boolean;
  reportedElsewhere?: boolean;
  reportedElsewhereTo?: string;
  hasConflictOfInterest?: boolean;
  /** Tips only; a complaint always gives a name and phone. */
  isAnonymous?: boolean;
  complainantName?: string;
  complainantPhone?: string;
  complainantEmail?: string;
  declaredTruthful: true;
  preferredLanguage?: Language;
}

export interface SubmittedComplaint {
  referenceNumber: string;
  trackingCode: string;
  submittedAt: string;
}

/** The tracking code alone finds and unlocks the report. */
export interface TrackComplaintRequest {
  trackingCode: string;
}

export interface PublicComplaintStatus {
  referenceNumber: string;
  status: ComplaintStatus;
  submittedAt: string;
  lastUpdatedAt: string;
  tipTypes: LocalizedName[];
  otherTipType: string | null;
  /** Null when a tip did not say where it happened. */
  workUnit: LocalizedName | null;
  response: string | null;
  /** What we need from the complainant, while waiting for it. */
  infoRequest: string | null;
  /** Resolved and not rated yet: the complainant can rate how it was handled. */
  canGiveFeedback: boolean;
  feedback: { rating: number; comment: string | null; givenAt: string } | null;
  /** The outcome can still be appealed, until appealBy. */
  canAppeal: boolean;
  appealBy: string | null;
  /** Their appeal, once made; response is the answer when the outcome was kept. */
  appeal: { appealedAt: string; response: string | null } | null;
}

/** The types a complaint or a tip can name, as administrators set them up. */
export function useCategories(kind: ReportKind) {
  return useQuery({
    queryKey: ['public', 'categories', kind],
    queryFn: () => api.get<Category[]>(`/public/categories?kind=${kind}`),
    staleTime: 5 * 60_000,
  });
}

/**
 * Complaint types and tip types together, for staff filters. Shaped like one query's result, so
 * a filter can use it the same way.
 */
export function useAllCategories() {
  const complaints = useCategories('COMPLAINT');
  const tips = useCategories('TIP');
  // A category is listed once, even if both lists hold it.
  const data =
    complaints.data && tips.data
      ? [...new Map([...complaints.data, ...tips.data].map((c) => [c.id, c] as const)).values()]
      : undefined;
  return { data, isError: complaints.isError || tips.isError };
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

export function useGiveFeedback() {
  return useMutation({
    mutationFn: (body: TrackComplaintRequest & { rating: number; comment?: string }) =>
      api.post<PublicComplaintStatus>('/public/complaints/feedback', body),
  });
}

export function useAppeal() {
  return useMutation({
    mutationFn: (body: TrackComplaintRequest & { reason: string }) =>
      api.post<PublicComplaintStatus>('/public/complaints/appeal', body),
  });
}

export function useTrackComplaint() {
  return useMutation({
    mutationFn: (body: TrackComplaintRequest) =>
      api.post<PublicComplaintStatus>('/public/complaints/track', body),
  });
}
