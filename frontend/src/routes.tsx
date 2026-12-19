import type { RouteObject } from 'react-router';
import { PublicLayout } from '@/layouts/PublicLayout';
import { StaffLayout } from '@/layouts/StaffLayout';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PageLoading } from '@/pages/PageLoading';
import { RouteErrorPage } from '@/pages/RouteErrorPage';
import { StaffHomePage } from '@/pages/StaffHomePage';

// Public portal at "/", staff workspace under "/app". The complaint pages (and the form
// components they use) load on demand, so the start page stays small on slow mobile connections.
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <RouteErrorPage />,
    // Shown for a moment when the first page opened is a lazy-loaded one.
    HydrateFallback: PageLoading,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'complaints/new',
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
    path: '/app',
    element: <StaffLayout />,
    errorElement: <RouteErrorPage />,
    children: [{ index: true, element: <StaffHomePage /> }],
  },
];
