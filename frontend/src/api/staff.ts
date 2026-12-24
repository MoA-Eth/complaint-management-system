import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { StaffPermission, StaffRole } from './auth';
import { api, withQuery } from './client';
import { ME_KEY } from './keys';
import type {
  ComplaintStatus,
  EvidenceOption,
  IncidentStatus,
  LocalizedName,
  ReportKind,
} from './complaints';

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
    /** Open cases past their target date. */
    overdue: number;
    /** Cases no longer open. */
    closed: number;
    /** Cases whose complainant appealed the outcome, waiting for an answer. */
    appealed: number;
    /** Open cases escalated for being overdue. */
    escalated: number;
    /** Open cases due within the next 7 days, not overdue yet. */
    dueSoon: number;
  };
  /** Finished cases with a target date: finished by it (met) or after it; % met, or null. */
  sla: { met: number; missed: number; compliance: number | null };
  /** Received and finished per month ("YYYY-MM"), oldest first, ending this month. */
  perMonth: { month: string; received: number; closed: number }[];
  /** Open cases by priority; null for those not registered yet. */
  byPriority: { priority: Priority | null; count: number }[];
  byStatus: { status: ComplaintStatus; count: number }[];
  byChannel: { channel: Channel; count: number }[];
  /** Complaints and whistleblower tips. */
  byKind: { kind: ReportKind; count: number }[];
  /** A report can name several types; null = described only under "Other". */
  byTipType: { categoryId: string | null; name: LocalizedName | null; count: number }[];
  byWorkUnit: { workUnitId: string; name: LocalizedName; count: number }[];
  receivedPerDay: { date: string; count: number }[];
  /** Complainants' ratings of resolved cases: 1 Very dissatisfied ... 5 Very satisfied. */
  satisfaction: {
    average: number | null;
    count: number;
    byRating: { rating: number; count: number }[];
  };
  generatedAt: string;
}

/** Narrows every dashboard figure; empty values are left out. */
export interface DashboardFilters {
  from?: string;
  to?: string;
  kind?: string;
  workUnitId?: string;
  tipTypeId?: string;
  channel?: string;
}

export function useDashboard(filters: DashboardFilters = {}, enabled = true) {
  const query = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString();
  return useQuery({
    queryKey: ['staff', 'dashboard', query],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => api.get<DashboardSummary>(`/staff/dashboard${query ? `?${query}` : ''}`),
    refetchInterval: 5 * 60_000,
  });
}

// ---- Reports ------------------------------------------------------------------------------

/** Counts for complaints received in a period; never names or phone numbers. */
export const REPORT_FILTERS = [
  'kind',
  'tipTypeId',
  'workUnitId',
  'status',
  'priority',
  'assigneeId',
  'channel',
] as const;
export type ReportFilters = Partial<Record<(typeof REPORT_FILTERS)[number], string>>;

export interface ReportSummary {
  from: string;
  to: string;
  filters: { key: (typeof REPORT_FILTERS)[number]; value: string; label: string }[];
  totals: {
    received: number;
    complaints: number;
    tips: number;
    open: number;
    resolved: number;
    rejected: number;
    anonymous: number;
    sensitive: number;
  };
  averageDaysToClose: number | null;
  /** The cases behind the counts, newest first (up to 2,000), only those the person may open. */
  cases: ReportCase[];
  casesTotal: number;
  generatedAt: string;
}

/** One case in a report: basic facts only, never names, phone numbers or descriptions. */
export interface ReportCase {
  id: string;
  referenceNumber: string;
  receivedAt: string;
  kind: ReportKind;
  types: LocalizedName[];
  otherType: boolean;
  department: LocalizedName | null;
  status: ComplaintStatus;
  priority: Priority | null;
  assignee: string | null;
  channel: Channel;
}

export function useReportSummary(
  from: string,
  to: string,
  filters: ReportFilters,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['staff', 'reports', 'summary', from, to, filters],
    queryFn: () =>
      api.get<ReportSummary>(withQuery('/staff/reports/summary', { from, to, ...filters })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export const REPORT_FORMATS = ['xlsx', 'csv', 'pdf'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

/** A report download (Excel, CSV or PDF). The API records each download in the audit log. */
export const reportDownloadUrl = (
  format: ReportFormat,
  from: string,
  to: string,
  filters: ReportFilters = {},
) => `/api${withQuery(`/staff/reports/summary.${format}`, { from, to, ...filters })}`;

// ---- Complaints ---------------------------------------------------------------------------

export interface StaffTipTypeRef {
  id: string;
  name: LocalizedName;
  isSensitive: boolean;
  /** Usually handled by a committee. */
  committeeByDefault: boolean;
}

/** Someone who can sit on a case committee. */
export interface CommitteeCandidate extends StaffPersonRef {
  role: StaffRole;
  jobTitle: string | null;
}

/** A committee member on a case, with their sign-off once given. */
export interface CommitteeMemberView extends CommitteeCandidate {
  opinion: 'AGREE' | 'AGREE_WITH_CONDITIONS' | 'DISAGREE' | null;
  opinionNote: string | null;
  opinionAt: string | null;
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
  priority: Priority | null;
  /** Target resolution date, once registered. */
  dueAt: string | null;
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

export const PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;
export type Priority = (typeof PRIORITIES)[number];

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
  'submit_for_decision',
  'forward',
  'decide',
  'resolve',
  'approve',
  'return',
  'more_investigation',
  'close',
  'reject',
  'mark_duplicate',
  'reopen',
  'uphold_appeal',
] as const;
export type CaseAction = (typeof CASE_ACTIONS)[number];

export const DECISION_OUTCOMES = ['UPHELD', 'NOT_UPHELD'] as const;
export type DecisionOutcome = (typeof DECISION_OUTCOMES)[number];
export const DECISION_ACTIONS = [
  'DISCIPLINARY',
  'RECOVERY',
  'ADMINISTRATIVE',
  'EXTERNAL_REFERRAL',
] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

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
  occurredOn: string | null;
  /** Null when not answered (a tip needs only its description); likewise below. */
  incidentStatus: IncidentStatus | null;
  suspectNames: string | null;
  suspectWorkUnit: StaffWorkUnitRef | null;
  /** Birr as a decimal string, e.g. "125000.00". */
  estimatedLossBirr: string | null;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string | null;
  evidence: EvidenceOption | null;
  evidenceNote: string | null;
  attachments: StaffAttachment[];
  hasWitnesses: boolean | null;
  reportedElsewhere: boolean | null;
  reportedElsewhereTo: string | null;
  hasConflictOfInterest: boolean | null;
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
  /** The complainant's ratings, one per time the case was resolved. */
  feedback: { id: string; rating: number; comment: string | null; createdAt: string }[];
  notes: CaseNote[];
  allowedActions: CaseAction[];
  canAddNote: boolean;
  /** The committee working with the assignee; empty when one person handles it. */
  committee: CommitteeMemberView[];
  isCommitteeMember: boolean;
  /** On the committee and may give or change their opinion now. */
  canGiveOpinion: boolean;
  /** May add investigation files now. */
  canAddFiles: boolean;
  canSetPriority: boolean;
  /** May give the complainant a new tracking code. */
  canReissueTrackingCode: boolean;
  history: HistoryEntry[];
}

export interface ComplaintFilters {
  q?: string;
  status?: string;
  channel?: string;
  kind?: string;
  tipTypeId?: string;
  workUnitId?: string;
  assignee?: string;
  priority?: string;
  due?: string;
  /** awaiting_info: waiting for the complainant; appeal: an appeal not yet answered. */
  flag?: string;
  from?: string;
  to?: string;
  page?: number;
}

export const COMPLAINTS_PAGE_SIZE = 25;

export function useStaffComplaints(filters: ComplaintFilters, pageSize = COMPLAINTS_PAGE_SIZE) {
  return useQuery({
    queryKey: ['staff', 'complaints', filters],
    queryFn: () =>
      api.get<Page<StaffComplaintListItem>>('/staff/complaints', {
        ...filters,
        pageSize,
      }),
    placeholderData: keepPreviousData,
  });
}

export interface DecisionResponseInput {
  complaintId: string;
  decisionTaken: string;
  decisionDate: string;
  remark?: string;
}

/** Record a signed paper decision for an assigned case awaiting its final decision. */
export function useRecordDecisionResponse() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: DecisionResponseInput) =>
      api.post<{ status: ComplaintStatus }>('/staff/complaints/decision-responses', body),
    onSuccess: () => client.invalidateQueries({ queryKey: ['staff'] }),
  });
}

export const NOTIFICATION_KINDS = [
  'NEW_COMPLAINT',
  'ASSIGNED',
  'RESOLUTION_PROPOSED',
  'RESOLUTION_APPROVED',
  'SENT_BACK',
  'REOPENED',
  'AWAITING_DECISION',
  'DECISION_MADE',
  'MORE_INVESTIGATION',
  'DUE_SOON',
  'OVERDUE',
  'INFO_RECEIVED',
  'COMMITTEE_ADDED',
  'OPINION_GIVEN',
  'APPEAL_RECEIVED',
  'CASE_ASSIGNED',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface StaffNotification {
  id: string;
  kind: NotificationKind;
  complaintId: string;
  referenceNumber: string;
  createdAt: string;
  read: boolean;
}

/** The latest notifications and how many are unread; checked every minute. */
export function useNotifications() {
  return useQuery({
    queryKey: ['staff', 'notifications'],
    queryFn: () =>
      api.background<{ items: StaffNotification[]; unread: number }>('/staff/notifications'),
    // New ones arrive through the live stream; this is only a fallback.
    refetchInterval: 5 * 60_000,
  });
}

/** Mark these notifications read, or all of them when no ids are given. */
export function useMarkNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api.post<void>('/staff/notifications/read', ids ? { ids } : {}),
    onSettled: () => client.invalidateQueries({ queryKey: ['staff', 'notifications'] }),
  });
}

/** How many cases wait for a senior manager's decision (the senior managers' menu badge). */
export function useAwaitingDecisionCount(enabled: boolean) {
  return useQuery({
    queryKey: ['staff', 'complaints', 'awaiting-decision-count'],
    queryFn: () =>
      api.background<Page<StaffComplaintListItem>>('/staff/complaints', {
        status: 'AWAITING_DECISION',
        pageSize: 1,
      }),
    select: (page) => page.total,
    enabled,
    refetchInterval: 60_000,
  });
}

/** Downloads go straight to the browser (a link), so the API can stream the file. */
export const attachmentUrl = (complaintId: string, attachmentId: string) =>
  `/api/staff/complaints/${encodeURIComponent(complaintId)}/attachments/${encodeURIComponent(attachmentId)}`;

export function useStaffComplaint(id: string, enabled = true) {
  return useQuery({
    queryKey: ['staff', 'complaint', id],
    queryFn: () => api.get<StaffComplaintDetail>(`/staff/complaints/${encodeURIComponent(id)}`),
    enabled,
    // Each fetch is an audited view; do not refetch silently.
    staleTime: Infinity,
  });
}

export interface CaseActionBody {
  action: CaseAction;
  note?: string;
  workUnitId?: string;
  assigneeId?: string;
  /** assign: committee members besides the lead; empty for one person. */
  memberIds?: string[];
  priority?: Priority;
  summary?: string;
  response?: string;
  outcome?: DecisionOutcome;
  decisionActions?: DecisionAction[];
  referredTo?: string;
}

/** A workflow step. Afterwards the case and the lists are fetched again. */
export function useCaseAction(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CaseActionBody) =>
      api.post<{ status: ComplaintStatus }>(
        `/staff/complaints/${encodeURIComponent(id)}/actions`,
        body,
      ),
    onSuccess: async (result) => {
      const now = new Date().toISOString();
      client.setQueryData(['staff', 'complaint', id], (old: StaffComplaintDetail | undefined) =>
        old
          ? {
              ...old,
              status: result.status,
              statusChangedAt: now,
            }
          : old,
      );
      client.setQueriesData(
        { queryKey: ['staff', 'complaints'] },
        (old: Page<StaffComplaintListItem> | undefined) =>
          old
            ? {
                ...old,
                items: old.items.map((complaint) =>
                  complaint.id === id
                    ? {
                        ...complaint,
                        status: result.status,
                        statusChangedAt: now,
                      }
                    : complaint,
                ),
              }
            : old,
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: ['staff', 'complaint', id], refetchType: 'active' }),
        client.invalidateQueries({ queryKey: ['staff', 'complaints'], refetchType: 'active' }),
      ]);
    },
  });
}

/** Investigation files added to a case. */
export function useAddFiles(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: File[] | { files: File[]; labels: string[] }) => {
      const files = Array.isArray(input) ? input : input.files;
      const labels = Array.isArray(input) ? files.map(() => '') : input.labels;
      const form = new FormData();
      for (const file of files) form.append('files', file);
      form.append('labels', JSON.stringify(labels));
      return api.postForm<void>(`/staff/complaints/${encodeURIComponent(id)}/attachments`, form);
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ['staff', 'complaint', id], refetchType: 'active' }),
  });
}

export function useSaveDecisionRecommendation(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (recommendation: string) =>
      api.post<void>(`/staff/complaints/${encodeURIComponent(id)}/recommendation`, {
        recommendation,
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ['staff', 'complaint', id], refetchType: 'active' }),
  });
}

/** A new priority; the target date is worked out again. */
export function useSetPriority(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (priority: Priority) =>
      api.post<{ priority: Priority; dueAt: string | null }>(
        `/staff/complaints/${encodeURIComponent(id)}/priority`,
        { priority },
      ),
    onSettled: () => client.invalidateQueries({ queryKey: ['staff'] }),
  });
}

/** A new tracking code for the complainant; returned once, never stored in clear. */
export function useNewTrackingCode(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<{ referenceNumber: string; trackingCode: string }>(
        `/staff/complaints/${encodeURIComponent(id)}/tracking-code`,
        {},
      ),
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

/** Active case officers (including legal officers) and auditors. */
export function useCommitteeCandidates(enabled = true) {
  return useQuery({
    queryKey: ['staff', 'committee-candidates'],
    queryFn: () => api.get<CommitteeCandidate[]>('/staff/complaints/committee-candidates'),
    enabled,
  });
}

export const OPINIONS = ['AGREE', 'AGREE_WITH_CONDITIONS', 'DISAGREE'] as const;
export type Opinion = (typeof OPINIONS)[number];

/** A committee member's sign-off; the case is fetched again afterwards. */
export function useGiveOpinion(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { opinion: Opinion; note?: string }) =>
      api.post<void>(`/staff/complaints/${encodeURIComponent(id)}/opinion`, body),
    onSuccess: () => client.invalidateQueries({ queryKey: ['staff', 'complaint', id] }),
  });
}

/** Active case officers a case can be assigned to. */
export function useAssignees(enabled = true) {
  return useQuery({
    queryKey: ['staff', 'assignees'],
    queryFn: () => api.get<StaffPersonRef[]>('/staff/complaints/assignees'),
    enabled,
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
  /** Names for the staff, departments and categories before / after refer to by id or code. */
  names: Record<string, string>;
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
  /** Position, e.g. "Legal officer". */
  jobTitle: string | null;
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
      api.background<Page<UserListItem>>('/staff/users', {
        status: 'reset_requested',
        pageSize: 1,
      }),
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
      jobTitle?: string | null;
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
      jobTitle?: string | null;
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
  /** Listed on the complaint form or the tip form. */
  kind: ReportKind;
  name: LocalizedName;
  isSensitive: boolean;
  committeeByDefault: boolean;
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
  /** Names in Afaan Oromo, Tigrinya, Somali and Afar. */
  nameI18n?: Partial<Record<'om' | 'ti' | 'so' | 'aa', string>>;
  isSensitive: boolean;
  committeeByDefault: boolean;
  sortOrder: number;
}

export function useSaveCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | ({ mode: 'create'; parentId?: string; kind?: ReportKind } & CategoryInput)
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

/** Organisational levels, top to bottom (BRD section 9). */
export const WORK_UNIT_LEVELS = [
  'ORGANIZATION',
  'DIRECTORATE',
  'DEPARTMENT',
  'REGION',
  'BRANCH',
  'UNIT',
] as const;
export type WorkUnitLevel = (typeof WORK_UNIT_LEVELS)[number];

export interface AdminWorkUnit {
  id: string;
  code: string;
  name: LocalizedName;
  level: WorkUnitLevel;
  /** The unit above this one; null at the top of the structure. */
  parentId: string | null;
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
  nameEn?: string;
  nameAm?: string | null;
  nameI18n?: Partial<Record<'om' | 'ti' | 'so' | 'aa', string>>;
  level?: WorkUnitLevel;
  parentId?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export function useSaveWorkUnit() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: ({ mode: 'create' } | { mode: 'update'; id: string }) & WorkUnitInput) => {
      if (input.mode === 'create') {
        const { mode: _mode, ...body } = input;
        return api.post<{ id: string; code: string }>('/staff/work-units', body);
      }
      const { mode: _mode, id, ...body } = input;
      return api.patch<{ id: string; code: string }>(`/staff/work-units/${id}`, body);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: WORK_UNITS_KEY });
      // The public complaint form caches the list for 5 minutes.
      void client.invalidateQueries({ queryKey: ['public', 'work-units'] });
    },
  });
}

// ---- Service levels ---------------------------------------------------------------------

/** Target resolution time per priority, in working days. */
export type ServiceLevels = Record<Priority, number>;
export interface Holiday {
  date: string;
  name: string;
}

const LEVELS_KEY = ['staff', 'service-levels'] as const;
const HOLIDAYS_KEY = ['staff', 'service-levels', 'holidays'] as const;

export function useServiceLevels(enabled = true) {
  return useQuery({
    queryKey: LEVELS_KEY,
    queryFn: () => api.get<ServiceLevels>('/staff/service-levels'),
    enabled,
  });
}

export function useSaveServiceLevels() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (levels: ServiceLevels) => api.put<ServiceLevels>('/staff/service-levels', levels),
    onSuccess: () => client.invalidateQueries({ queryKey: LEVELS_KEY }),
  });
}

export function useHolidays() {
  return useQuery({
    queryKey: HOLIDAYS_KEY,
    queryFn: () => api.get<Holiday[]>('/staff/service-levels/holidays'),
  });
}

export function useAddHoliday() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (holiday: Holiday) => api.post<Holiday>('/staff/service-levels/holidays', holiday),
    onSuccess: () => client.invalidateQueries({ queryKey: HOLIDAYS_KEY }),
  });
}

export function useRemoveHoliday() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (date: string) =>
      api.delete(`/staff/service-levels/holidays/${encodeURIComponent(date)}`),
    onSuccess: () => client.invalidateQueries({ queryKey: HOLIDAYS_KEY }),
  });
}

/** What each role may do (US-047). Administrators' row is locked. */
export interface RolePermissions {
  permissions: StaffPermission[];
  roles: { role: StaffRole; granted: StaffPermission[]; locked: StaffPermission[] }[];
}

export type RolePermissionsInput = Record<
  'TEAM_LEAD' | 'CASE_OFFICER' | 'AUDITOR' | 'SENIOR_MANAGER' | 'LAWYER',
  StaffPermission[]
>;

const ROLE_PERMISSIONS_KEY = ['staff', 'role-permissions'] as const;

export function useRolePermissions() {
  return useQuery({
    queryKey: ROLE_PERMISSIONS_KEY,
    queryFn: () => api.get<RolePermissions>('/staff/role-permissions'),
  });
}

export function useSaveRolePermissions() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RolePermissionsInput) =>
      api.put<RolePermissions>('/staff/role-permissions', input),
    onSuccess: (saved) => {
      client.setQueryData(ROLE_PERMISSIONS_KEY, saved);
      // Menus of anyone signed in elsewhere follow on their next request; ours right away.
      void client.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}

export const SMS_REQUESTS = ['TIP', 'COMPLAINT', 'STATUS', 'HELP', 'IGNORED'] as const;
export type SmsRequest = (typeof SMS_REQUESTS)[number];

/** How SMS went in one period. Counts only: no numbers or text. */
export interface SmsPeriod {
  days: number;
  /** Ignored messages by reason. */
  ignored: { REPEAT: number; HOURLY_LIMIT: number };
  received: Record<SmsRequest, number>;
  replies: number;
  updates: number;
  delivery: { delivered: number; failed: number; pending: number; waiting: number };
}

export interface SmsStatus {
  enabled: boolean;
  shortCode: string | null;
  connectedSince: string | null;
  problem: { kind: 'UNREACHABLE' | 'BIND_REFUSED'; at: string } | null;
  periods: SmsPeriod[];
}

/** The SMS link and message counts, for administrators. */
export function useSmsStatus() {
  return useQuery({
    queryKey: ['staff', 'sms', 'status'],
    queryFn: () => api.get<SmsStatus>('/staff/sms/status'),
    refetchInterval: 60_000,
  });
}
