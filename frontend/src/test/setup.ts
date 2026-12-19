import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import '@/i18n';

// Pages are lazy-loaded routes. Import them up front so Vite compiles them during setup,
// not inside a test's time limit; route lazy() then resolves from the module cache.
await Promise.all([
  import('@/pages/SubmitComplaintPage'),
  import('@/pages/ComplaintSubmittedPage'),
  import('@/pages/TrackComplaintPage'),
  import('@/layouts/StaffLayout'),
  import('@/layouts/StaffAuthLayout'),
  import('@/pages/staff/LoginPage'),
  import('@/pages/staff/ChangePasswordPage'),
  import('@/pages/staff/DashboardPage'),
  import('@/pages/staff/ComplaintsPage'),
  import('@/pages/staff/ComplaintDetailPage'),
  import('@/pages/staff/AuditLogPage'),
  import('@/pages/staff/SettingsPage'),
  import('@/pages/staff/UsersPage'),
  import('@/pages/staff/CategoriesPage'),
  import('@/pages/staff/StaffNotFoundPage'),
]);

configure({ asyncUtilTimeout: 3000 });
