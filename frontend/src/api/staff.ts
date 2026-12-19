import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffRole } from './auth';
import { api, withQuery } from './client';
import type { ComplaintStatus, EvidenceOption, IncidentStatus, LocalizedName } from './complaints';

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
  /** A report can name several types; null = described only under "Other". */
  byTipType: { categoryId: string | null; name: LocalizedName | null; count: number }[];
  byWorkUnit: { workUnitId: string; name: LocalizedName; count: number }[];
  receivedPerDay: { date: string; count: number }[];
  generatedAt: string;
}

export function useDashboard(enabled = true) {
  return useQuery({
    queryKey: ['staff', 'dashboard'],
    enabled,
    queryFn: () => api.get<DashboardSummary>('/staff/dashboard'),
    refetchInterval: 5 * 60_000,
  });
}

// ---- Reports ------------------------------------------------------------------------------

/** Counts for complaints received in a period; never names or phone numbers. */
export interface ReportSummary {
  from: string;
  to: string;
  totals: {
    received: number;
    open: number;
    resolved: number;
    rejected: number;
    anonymous: number;
    sensitive: number;
  };
  averageDaysToClose: number | null;
  generatedAt: string;
}

export function useReportSummary(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['staff', 'reports', 'summary', from, to],
    queryFn: () => api.get<ReportSummary>(withQuery('/staff/reports/summary', { from, to })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** The CSV download. The API records each download in the audit log. */
export const reportCsvUrl = (from: string, to: string) =>
  `/api${withQuery('/staff/reports/summary.csv', { from, to })}`;

// ---- Complaints ---------------------------------------------------------------------------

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
  /** The start of the description. */
  summary: string;
  status: ComplaintStatus;
  channel: Channel;
  receivedAt: string;
  isAnonymous: boolean;
  tipTypes: StaffTipTypeRef[];
  otherTipType: string | null;
  workUnit: StaffWorkUnitRef;
  /** The unit handling it, once assigned. */
  responsibleUnit: StaffWorkUnitRef | null;
  assignee: StaffPersonRef | null;
}

export interface StaffPersonRef {
  id: string;
  name: string;
}

/** Workflow steps, in the order they usually happen. */
export const CASE_ACTIONS = [
  'register',
  'assign',
  'start',
  'await_info',
  'resume',
  'propose',
  'approve',
  'return',
  'close',
  'reject',
  'mark_duplicate',
  'reopen',
] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

/** Internal; never shown to the complainant. */
export interface CaseNote {
  id: string;
  action: CaseAction | null;
  body: string;
  author: StaffPersonRef;
  createdAt: string;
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

export interface StaffAttachment {
  id: string;
  name: string;
  mediaType: string;
  sizeBytes: number;
  sha256: string;
}

export interface StaffComplaintDetail extends StaffComplaintListItem {
  description: string;
  occurredOn: string | null;
  incidentStatus: IncidentStatus;
  suspectNames: string | null;
  suspectWorkUnit: StaffWorkUnitRef | null;
  /** Birr as a decimal string, e.g. "125000.00". */
  estimatedLossBirr: string | null;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string | null;
  evidence: EvidenceOption;
  evidenceNote: string | null;
  attachments: StaffAttachment[];
  hasWitnesses: boolean;
  reportedElsewhere: boolean;
  reportedElsewhereTo: string | null;
  hasConflictOfInterest: boolean;
  statusChangedAt: string;
  complainant: {
    name: string | null;
    phone: string | null;
    email: string | null;
    preferredContact: 'SMS' | 'EMAIL' | 'NONE';
    smsConsent: boolean;
  } | null;
  preferredLanguage: string;
  /** This user may not see who reported it (auditors). */
  identityHidden: boolean;
  resolution: {
    summary: string | null;
    response: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
  };
  notes: CaseNote[];
  allowedActions: CaseAction[];
  canAddNote: boolean;
  history: HistoryEntry[];
}

export interface ComplaintFilters {
  q?: string;
  status?: string;
  channel?: string;
  tipTypeId?: string;
  workUnitId?: string;
  assignee?: string;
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

/** Downloads go straight to the browser (a link), so the API can stream the file. */
export const attachmentUrl = (complaintId: string, attachmentId: string) =>
  `/api/staff/complaints/${encodeURIComponent(complaintId)}/attachments/${encodeURIComponent(attachmentId)}`;

export function useStaffComplaint(id: string) {
  return useQuery({
    queryKey: ['staff', 'complaint', id],
    queryFn: () => api.get<StaffComplaintDetail>(`/staff/complaints/${encodeURIComponent(id)}`),
    // Each fetch is an audited view; do not refetch silently.
    staleTime: Infinity,
  });
}

export interface CaseActionBody {
  action: CaseAction;
  note?: string;
  workUnitId?: string;
  assigneeId?: string;
  summary?: string;
  response?: string;
}

/** A workflow step. Afterwards the case and the lists are fetched again. */
export function useCaseAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CaseActionBody) =>
      api.post<{ status: string }>(`/staff/complaints/${encodeURIComponent(id)}/actions`, body),
    onSettled: () => client.invalidateQueries({ queryKey: ['staff'] }),
  });
}

export function useAddNote(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api.post<void>(`/staff/complaints/${encodeURIComponent(id)}/notes`, { body }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['staff', 'complaint', id] }),
  });
}

/** Investigators and supervisors of a work unit, to assign a case to. */
export function useAssignees(workUnitId: string | null) {
  return useQuery({
    queryKey: ['staff', 'assignees', workUnitId],
    queryFn: () => api.get<StaffPersonRef[]>('/staff/complaints/assignees', { workUnitId }),
    enabled: Boolean(workUnitId),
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
  q?: string;
  page?: number;
  action?: string;
  actorType?: string;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
}

export const AUDIT_PAGE_SIZE = 50;

export function useAuditLog(filters: AuditFilters) {
  return useQuery({
    queryKey: ['staff', 'audit', filters],
    queryFn: () =>
      api.get<Page<AuditItem>>('/staff/audit', { ...filters, pageSize: AUDIT_PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
}

// ---- Users --------------------------------------------------------------------------------

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  workUnitId: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  /** When they asked on the sign-in page for a new password. */
  resetRequestedAt: string | null;
  createdAt: string;
}

export interface UserWithTemporaryPassword {
  user: UserListItem;
  temporaryPassword: string;
}

const USERS_KEY = ['staff', 'users'] as const;

/** Account states an administrator can filter by; locked and not-signed-in-yet are active accounts. */
export const USER_STATUSES = [
  'active',
  'disabled',
  'locked',
  'awaiting_password',
  'reset_requested',
] as const;
export const USERS_PAGE_SIZE = 25;

export interface UserFilters {
  q?: string;
  role?: string;
  status?: string;
  page?: number;
}

/** How many people asked for a new password; administrators only. */
export function useResetRequestCount(enabled: boolean) {
  return useQuery({
    queryKey: [...USERS_KEY, 'resetRequests'],
    queryFn: () =>
      api.get<Page<UserListItem>>('/staff/users', { status: 'reset_requested', pageSize: 1 }),
    select: (page) => page.total,
    enabled,
    refetchInterval: 5 * 60_000,
  });
}

export function useUsers(filters: UserFilters) {
  return useQuery({
    queryKey: [...USERS_KEY, filters],
    queryFn: () =>
      api.get<Page<UserListItem>>('/staff/users', { ...filters, pageSize: USERS_PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
}

export function useCreateUser() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      email: string;
      fullName: string;
      role: StaffRole;
      workUnitId?: string | null;
    }) => api.post<UserWithTemporaryPassword>('/staff/users', body),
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
      workUnitId?: string | null;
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

// ---- Work units ---------------------------------------------------------------------------

export interface AdminWorkUnit {
  id: string;
  code: string;
  name: LocalizedName;
  isActive: boolean;
  sortOrder: number;
  reportCount: number;
}

const WORK_UNITS_KEY = ['staff', 'work-units'] as const;

export function useAdminWorkUnits() {
  return useQuery({
    queryKey: WORK_UNITS_KEY,
    queryFn: () => api.get<AdminWorkUnit[]>('/staff/work-units'),
  });
}

export interface WorkUnitInput {
  nameEn: string;
  nameAm: string | null;
  sortOrder: number;
}

export function useSaveWorkUnit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | ({ mode: 'create' } & WorkUnitInput)
        | ({ mode: 'update'; id: string } & Partial<WorkUnitInput> & { isActive?: boolean }),
    ) => {
      if (input.mode === 'create') {
        const { mode: _mode, ...body } = input;
        return api.post<{ id: string; code: string }>('/staff/work-units', body);
      }
      const { mode: _mode, id, ...body } = input;
      return api.patch<{ id: string; code: string }>(`/staff/work-units/${id}`, body);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: WORK_UNITS_KEY });
      // The public form caches the list for 5 minutes.
      void client.invalidateQueries({ queryKey: ['public', 'work-units'] });
    },
  });
}
