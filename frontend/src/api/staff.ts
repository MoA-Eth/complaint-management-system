import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { StaffRole } from './auth';
import { api } from './client';
import type { ComplaintStatus, LocalizedName, RegionCode } from './complaints';

export const CHANNELS = ['WEB', 'SMS'] as const;
export type Channel = (typeof CHANNELS)[number];

// ---- Dashboard ----------------------------------------------------------------------------

export interface DashboardSummary {
  totals: {
    all: number;
    open: number;
    receivedToday: number;
    receivedLast7Days: number;
    anonymous: number;
  };
  byStatus: { status: ComplaintStatus; count: number }[];
  byChannel: { channel: Channel; count: number }[];
  byCategory: { categoryId: string; name: LocalizedName; count: number }[];
  byRegion: { region: RegionCode; count: number }[];
  receivedPerDay: { date: string; count: number }[];
  generatedAt: string;
}

export function useDashboard() {
  return useQuery({
    queryKey: ['staff', 'dashboard'],
    queryFn: () => api.get<DashboardSummary>('/staff/dashboard'),
    refetchInterval: 5 * 60_000,
  });
}

// ---- Complaints ---------------------------------------------------------------------------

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
  channel: Channel;
  region: RegionCode;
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
  complainant: {
    name: string | null;
    phone: string | null;
    email: string | null;
    preferredContact: 'SMS' | 'EMAIL' | 'NONE';
    smsConsent: boolean;
  } | null;
  preferredLanguage: string;
  history: HistoryEntry[];
}

export interface ComplaintFilters {
  q?: string;
  status?: string;
  channel?: string;
  categoryId?: string;
  region?: string;
  page?: number;
}

export const COMPLAINTS_PAGE_SIZE = 25;

export function useStaffComplaints(filters: ComplaintFilters) {
  return useQuery({
    queryKey: ['staff', 'complaints', filters],
    queryFn: () =>
      api.get<Page<StaffComplaintListItem>>('/staff/complaints', {
        ...filters,
        pageSize: COMPLAINTS_PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });
}

export function useStaffComplaint(id: string) {
  return useQuery({
    queryKey: ['staff', 'complaint', id],
    queryFn: () => api.get<StaffComplaintDetail>(`/staff/complaints/${encodeURIComponent(id)}`),
    // Each fetch is an audited view; do not refetch silently.
    staleTime: Infinity,
  });
}

// ---- Audit log ----------------------------------------------------------------------------

export interface AuditItem {
  id: string;
  occurredAt: string;
  actorType: 'PUBLIC' | 'STAFF' | 'SYSTEM';
  actor: { id: string; name: string | null; email: string | null } | null;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export interface AuditFilters {
  action?: string;
  actorType?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
}

export function useAuditLog(filters: AuditFilters) {
  return useInfiniteQuery({
    queryKey: ['staff', 'audit', filters],
    queryFn: ({ pageParam }) =>
      api.get<{ items: AuditItem[]; nextCursor: string | null }>('/staff/audit', {
        ...filters,
        cursor: pageParam,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

// ---- Users --------------------------------------------------------------------------------

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserWithTemporaryPassword {
  user: UserListItem;
  temporaryPassword: string;
}

const USERS_KEY = ['staff', 'users'] as const;

export function useUsers() {
  return useQuery({
    queryKey: USERS_KEY,
    queryFn: () => api.get<UserListItem[]>('/staff/users'),
  });
}

export function useCreateUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; fullName: string; role: StaffRole }) =>
      api.post<UserWithTemporaryPassword>('/staff/users', body),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useUpdateUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      fullName?: string;
      role?: StaffRole;
      isActive?: boolean;
    }) => api.patch<UserListItem>(`/staff/users/${id}`, body),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useResetPassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<UserWithTemporaryPassword>(`/staff/users/${id}/reset-password`),
    onSuccess: () => client.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

// ---- Categories ---------------------------------------------------------------------------

export interface AdminCategory {
  id: string;
  code: string;
  name: LocalizedName;
  isSensitive: boolean;
  isActive: boolean;
  sortOrder: number;
  complaintCount: number;
  children: AdminCategory[];
}

const CATEGORIES_KEY = ['staff', 'categories'] as const;

export function useAdminCategories() {
  return useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: () => api.get<AdminCategory[]>('/staff/categories'),
  });
}

export interface CategoryInput {
  nameEn: string;
  nameAm: string | null;
  isSensitive: boolean;
  sortOrder: number;
}

export function useSaveCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | ({ mode: 'create'; parentId?: string } & CategoryInput)
        | ({ mode: 'update'; id: string; isActive: boolean } & CategoryInput),
    ) => {
      if (input.mode === 'create') {
        const { mode: _mode, ...body } = input;
        return api.post<{ id: string; code: string }>('/staff/categories', body);
      }
      const { mode: _mode, id, ...body } = input;
      return api.patch<{ id: string; code: string }>(`/staff/categories/${id}`, body);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CATEGORIES_KEY });
      // The public complaint form caches the list for 5 minutes.
      void client.invalidateQueries({ queryKey: ['public', 'categories'] });
    },
  });
}

export function useToggleCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch<{ id: string }>(`/staff/categories/${id}`, { isActive }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: CATEGORIES_KEY });
      void client.invalidateQueries({ queryKey: ['public', 'categories'] });
    },
  });
}
