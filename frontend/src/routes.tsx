import { redirect, type RouteObject } from 'react-router';
import { PublicLayout } from '@/layouts/PublicLayout';
import { StaffLanguage } from '@/layouts/StaffLanguage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PageLoading } from '@/pages/PageLoading';
import { RouteErrorPage } from '@/pages/RouteErrorPage';

// Public portal at "/", staff workspace under "/app". Pages load on demand: the public start page
// stays small on slow mobile connections, and complainants never download the staff workspace.
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    // Shown for a moment when the first page opened is a lazy-loaded one.
    HydrateFallback: PageLoading,
    children: [
      // The start page draws its own full-width bands, so the layout leaves its width alone.
      { index: true, element: <HomePage />, handle: { fullBleed: true } },
      {
        path: 'complaints/new',
        lazy: async () => ({
          Component: (await import('@/pages/ReportChoicePage')).ReportChoicePage,
        }),
      },
      {
        path: 'complaints/new/:kind',
        lazy: async () => ({
          Component: (await import('@/pages/SubmitComplaintPage')).SubmitComplaintPage,
        }),
      },
      {
        path: 'complaints/submitted',
        lazy: async () => ({
          Component: (await import('@/pages/ComplaintSubmittedPage')).ComplaintSubmittedPage,
        }),
      },
      {
        path: 'complaints/track',
        lazy: async () => ({
          Component: (await import('@/pages/TrackComplaintPage')).TrackComplaintPage,
        }),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    // Staff sign-in sits at the top of the site (/login), outside the workspace, with no menu.
    element: <StaffLanguage />,
    errorElement: <RouteErrorPage />,
    HydrateFallback: PageLoading,
    children: [
      {
        lazy: async () => ({
          Component: (await import('@/layouts/StaffAuthLayout')).StaffAuthLayout,
        }),
        children: [
          {
            path: 'login',
            lazy: async () => ({ Component: (await import('@/pages/staff/LoginPage')).LoginPage }),
          },
          {
            path: 'forgot-password',
            lazy: async () => ({
              Component: (await import('@/pages/staff/ForgotPasswordPage')).ForgotPasswordPage,
            }),
          },
        ],
      },
    ],
  },
  {
    path: '/app',
    element: <StaffLanguage />,
    errorElement: <RouteErrorPage />,
    HydrateFallback: PageLoading,
    children: [
      // The old sign-in addresses still work: saved links and bookmarks move to the new ones.
      { path: 'login', loader: ({ request }) => redirect(`/login${new URL(request.url).search}`) },
      { path: 'forgot-password', loader: () => redirect('/forgot-password') },
      {
        // First password: no menu.
        lazy: async () => ({
          Component: (await import('@/layouts/StaffAuthLayout')).StaffAuthLayout,
        }),
        children: [
          {
            path: 'change-password',
            lazy: async () => ({
              Component: (await import('@/pages/staff/ChangePasswordPage')).ChangePasswordPage,
            }),
          },
        ],
      },
      {
        // Everything else needs a signed-in staff member.
        lazy: async () => ({ Component: (await import('@/layouts/StaffLayout')).StaffLayout }),
        children: [
          {
            index: true,
            lazy: async () => ({
              Component: (await import('@/pages/staff/DashboardPage')).DashboardPage,
            }),
          },
          // Each group is limited to the roles that may use it. The API enforces this too;
          // these just explain it.
          {
            lazy: async () => ({ Component: (await import('@/layouts/StaffLayout')).CaseAccess }),
            children: [
              {
                path: 'complaints',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/ComplaintsPage')).ComplaintsPage,
                }),
              },
              {
                path: 'complaints/:id',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/ComplaintDetailPage'))
                    .ComplaintDetailPage,
                }),
              },
            ],
          },
          {
            lazy: async () => ({
              Component: (await import('@/layouts/StaffLayout')).ReportsAccess,
            }),
            children: [
              {
                path: 'reports',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/ReportsPage')).ReportsPage,
                }),
              },
            ],
          },
          {
            lazy: async () => ({
              Component: (await import('@/layouts/StaffLayout')).AuditLogAccess,
            }),
            children: [
              {
                path: 'audit',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/AuditLogPage')).AuditLogPage,
                }),
              },
            ],
          },
          {
            lazy: async () => ({ Component: (await import('@/layouts/StaffLayout')).AdminOnly }),
            children: [
              {
                path: 'settings',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/SettingsPage')).SettingsPage,
                }),
              },
              {
                path: 'settings/users',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/UsersPage')).UsersPage,
                }),
              },
              {
                path: 'settings/service-levels',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/ServiceLevelsPage')).ServiceLevelsPage,
                }),
              },
              {
                path: 'settings/roles',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/RolesPage')).RolesPage,
                }),
              },
              {
                path: 'settings/categories',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/CategoriesPage')).CategoriesPage,
                }),
              },
            ],
          },
          {
            path: '*',
            lazy: async () => ({
              Component: (await import('@/pages/staff/StaffNotFoundPage')).StaffNotFoundPage,
            }),
          },
        ],
      },
    ],
  },
];
