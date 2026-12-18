import { Outlet } from 'react-router';

export function StaffLayout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <span className="font-semibold">Complaint Management System: Staff</span>
      </header>
      <main className="px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
