import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './client';
import { ME_KEY } from './keys';

export const STAFF_ROLES = [
  'TEAM_LEAD',
  'CASE_OFFICER',
  'ADMIN',
  'AUDITOR',
  'SENIOR_MANAGER',
  'LAWYER',
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** What a role may do besides its case steps, in the order the settings screen lists them. */
export const STAFF_PERMISSIONS = [
  'VIEW_DASHBOARD',
  'VIEW_REPORTS',
  'VIEW_AUDIT_LOG',
  'READ_ALL_CASES',
  'SEE_REPORTER_IDENTITY',
  'ADD_NOTES',
  'JOIN_COMMITTEE',
  'RECORD_PAPER_DECISION',
  'AWAITING_DECISION_MENU',
] as const;
export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export interface StaffUser {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  /** Set per role by administrators; applies on the next request. */
  permissions: StaffPermission[];
  /** Case officers' work unit. */
  workUnitId: string | null;
  mustChangePassword: boolean;
}

export interface Me {
  user: StaffUser;
  sessionExpiresAt: string;
  /** Shortest password allowed (server setting). */
  passwordMinLength?: number;
}

export { ME_KEY };

/** The signed-in staff member, or null when nobody is signed in. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api.get<Me>('/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => api.post<Me>('/auth/login', body),
    onSuccess: (me) => {
      // Start clean: nothing cached from a previous user survives.
      client.clear();
      client.setQueryData(ME_KEY, me);
    },
  });
}

/** "Forgot password": the answer is the same whether or not the address has an account. */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: { email: string }) => api.post<void>('/auth/forgot-password', body),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/auth/logout'),
    onSettled: () => {
      client.clear();
      client.setQueryData(ME_KEY, null);
    },
  });
}

export function useChangePassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) =>
      api.post<Me>('/auth/change-password', body),
    onSuccess: (me) => client.setQueryData(ME_KEY, me),
  });
}
