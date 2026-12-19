import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useLogout, useMe, type StaffUser } from '@/api/auth';
import { Icon, type IconName } from '@/components/staff/Icon';
import { isRecord } from '@/lib/guards';
import { PageLoading } from '@/pages/PageLoading';
import { RouteErrorPage } from '@/pages/RouteErrorPage';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
  children?: { to: string; label: string }[];
}

function useNavItems(user: StaffUser): { work: NavItem[]; admin: NavItem[] } {
  const { t } = useTranslation();
  return {
    work: [
      { to: '/app', label: t('staffNav.dashboard'), icon: 'dashboard', end: true },
      { to: '/app/complaints', label: t('staffNav.complaints'), icon: 'inbox' },
    ],
    admin:
      user.role === 'ADMIN'
        ? [
            { to: '/app/audit', label: t('staffNav.audit'), icon: 'audit' },
            {
              to: '/app/settings',
              label: t('staffNav.settings'),
              icon: 'settings',
              children: [
                { to: '/app/settings/users', label: t('staffNav.users') },
                { to: '/app/settings/categories', label: t('staffNav.categories') },
                { to: '/app/settings/work-units', label: t('staffNav.workUnits') },
              ],
            },
          ]
        : [],
  };
}

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `mx-3 flex items-center gap-3 rounded-lg px-3 py-2 text-base no-underline hover:bg-nav-hover focus-visible:!text-ink ${
    isActive ? 'bg-nav-active !text-nav-active-text font-bold' : '!text-nav-text'
  }`;

const subItemClass = ({ isActive }: { isActive: boolean }) =>
  `mx-3 mt-0.5 block rounded-lg py-1.5 pr-3 pl-11 text-base no-underline hover:bg-nav-hover focus-visible:!text-ink ${
    isActive ? 'bg-nav-active !text-nav-active-text font-bold' : '!text-nav-text'
  }`;

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map((item) => (
        <li key={item.to}>
          <NavLink
            to={item.to}
            end={item.end ?? Boolean(item.children)}
            className={itemClass}
            onClick={onNavigate}
          >
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
          {item.children && (
            <ul>
              {item.children.map((child) => (
                <li key={child.to}>
                  <NavLink to={child.to} className={subItemClass} onClick={onNavigate}>
                    {child.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function SideNav({ user, onNavigate }: { user: StaffUser; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { work, admin } = useNavItems(user);
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="flex h-full flex-col">
      <nav aria-label={t('staffNav.label')} className="flex-1 py-4">
        <NavList items={work} onNavigate={onNavigate} />
        {admin.length > 0 && (
          <>
            <p className="text-nav-muted mt-6 mb-1 px-6 text-xs font-bold tracking-wider uppercase">
              {t('staffNav.administration')}
            </p>
            <NavList items={admin} onNavigate={onNavigate} />
          </>
        )}
      </nav>
      <div className="border-nav-rule border-t px-4 py-4">
        <p className="leading-tight font-bold break-words">{user.fullName}</p>
        <p className="text-nav-muted text-sm break-all">{user.email}</p>
        <p className="text-nav-muted text-sm">{t(`roles.${user.role}`)}</p>
        <div className="mt-3 flex flex-col items-start gap-1 text-base">
          <Link
            to="/app/change-password"
            onClick={onNavigate}
            className="!text-nav-text hover:!text-nav-text focus-visible:!text-ink inline-flex items-center gap-2"
          >
            <Icon name="key" className="size-4" />
            {t('staffNav.changePassword')}
          </Link>
          <Button
            onPress={() =>
              logout.mutate(undefined, {
                onSettled: () => void navigate('/app/login', { replace: true }),
              })
            }
            isDisabled={logout.isPending}
            className="text-nav-text data-[focus-visible]:bg-focus data-[focus-visible]:text-ink inline-flex cursor-default items-center gap-2 underline underline-offset-2 outline-none"
          >
            <Icon name="logout" className="size-4" />
            {t('staffNav.signOut')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Brand({ onDark = false }: { onDark?: boolean }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/app"
      className={`${onDark ? '!text-nav-text' : '!text-ink'} focus-visible:!text-ink flex items-center gap-3 no-underline`}
    >
      <img src="/moa-logo.png" alt="" width={36} height={36} className="size-9" />
      <span className="leading-tight">
        <span className="block text-base font-bold">{t('common.serviceName')}</span>
        <span className={`${onDark ? 'text-nav-muted' : 'text-ink-muted'} block text-sm`}>
          {t('staffNav.workspace')}
        </span>
      </span>
    </Link>
  );
}

function BrandStripe() {
  return (
    <div aria-hidden className="flex h-1">
      <span className="bg-logo-yellow flex-1" />
      <span className="bg-logo-green flex-1" />
      <span className="bg-logo-blue flex-1" />
    </div>
  );
}

/**
 * Staff workspace: side menu on wide screens, a menu drawer on phones. Everything inside needs a
 * signed-in user who has chosen their own password.
 */
export function StaffLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const me = useMe();
  const [menuOpen, setMenuOpen] = useState(false);

  if (me.isPending) return <PageLoading />;
  if (me.isError) return <RouteErrorPage />;
  if (!me.data) {
    const next = location.pathname + location.search;
    return <Navigate to={`/app/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (me.data.user.mustChangePassword) return <Navigate to="/app/change-password" replace />;

  const { user } = me.data;
  return (
    <div className="bg-page min-h-screen text-base lg:flex">
      <a
        href="#main-content"
        className="focus:bg-focus focus:text-ink sr-only focus:not-sr-only focus:fixed focus:top-0 focus:left-0 focus:z-50 focus:p-3"
      >
        {t('common.skipToContent')}
      </a>

      {/* Wide screens: fixed side menu */}
      <aside className="bg-nav text-nav-text border-nav-rule hidden w-64 shrink-0 flex-col border-r lg:sticky lg:top-0 lg:flex lg:h-screen">
        <BrandStripe />
        <div className="border-nav-rule border-b px-4 py-4">
          <Brand onDark />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SideNav user={user} />
        </div>
      </aside>

      {/* Phones and tablets: top bar with a menu drawer */}
      <header className="border-rule bg-surface sticky top-0 z-30 border-b lg:hidden">
        <BrandStripe />
        <div className="flex items-center justify-between gap-3 px-4 py-2">
          <Brand />
          <Button
            onPress={() => setMenuOpen(true)}
            aria-label={t('staffNav.openMenu')}
            className="data-[focus-visible]:bg-focus border-ink inline-flex h-10 cursor-default items-center gap-2 border-2 px-3 font-semibold outline-none"
          >
            <Icon name="menu" />
            {t('staffNav.menu')}
          </Button>
        </div>
      </header>
      <ModalOverlay
        isOpen={menuOpen}
        onOpenChange={setMenuOpen}
        isDismissable
        className="fixed inset-0 z-50 bg-[rgba(11,12,12,0.55)] lg:hidden"
      >
        <Modal className="bg-nav text-nav-text fixed inset-y-0 left-0 w-[min(20rem,85vw)] overflow-y-auto shadow-[4px_0_0_rgba(0,0,0,0.15)]">
          <Dialog aria-label={t('staffNav.label')} className="flex h-full flex-col outline-none">
            <BrandStripe />
            <div className="border-nav-rule flex items-center justify-between border-b px-4 py-3">
              <Brand onDark />
              <Button
                onPress={() => setMenuOpen(false)}
                aria-label={t('staffNav.closeMenu')}
                className="data-[focus-visible]:bg-focus data-[focus-visible]:text-ink inline-flex size-10 cursor-default items-center justify-center outline-none"
              >
                <Icon name="close" />
              </Button>
            </div>
            <SideNav user={user} onNavigate={() => setMenuOpen(false)} />
          </Dialog>
        </Modal>
      </ModalOverlay>

      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        <div className="mx-auto w-full max-w-[80rem] px-4 py-6 sm:px-8 sm:py-8">
          {isRecord(location.state) && location.state.flash === 'passwordChanged' && (
            <output className="border-brand mb-6 block border-l-8 bg-[#e6f1ec] px-4 py-3">
              {t('password.changed')}
            </output>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
}

/** Wraps administrator-only pages. Officers who follow a link get a clear message, not a crash. */
export function AdminOnly() {
  const { t } = useTranslation();
  const me = useMe();
  if (me.data?.user.role !== 'ADMIN') {
    return (
      <section>
        <h1 className="text-2xl font-bold sm:text-3xl">{t('staffErrors.forbiddenTitle')}</h1>
        <p className="mt-3">{t('staffErrors.forbiddenBody')}</p>
        <p className="mt-3">
          <Link to="/app">{t('staffErrors.backToDashboard')}</Link>
        </p>
      </section>
    );
  }
  return <Outlet />;
}
