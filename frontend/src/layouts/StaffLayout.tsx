import { CompactFieldsContext } from '@/components/ui/fieldSize';
import { useCallback, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Dialog,
  Input,
  Label,
  Menu,
  MenuItem,
  MenuTrigger,
  Modal,
  ModalOverlay,
  Popover,
  SearchField,
} from 'react-aria-components';
import { NotificationBell } from '@/components/staff/NotificationBell';
import { useLiveNotifications } from '@/features/notifications/useLiveNotifications';
import { ToastRegion } from '@/components/staff/Toasts';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useLogout, useMe, type StaffRole, type StaffUser } from '@/api/auth';
import { useAwaitingDecisionCount, useResetRequestCount } from '@/api/staff';
import { IconButton, SmallButton } from '@/components/staff/controls';
import { fieldStates } from '@/components/ui/fieldStyles';
import { Icon, type IconName } from '@/components/staff/Icon';
import { ToolbarSlotContext } from '@/features/lists/PageToolbar';
import {
  ADMIN_ROLES,
  can,
  CASE_READERS,
  EXECUTIVES,
  hasCommitteeMenu,
  ownCasesOnly,
} from '@/features/staff/permissions';
import { isRecord } from '@/lib/guards';
import { PageLoading } from '@/pages/PageLoading';
import { RouteErrorPage } from '@/pages/RouteErrorPage';

interface NavItem {
  to: string;
  /** A filtered view of the page, e.g. "status=AWAITING_DECISION". */
  search?: string;
  label: string;
  icon: IconName;
  end?: boolean;
  children?: { to: string; label: string; badge?: Badge }[];
  badge?: Badge;
}

/** A count beside a menu link, e.g. password requests waiting. */
interface Badge {
  count: number;
  label: string;
}

function NavBadge({ badge }: { badge?: Badge }) {
  if (!badge || badge.count === 0) return null;
  return (
    <>
      {' '}
      <span
        aria-hidden="true"
        className="bg-brand ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold text-white"
      >
        {badge.count}
      </span>
      <span className="sr-only">({badge.label})</span>
    </>
  );
}

function useNavItems(user: StaffUser): { work: NavItem[]; admin: NavItem[] } {
  const { t } = useTranslation();
  const resetRequests = useResetRequestCount(user.role === 'ADMIN').data ?? 0;
  const executive = EXECUTIVES.includes(user.role);
  const awaiting = useAwaitingDecisionCount(executive).data ?? 0;
  const requestsBadge = {
    count: resetRequests,
    label: t('staffNav.resetRequests', { count: resetRequests }),
  };
  return {
    work: [
      ...(can(user, 'VIEW_DASHBOARD')
        ? [
            {
              to: '/dashboard',
              label: t('staffNav.dashboard'),
              icon: 'dashboard' as const,
              end: true,
            },
          ]
        : []),
      ...(executive
        ? [
            {
              to: '/complaints',
              search: 'status=AWAITING_DECISION',
              label: t('staffNav.awaitingDecision'),
              icon: 'check' as const,
              badge: {
                count: awaiting,
                label: t('staffNav.awaitingDecisionCount', { count: awaiting }),
              },
            },
          ]
        : []),
      ...(CASE_READERS.includes(user.role)
        ? [
            {
              to: '/complaints',
              label: t(ownCasesOnly(user) ? 'staffNav.myCases' : 'staffNav.complaints'),
              icon: 'inbox' as const,
            },
          ]
        : []),
      ...(hasCommitteeMenu(user)
        ? [
            {
              to: '/complaints',
              search: 'assignee=me',
              label: t('staffNav.myCommitteeCases'),
              icon: 'check' as const,
            },
          ]
        : []),
      ...(can(user, 'VIEW_REPORTS')
        ? [{ to: '/reports', label: t('staffNav.reports'), icon: 'report' as const }]
        : []),
    ],
    admin: [
      ...(can(user, 'VIEW_AUDIT_LOG')
        ? [{ to: '/audit', label: t('staffNav.audit'), icon: 'audit' as const }]
        : []),
      ...(user.role === 'ADMIN'
        ? [
            {
              to: '/settings',
              label: t('staffNav.settings'),
              icon: 'settings' as const,
              badge: requestsBadge,
              children: [
                { to: '/settings/users', label: t('staffNav.users'), badge: requestsBadge },
                { to: '/settings/categories', label: t('staffNav.categories') },
                { to: '/settings/service-levels', label: t('staffNav.serviceLevels') },
                { to: '/settings/roles', label: t('staffNav.roles') },
              ],
            },
          ]
        : []),
    ],
  };
}

/** Menu links: the current page is a pale blue pill; the rest darken on hover. */
const navFocus = 'focus-visible:!outline-offset-0';

const itemClass = ({ isActive }: { isActive: boolean }) =>
  `mx-3 flex h-10 items-center gap-3 rounded-[5px] px-3 text-base !no-underline transition-colors ${navFocus} ${
    isActive
      ? 'bg-nav-active !text-nav-active-text font-semibold'
      : '!text-nav-text hover:bg-nav-hover hover:!text-nav-strong'
  }`;

/** Sub-pages hang off a thin line; the current one is bold, with a dark marker on the line. */
const subItemClass = ({ isActive }: { isActive: boolean }) =>
  `-ml-px block border-l-2 py-2 pr-3 pl-4 text-base !no-underline transition-colors ${navFocus} ${
    isActive
      ? 'border-nav-strong font-semibold !text-nav-strong'
      : 'border-transparent !text-nav-text hover:!text-nav-strong'
  }`;

/**
 * A section with sub-pages (Settings) starts folded. It opens when you go to the section or one of
 * its pages, and its chevron opens or folds it without leaving the page.
 */
function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const baseId = useId();
  // Two links to one page (all complaints, and a filtered view): only the one in view is current.
  const query = new URLSearchParams(search);
  const showsFilter = (filter: string) =>
    [...new URLSearchParams(filter)].every(([key, value]) => query.get(key) === value);
  const matchesView = (item: NavItem) =>
    item.search
      ? showsFilter(item.search)
      : !items.some((other) => other.to === item.to && other.search && showsFilter(other.search));
  // What the person chose with a chevron; until then a section is open only while you are in it.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  // On a sub-page the section keeps its pill too, so the menu shows both levels.
  const inSection = (item: NavItem) =>
    item.children?.some((c) => pathname === c.to || pathname.startsWith(`${c.to}/`)) ?? false;
  const isOpen = (item: NavItem) => chosen[item.to] ?? (inSection(item) || pathname === item.to);
  const setOpen = (item: NavItem, open: boolean) =>
    setChosen((current) => ({ ...current, [item.to]: open }));

  return (
    <ul className="space-y-1">
      {items.map((item, index) => (
        <li key={item.search ? `${item.to}?${item.search}` : item.to} className="relative">
          <NavLink
            to={item.search ? `${item.to}?${item.search}` : item.to}
            end={item.end ?? Boolean(item.children)}
            className={({ isActive }) =>
              `${itemClass({ isActive: (isActive && matchesView(item)) || inSection(item) })} ${item.children ? 'pr-12' : ''}`
            }
            onClick={() => {
              if (item.children) setOpen(item, true);
              onNavigate?.();
            }}
          >
            <Icon name={item.icon} />
            {item.label}
            {!isOpen(item) && <NavBadge badge={item.badge} />}
          </NavLink>
          {item.children && (
            <Button
              aria-label={t('staffNav.subPages', { name: item.label })}
              aria-expanded={isOpen(item)}
              aria-controls={`${baseId}-${index}`}
              onPress={() => setOpen(item, !isOpen(item))}
              className="text-nav-muted data-[hovered]:text-nav-strong data-[focus-visible]:outline-focus-ring absolute top-1 right-4 inline-flex size-8 cursor-default items-center justify-center rounded-[4px] outline-none data-[focus-visible]:outline-2 data-[hovered]:bg-black/5"
            >
              <Icon
                name="chevronRight"
                className={`size-4 transition-transform ${isOpen(item) ? 'rotate-90' : ''}`}
              />
            </Button>
          )}
          {item.children && isOpen(item) && (
            <ul
              id={`${baseId}-${index}`}
              className="border-nav-rule mt-1 mr-3 ml-[2.375rem] border-l"
            >
              {item.children.map((child) => (
                <li key={child.to}>
                  <NavLink
                    to={child.to}
                    className={(state) => `${subItemClass(state)} flex items-center gap-2`}
                    onClick={onNavigate}
                  >
                    {child.label}
                    <NavBadge badge={child.badge} />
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

  return (
    <div className="flex h-full flex-col">
      <nav aria-label={t('staffNav.label')} className="flex-1 py-4">
        <NavList items={work} onNavigate={onNavigate} />
        {admin.length > 0 && (
          <>
            <p className="text-nav-muted mt-6 mb-2 px-6 text-xs font-semibold tracking-wider uppercase">
              {t('staffNav.administration')}
            </p>
            <NavList items={admin} onNavigate={onNavigate} />
          </>
        )}
      </nav>
      <div className="border-nav-rule border-t p-3">
        <UserMenu user={user} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts;
  return letters.map((part) => part.charAt(0).toUpperCase()).join('');
}

/** The service name, and under it the signed-in person's role, so each role sees where it is. */
function Brand({ role, onDark = false }: { role: StaffRole; onDark?: boolean }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/dashboard"
      className={`${onDark ? `!text-nav-strong ${navFocus}` : '!text-ink'} flex items-center gap-3 rounded-[3px] !no-underline`}
    >
      <img src="/moa-logo.png" alt="" width={36} height={36} className="size-9" />
      <span className="leading-tight">
        <span className="block text-base font-bold">{t('common.serviceName')}</span>
        <span className={`${onDark ? 'text-nav-muted' : 'text-ink-muted'} block text-sm`}>
          {t(`roles.${role}`)}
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

interface Crumb {
  label: string;
  to?: string;
}

/** Where the page sits in the menu, e.g. "Settings › Users", with "Details" for a record. */
function useCrumbs(user: StaffUser): Crumb[] {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { work, admin } = useNavItems(user);
  const under = (to: string) => pathname === to || pathname.startsWith(`${to}/`);
  const path = pathname.replace(/\/+$/, '') || '/';

  if (path === '/change-password') return [{ label: t('staffNav.changePassword') }];
  for (const item of [...work, ...admin]) {
    const child = item.children?.find((c) => under(c.to));
    const crumbs: Crumb[] = [{ label: item.label, to: item.to }];
    let last = item.to;
    if (child) {
      crumbs.push({ label: child.label, to: child.to });
      last = child.to;
    } else if (item.end ? path !== item.to : !under(item.to)) {
      continue;
    }
    if (path !== last) crumbs.push({ label: t('staffNav.details') });
    return crumbs.map((crumb, i) => (i === crumbs.length - 1 ? { label: crumb.label } : crumb));
  }
  return [];
}

function Breadcrumbs({ user }: { user: StaffUser }) {
  const { t } = useTranslation();
  const crumbs = useCrumbs(user);
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label={t('staffNav.breadcrumb')} className="min-w-0">
      <ol className="flex flex-wrap items-center gap-x-1.5 text-sm">
        {crumbs.map((crumb, i) => (
          <li key={crumb.label} className="flex items-center gap-1.5">
            {i > 0 && <Icon name="chevronRight" className="text-ink-muted size-3.5" />}
            {crumb.to ? (
              <Link to={crumb.to} className="!text-ink-muted hover:!text-ink">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink font-semibold">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Search complaints from any staff page: Enter opens the inbox with that search. List pages put
 * their own search and filters here instead (PageToolbar).
 */
function QuickSearch() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  return (
    <SearchField
      value={value}
      onChange={setValue}
      onSubmit={(typed) => {
        const query = typed.trim();
        if (!query) return;
        setValue('');
        void navigate(`/complaints?q=${encodeURIComponent(query)}`);
      }}
      className="max-w-3xl min-w-0 flex-1"
    >
      <Label className="sr-only">{t('staffNav.quickSearch')}</Label>
      <div className="relative">
        <Icon
          name="search"
          className="text-ink-muted pointer-events-none absolute top-2.5 left-3 size-5"
        />
        <Input
          placeholder={t('staffNav.quickSearchPlaceholder')}
          className={`block h-10 w-full pr-3 pl-10 text-base ${fieldStates(false)} [&::-webkit-search-cancel-button]:hidden`}
        />
      </div>
    </SearchField>
  );
}

const menuItemClass =
  'text-ink data-[focused]:bg-ghost-hover flex cursor-default items-center gap-2.5 px-3 py-2 text-sm outline-none';

/**
 * The signed-in person at the foot of the menu: initials, name and role on one row. Pressing it
 * opens a menu with the email address and the account actions.
 */
function UserMenu({ user, onNavigate }: { user: StaffUser; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const logout = useLogout();
  const navigate = useNavigate();
  const role = t(`roles.${user.role}`);
  return (
    <MenuTrigger>
      <Button
        aria-label={t('staffNav.accountMenu', { name: user.fullName })}
        className="data-[hovered]:bg-nav-hover data-[pressed]:bg-nav-hover data-[focus-visible]:outline-focus-ring flex w-full cursor-default items-center gap-3 rounded-[5px] p-2 text-left outline-none data-[focus-visible]:outline-2"
      >
        <span
          aria-hidden
          className="bg-nav-active text-nav-strong inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
        >
          {initials(user.fullName)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-nav-strong block truncate text-sm leading-tight font-semibold">
            {user.fullName}
          </span>
          <span className="text-nav-muted block truncate text-xs">{role}</span>
        </span>
        <Icon name="chevronUpDown" className="text-nav-muted size-4" />
      </Button>
      <Popover
        placement="top start"
        offset={6}
        className="border-line bg-surface w-(--trigger-width) min-w-60 rounded-[var(--radius-card)] border py-1 shadow-[0_12px_32px_rgba(25,33,43,0.18)]"
      >
        <div className="border-rule mb-1 border-b px-3 pt-2 pb-3">
          <p className="text-sm font-semibold break-words">{user.fullName}</p>
          <p className="text-ink-muted text-xs break-all">{user.email}</p>
          <p className="text-ink-muted text-xs">{role}</p>
        </div>
        <Menu
          aria-label={t('staffNav.accountMenu', { name: user.fullName })}
          className="outline-none"
          onAction={(key) => {
            if (key === 'password') {
              onNavigate?.();
              void navigate('/change-password');
            } else if (key === 'signOut') {
              logout.mutate(undefined, {
                onSettled: () => void navigate('/login', { replace: true }),
              });
            }
          }}
        >
          <MenuItem
            id="password"
            textValue={t('staffNav.changePassword')}
            className={menuItemClass}
          >
            <Icon name="key" className="text-ink-muted size-4" />
            {t('staffNav.changePassword')}
          </MenuItem>
          <MenuItem
            id="public"
            href="/"
            target="_blank"
            rel="noopener"
            textValue={t('staffNav.publicSite')}
            className={menuItemClass}
          >
            <Icon name="external" className="text-ink-muted size-4" />
            {t('staffNav.publicSite')}{' '}
            <span className="sr-only">{t('staffNav.opensInNewTab')}</span>
          </MenuItem>
          <MenuItem
            id="signOut"
            textValue={t('staffNav.signOut')}
            isDisabled={logout.isPending}
            className={`${menuItemClass} border-rule mt-1 border-t`}
          >
            <Icon name="logout" className="text-ink-muted size-4" />
            {t('staffNav.signOut')}
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/**
 * The bar above each page: where you are, then a search. On list pages the page's own search and
 * filter button take the search's place; a page with filters but no search (the dashboard) adds
 * just its filter button. Both are rendered into the slot below by PageToolbar.
 */
function TopBar({
  user,
  setSlot,
  claimed,
  searchClaimed,
}: {
  user: StaffUser;
  setSlot: (element: HTMLDivElement | null) => void;
  claimed: boolean;
  searchClaimed: boolean;
}) {
  return (
    <div className="bg-surface flex h-16 items-center gap-3 rounded-[var(--radius-card)] px-4 sm:gap-4 sm:px-6">
      <div className="border-line-soft hidden max-w-[40%] min-w-0 shrink-0 border-r pr-4 sm:block">
        <Breadcrumbs user={user} />
      </div>
      {!searchClaimed && CASE_READERS.includes(user.role) && <QuickSearch />}
      <div
        ref={setSlot}
        className={
          searchClaimed
            ? 'flex max-w-3xl min-w-0 flex-1 items-center gap-2'
            : claimed
              ? 'flex shrink-0 items-center gap-2'
              : 'hidden'
        }
      />
      <div className="ml-auto">
        <NotificationBell />
      </div>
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
  // Where a list page's search and filters go in the top bar, and whether a page is using it.
  const [slotElement, setSlotElement] = useState<HTMLDivElement | null>(null);
  // A page's own search replaces the bar's complaint search; a filter button alone sits beside it.
  const [claims, setClaims] = useState({ any: 0, search: 0 });
  const claim = useCallback((replacesSearch: boolean) => {
    const step = (by: number) =>
      setClaims((n) => ({ any: n.any + by, search: n.search + (replacesSearch ? by : 0) }));
    step(1);
    return () => step(-1);
  }, []);
  const slot = useMemo(() => ({ element: slotElement, claim }), [slotElement, claim]);
  useLiveNotifications(Boolean(me.data && !me.data.user.mustChangePassword));

  if (me.isPending) return <PageLoading />;
  if (me.isError) return <RouteErrorPage />;
  if (!me.data) {
    const next = location.pathname + location.search;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (me.data.user.mustChangePassword) return <Navigate to="/change-password" replace />;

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
      <aside className="bg-nav text-nav-text border-nav-rule hidden w-64 shrink-0 flex-col border-r lg:sticky lg:top-0 lg:flex lg:h-screen print:hidden">
        <BrandStripe />
        <div className="border-nav-rule border-b px-4 py-4">
          <Brand role={user.role} onDark />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <SideNav user={user} />
        </div>
      </aside>

      {/* Phones and tablets: top bar with a menu drawer */}
      <header className="border-rule bg-surface sticky top-0 z-30 border-b lg:hidden print:hidden">
        <BrandStripe />
        <div className="flex items-center justify-between gap-3 px-4 py-2">
          <Brand role={user.role} />
          <SmallButton
            variant="neutral"
            icon="menu"
            onPress={() => setMenuOpen(true)}
            aria-label={t('staffNav.openMenu')}
          >
            {t('staffNav.menu')}
          </SmallButton>
        </div>
      </header>
      <ModalOverlay
        isOpen={menuOpen}
        onOpenChange={setMenuOpen}
        isDismissable
        className="fixed inset-0 z-50 bg-[rgba(25,33,43,0.5)] lg:hidden"
      >
        <Modal className="bg-nav text-nav-text fixed inset-y-0 left-0 w-[min(20rem,85vw)] overflow-y-auto shadow-[2px_0_12px_rgba(0,0,0,0.25)]">
          <Dialog aria-label={t('staffNav.label')} className="flex h-full flex-col outline-none">
            <BrandStripe />
            <div className="border-nav-rule flex items-center justify-between border-b px-4 py-3">
              <Brand role={user.role} onDark />
              <IconButton
                icon="close"
                label={t('staffNav.closeMenu')}
                onPress={() => setMenuOpen(false)}
                className="!text-nav-text data-[hovered]:!bg-nav-hover data-[pressed]:!bg-nav-active data-[hovered]:!text-nav-strong"
              />
            </div>
            <SideNav user={user} onNavigate={() => setMenuOpen(false)} />
          </Dialog>
        </Modal>
      </ModalOverlay>

      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        {/* The full width beside the menu, with the same margin on every side. */}
        <div className="w-full space-y-3 p-3 sm:space-y-4 sm:p-4 lg:p-6">
          <div className="print:hidden">
            <TopBar
              user={user}
              setSlot={setSlotElement}
              claimed={claims.any > 0}
              searchClaimed={claims.search > 0}
            />
          </div>
          <div className="bg-surface rounded-[var(--radius-card)] p-5 sm:p-6">
            {isRecord(location.state) &&
              (location.state.flash === 'passwordChanged' ||
                location.state.flash === 'passwordSet') && (
                <output className="mb-6 block rounded-[var(--radius-control)] border-l-4 border-[#1a7f4b] bg-[#e7f5ee] px-4 py-3">
                  {t(location.state.flash === 'passwordSet' ? 'password.set' : 'password.changed')}
                </output>
              )}
            <ToolbarSlotContext value={slot}>
              <CompactFieldsContext value>
                <Outlet />
              </CompactFieldsContext>
            </ToolbarSlotContext>
          </div>
        </div>
      </main>
      <ToastRegion />
    </div>
  );
}

/** Wraps administrator-only pages. Officers who follow a link get a clear message, not a crash. */
/** Explains a page the role cannot use. The API refuses it as well. */
function AccessGate({ allowed }: { allowed: (user: StaffUser) => boolean }) {
  const { t } = useTranslation();
  const me = useMe();
  if (!me.data || !allowed(me.data.user)) {
    return (
      <section>
        <h1 className="text-2xl font-bold sm:text-3xl">{t('staffErrors.forbiddenTitle')}</h1>
        <p className="mt-3">{t('staffErrors.forbiddenBody')}</p>
        <p className="mt-3">
          <Link to="/dashboard">{t('staffErrors.backToDashboard')}</Link>
        </p>
      </section>
    );
  }
  return <Outlet />;
}

export const AdminOnly = () => <AccessGate allowed={(user) => ADMIN_ROLES.includes(user.role)} />;
export const AuditLogAccess = () => <AccessGate allowed={(user) => can(user, 'VIEW_AUDIT_LOG')} />;
export const CaseAccess = () => <AccessGate allowed={(user) => CASE_READERS.includes(user.role)} />;
export const ReportsAccess = () => <AccessGate allowed={(user) => can(user, 'VIEW_REPORTS')} />;
