import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from './client';

/** Mirrors backend/src/complaints/regions.ts. */
export const REGION_CODES = [
  'ADDIS_ABABA',
  'AFAR',
  'AMHARA',
  'BENISHANGUL_GUMUZ',
  'CENTRAL_ETHIOPIA',
  'DIRE_DAWA',
  'GAMBELA',
  'HARARI',
  'OROMIA',
  'SIDAMA',
  'SOMALI',
  'SOUTH_ETHIOPIA',
  'SOUTH_WEST_ETHIOPIA',
  'TIGRAY',
] as const;
export type RegionCode = (typeof REGION_CODES)[number];

export const COMPLAINT_STATUSES = [
  'SUBMITTED',
  'REGISTERED',
  'UNDER_REVIEW',
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'AWAITING_INFORMATION',
  'RESOLUTION_PROPOSED',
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

export const CONTACT_METHODS = ['SMS', 'EMAIL', 'NONE'] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

export interface SubmitComplaintRequest {
  categoryId: string;
  subject: string;
  description: string;
  region: RegionCode;
  locationDetail?: string;
  relatedOffice?: string;
  isAnonymous: boolean;
  complainantName?: string;
  preferredContact?: ContactMethod;
  complainantPhone?: string;
  complainantEmail?: string;
  smsConsent?: boolean;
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
  subject: string;
  category: LocalizedName;
  subcategory: LocalizedName | null;
  expectedResolutionAt: string | null;
  response: string | null;
}

export function useCategories() {
  return useQuery({
    queryKey: ['public', 'categories'],
    queryFn: () => api.get<Category[]>('/public/categories'),
    staleTime: 5 * 60_000,
  });
}

export function useSubmitComplaint() {
  return useMutation({
    mutationFn: (body: SubmitComplaintRequest) =>
      api.post<SubmittedComplaint>('/public/complaints', body),
  });
}

export function useTrackComplaint() {
  return useMutation({
    mutationFn: (body: TrackComplaintRequest) =>
      api.post<PublicComplaintStatus>('/public/complaints/track', body),
  });
}
