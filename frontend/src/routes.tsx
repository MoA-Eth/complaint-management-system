import { Navigate, type RouteObject } from 'react-router';
import { PublicLayout } from '@/layouts/PublicLayout';
import { StaffLanguage } from '@/layouts/StaffLanguage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PageLoading } from '@/pages/PageLoading';
import { RouteErrorPage } from '@/pages/RouteErrorPage';

// Public portal and staff workspace side by side: "/" is the public start page, "/dashboard" the
// staff one. Pages load on demand: the public start page
// stays small on slow mobile connections, and complainants never download the staff workspace.
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    // Shown for a moment when the first page opened is a lazy-loaded one.
    HydrateFallback: PageLoading,
    children: [
      {
        // A page that fails keeps the header and footer; only the page area shows the problem.
        errorElement: <RouteErrorPage nested />,
        children: [
          // The start page draws its own full-width bands, so the layout leaves its width alone.
          { index: true, element: <HomePage />, handle: { fullBleed: true } },
          // The start page offers both kinds; old links to the choice page land there.
          { path: 'complaints/new', element: <Navigate to="/" replace /> },
          {
            path: 'complaints/new/:kind',
            // The form draws its own header band and cards.
            handle: { fullBleed: true },
            lazy: async () => ({
              Component: (await import('@/pages/SubmitComplaintPage')).SubmitComplaintPage,
            }),
          },
          {
            path: 'complaints/submitted',
            handle: { fullBleed: true },
            lazy: async () => ({
              Component: (await import('@/pages/ComplaintSubmittedPage')).ComplaintSubmittedPage,
            }),
          },
          {
            path: 'complaints/track',
            handle: { fullBleed: true },
            lazy: async () => ({
              Component: (await import('@/pages/TrackComplaintPage')).TrackComplaintPage,
            }),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
  {
    // The staff workspace and its sign-in pages, at the top of the site beside the public pages.
    element: <StaffLanguage />,
    errorElement: <RouteErrorPage />,
    HydrateFallback: PageLoading,
    children: [
      {
        // Sign-in and first password: no menu.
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
            // A page that fails keeps the menu; only the page area shows the problem.
            errorElement: <RouteErrorPage nested home="/dashboard" />,
            children: [
              {
                path: 'dashboard',
                lazy: async () => ({
                  Component: (await import('@/pages/staff/DashboardPage')).DashboardPage,
                }),
              },
              // Each group is limited to the roles that may use it. The API enforces this too;
              // these just explain it.
              {
                lazy: async () => ({
                  Component: (await import('@/layouts/StaffLayout')).CaseAccess,
                }),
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
                  Component: (await import('@/layouts/StaffLayout')).DecisionResponseAccess,
                }),
                children: [
                  {
                    path: 'decision-response',
                    lazy: async () => ({
                      Component: (await import('@/pages/staff/DecisionResponsePage'))
                        .DecisionResponsePage,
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
                lazy: async () => ({
                  Component: (await import('@/layouts/StaffLayout')).AdminOnly,
                }),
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
                      Component: (await import('@/pages/staff/ServiceLevelsPage'))
                        .ServiceLevelsPage,
                    }),
                  },
                  {
                    path: 'settings/roles',
                    lazy: async () => ({
                      Component: (await import('@/pages/staff/RolesPage')).RolesPage,
                    }),
                  },
                  {
                    path: 'settings/work-units',
                    lazy: async () => ({
                      Component: (await import('@/pages/staff/WorkUnitsPage')).WorkUnitsPage,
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
            ],
          },
        ],
      },
    ],
  },
];
