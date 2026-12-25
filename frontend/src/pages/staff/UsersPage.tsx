import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { STAFF_ROLES, useMe, type StaffRole } from '@/api/auth';
import { ApiError } from '@/api/client';
import {
  USER_STATUSES,
  useCreateUser,
  useResetPassword,
  useUpdateUser,
  useUsers,
  type UserListItem,
  type UserWithTemporaryPassword,
  useResetRequestCount,
  useAdminWorkUnits,
} from '@/api/staff';
import { Dialog, DialogActions } from '@/components/staff/Dialog';
import { Pagination, ResultBar, useShowing } from '@/components/staff/Pagination';
import { QueryError } from '@/components/staff/QueryError';
import {
  PageHeader,
  SmallButton,
  Tag,
  tableClass,
  tdClass,
  thClass,
  rowClass,
  Panel,
} from '@/components/staff/controls';
import { PageToolbar, useFilterChips, type ToolbarFilter } from '@/features/lists/PageToolbar';
import { Checkbox } from '@/components/ui/Checkbox';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { useListParams } from '@/features/lists/useListParams';
import { TemporaryPassword } from '@/features/users/TemporaryPassword';
import { toast } from '@/components/staff/Toasts';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { formatDateTime, localized } from '@/lib/format';
import { isOneOf } from '@/lib/guards';
import { Select } from '@/components/ui/Select';
import { UNIT_ROLES } from '@/features/staff/permissions';

const FILTERS = ['role', 'status'] as const;

const STATUS_LABELS = {
  active: 'users.active',
  disabled: 'users.disabled',
  locked: 'users.locked',
  awaiting_password: 'users.awaitingPassword',
  reset_requested: 'users.resetRequested',
} as const satisfies Record<(typeof USER_STATUSES)[number], string>;

type Mode =
  | { kind: 'create' }
  | { kind: 'edit'; user: UserListItem }
  | { kind: 'reset'; user: UserListItem }
  | { kind: 'issued'; result: UserWithTemporaryPassword };

/** Role as a dropdown, with what the chosen role can do written under it. */
function RolePicker({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: StaffRole | null;
  onChange: (role: StaffRole) => void;
  error?: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Select
        id={id}
        label={t('users.role')}
        placeholder={t('users.chooseRole')}
        options={STAFF_ROLES.map((role) => ({ value: role, label: t(`roles.${role}`) }))}
        value={value}
        onChange={(next) => isOneOf(STAFF_ROLES, next) && onChange(next)}
        error={error}
      />
      {value && (
        <p
          id={`${id}-hint`}
          aria-live="polite"
          className="text-ink-muted -mt-4 mb-6 text-sm sm:max-w-sm"
        >
          {t(`roleHints.${value}`)}
        </p>
      )}
    </>
  );
}

/** Case officers belong to a department; the picker shows only for them. */
function WorkUnitPicker({
  id,
  role,
  value,
  onChange,
  error,
}: {
  id: string;
  role: StaffRole | null;
  value: string | null;
  onChange: (value: string) => void;
  error?: string;
}) {
  const { t, i18n } = useTranslation();
  const units = useAdminWorkUnits();
  if (!role || !UNIT_ROLES.includes(role)) return null;
  return (
    <Select
      id={id}
      label={t('users.workUnit')}
      placeholder={t('caseActions.choose')}
      options={(units.data ?? [])
        .filter((unit) => unit.isActive || unit.id === value)
        .map((unit) => ({ value: unit.id, label: localized(unit.name, i18n.language) }))}
      value={value}
      onChange={onChange}
      error={error}
    />
  );
}

function UserStatus({ user }: { user: UserListItem }) {
  const { t } = useTranslation();
  if (!user.isActive) return <Tag hint={t('hints.userDisabled')}>{t('users.disabled')}</Tag>;
  return (
    <span className="flex flex-wrap gap-1">
      <Tag tone="success" hint={t('hints.userActive')}>
        {t('users.active')}
      </Tag>
      {user.lockedUntil && (
        <Tag tone="danger" hint={t('hints.userLocked')}>
          {t('users.locked')}
        </Tag>
      )}
      {user.mustChangePassword && (
        <Tag tone="warning" hint={t('hints.userAwaitingPassword')}>
          {t('users.awaitingPassword')}
        </Tag>
      )}
      {user.resetRequestedAt && (
        <Tag tone="info" hint={t('hints.userResetRequested')}>
          {t('users.resetRequested')}
        </Tag>
      )}
    </span>
  );
}

/** The API's field names, mapped to each form's field ids. */
const CREATE_FIELDS: Record<string, string> = {
  email: 'user-email',
  fullName: 'user-name',
  role: 'user-role',
  jobTitle: 'user-title',
  workUnitId: 'user-unit',
};
const EDIT_FIELDS: Record<string, string> = {
  fullName: 'edit-name',
  jobTitle: 'edit-title',
  workUnitId: 'edit-unit',
};

/** The API's field messages, as error-summary entries next to the right fields. */
function serverFieldErrors(error: unknown, fields: Record<string, string>): SummaryError[] {
  return Object.entries(fieldErrorsFor(error, fields).byField).map(([id, message]) => ({
    id,
    message: message ?? '',
  }));
}

/** The message for an API error that is not about one of the form's fields. */
function useFormFailure(error: unknown, fields: Record<string, string>): string | undefined {
  const { t } = useTranslation();
  if (!error) return undefined;
  if (error instanceof ApiError) {
    if (error.code === 'LAST_ADMIN') return t('users.lastAdmin');
    if (error.code === 'CANNOT_CHANGE_OWN_ACCESS') return t('users.ownAccess');
    if (error.code === 'RESET_OWN_PASSWORD') return t('users.resetOwn');
    if (error.code === 'VALIDATION_FAILED') return fieldErrorsFor(error, fields).rest[0];
  }
  return errorMessage(t, error);
}

const NAME_MAX = 150;
const EMAIL_MAX = 254;

function CreateUserForm({ onCreated }: { onCreated: (result: UserWithTemporaryPassword) => void }) {
  const { t } = useTranslation();
  const create = useCreateUser();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [role, setRole] = useState<StaffRole | null>(null);
  const [workUnitId, setWorkUnitId] = useState<string | null>(null);
  const [errors, setErrors] = useState<SummaryError[]>([]);
  const failure = useFormFailure(create.error, CREATE_FIELDS);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > EMAIL_MAX) {
      found.push({ id: 'user-email', message: t('users.emailError') });
    }
    const nameLength = fullName.trim().length;
    if (nameLength < 2 || nameLength > NAME_MAX) {
      found.push({ id: 'user-name', message: t('users.nameError') });
    }
    if (!role) found.push({ id: 'user-role', message: t('users.roleError') });
    if (role && UNIT_ROLES.includes(role) && !workUnitId) {
      found.push({ id: 'user-unit', message: t('users.unitError') });
    }
    setErrors(found);
    if (found.length > 0 || !role) return;

    create.mutate(
      {
        email: email.trim(),
        fullName: fullName.trim(),
        jobTitle: jobTitle.trim() || null,
        role,
        workUnitId: UNIT_ROLES.includes(role) ? workUnitId : null,
      },
      {
        onSuccess: (result) => {
          toast.success(t('users.created', { name: result.user.fullName }));
          onCreated(result);
        },
        onError: (error) => setErrors(serverFieldErrors(error, CREATE_FIELDS)),
      },
    );
  };

  const fieldError = (id: string) => errors.find((e) => e.id === id)?.message;
  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      <TextField
        id="user-name"
        label={t('users.fullName')}
        value={fullName}
        onChange={setFullName}
        autoComplete="off"
        error={fieldError('user-name')}
      />
      <TextField
        id="user-email"
        label={t('users.email')}
        hint={t('users.emailHint')}
        value={email}
        onChange={setEmail}
        type="email"
        autoComplete="off"
        spellCheck={false}
        error={fieldError('user-email')}
      />
      <RolePicker id="user-role" value={role} onChange={setRole} error={fieldError('user-role')} />
      <TextField
        id="user-title"
        label={t('users.jobTitle')}
        hint={t('users.jobTitleHint')}
        optional
        value={jobTitle}
        onChange={setJobTitle}
        maxLength={80}
        autoComplete="off"
        error={fieldError('user-title')}
      />
      <WorkUnitPicker
        id="user-unit"
        role={role}
        value={workUnitId}
        onChange={setWorkUnitId}
        error={fieldError('user-unit')}
      />
      <DialogActions>
        <SmallButton type="submit" variant="primary" isDisabled={create.isPending}>
          {create.isPending ? t('users.creating') : t('users.create')}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

function EditUserForm({
  user,
  isSelf,
  onSaved,
}: {
  user: UserListItem;
  isSelf: boolean;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateUser();
  const [fullName, setFullName] = useState(user.fullName);
  const [jobTitle, setJobTitle] = useState(user.jobTitle ?? '');
  const [role, setRole] = useState<StaffRole>(user.role);
  const [workUnitId, setWorkUnitId] = useState<string | null>(user.workUnitId);
  const [isActive, setIsActive] = useState(user.isActive);
  const [errors, setErrors] = useState<SummaryError[]>([]);
  const failure = useFormFailure(update.error, EDIT_FIELDS);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nameLength = fullName.trim().length;
    if (nameLength < 2 || nameLength > NAME_MAX) {
      setErrors([{ id: 'edit-name', message: t('users.nameError') }]);
      return;
    }
    if (UNIT_ROLES.includes(role) && !workUnitId) {
      setErrors([{ id: 'edit-unit', message: t('users.unitError') }]);
      return;
    }
    setErrors([]);
    update.mutate(
      {
        id: user.id,
        fullName: fullName.trim(),
        jobTitle: jobTitle.trim() || null,
        role,
        workUnitId: UNIT_ROLES.includes(role) ? workUnitId : null,
        isActive,
      },
      {
        onSuccess: () => {
          toast.success(t('users.saved', { name: fullName.trim() }));
          onSaved();
        },
        onError: (error) => setErrors(serverFieldErrors(error, EDIT_FIELDS)),
      },
    );
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      <p className="text-ink-muted mb-4 break-all">{user.email}</p>
      <TextField
        id="edit-name"
        label={t('users.fullName')}
        value={fullName}
        onChange={setFullName}
        autoComplete="off"
        error={errors.find((x) => x.id === 'edit-name')?.message}
      />
      <TextField
        id="edit-title"
        label={t('users.jobTitle')}
        hint={t('users.jobTitleHint')}
        optional
        value={jobTitle}
        onChange={setJobTitle}
        maxLength={80}
        autoComplete="off"
        error={errors.find((x) => x.id === 'edit-title')?.message}
      />
      {isSelf ? (
        <p className="bg-surface-muted text-ink-muted mb-6 rounded-[var(--radius-control)] px-4 py-3">
          {t('users.ownAccess')}
        </p>
      ) : (
        <>
          <RolePicker id="edit-role" value={role} onChange={setRole} />
          <WorkUnitPicker
            id="edit-unit"
            role={role}
            value={workUnitId}
            onChange={setWorkUnitId}
            error={errors.find((x) => x.id === 'edit-unit')?.message}
          />
          <Checkbox
            id="edit-active"
            label={t('users.canSignIn')}
            checked={isActive}
            onChange={setIsActive}
          />
          {user.isActive && !isActive && (
            <p className="-mt-4 mb-6 text-base">{t('users.disableNote')}</p>
          )}
        </>
      )}
      <DialogActions>
        <SmallButton type="submit" variant="primary" isDisabled={update.isPending}>
          {t('users.save')}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

function ResetConfirm({
  user,
  onIssued,
}: {
  user: UserListItem;
  onIssued: (r: UserWithTemporaryPassword) => void;
}) {
  const { t } = useTranslation();
  const { i18n } = useTranslation();
  const reset = useResetPassword();
  const failure = useFormFailure(reset.error, {});
  return (
    <>
      {user.resetRequestedAt && (
        <div className="mb-4 rounded-[var(--radius-control)] border-l-4 border-[#0c2d4a] bg-[#e8f0f8] px-4 py-3">
          <p className="font-semibold">
            {t('users.requestedAt', {
              time: formatDateTime(user.resetRequestedAt, i18n.language),
            })}
          </p>
          <p className="mt-1">{t('users.checkIdentity')}</p>
        </div>
      )}
      <p>{t('users.resetBody', { name: user.fullName })}</p>
      <ul className="my-4 list-disc space-y-1 pl-5">
        <li>{t('users.resetEffect1')}</li>
        <li>{t('users.resetEffect2')}</li>
      </ul>
      {failure && (
        <p role="alert" className="text-error mb-4 font-bold">
          {failure}
        </p>
      )}
      <DialogActions>
        <SmallButton
          variant="danger"
          isDisabled={reset.isPending}
          onPress={() => reset.mutate(user.id, { onSuccess: onIssued })}
        >
          {t('users.resetConfirm')}
        </SmallButton>
      </DialogActions>
    </>
  );
}

/** An email address that wraps only after the "@", never in the middle of a word. */
function EmailText({ email }: { email: string }) {
  const at = email.indexOf('@');
  if (at < 0) return <>{email}</>;
  return (
    <>
      {email.slice(0, at)}@<wbr />
      {email.slice(at + 1)}
    </>
  );
}

export function UsersPage() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const list = useListParams(FILTERS);
  const users = useUsers({
    q: list.q,
    role: list.filter('role'),
    status: list.filter('status'),
    page: list.page,
  });
  const showing = useShowing(users.data);
  const resetRequests = useResetRequestCount(true).data ?? 0;
  const units = useAdminWorkUnits();
  const unitName = (id: string) => {
    const unit = units.data?.find((u) => u.id === id);
    return unit ? localized(unit.name, i18n.language) : '';
  };
  const [mode, setMode] = useState<Mode | null>(null);
  const close = () => setMode(null);

  const toolbarFilters: ToolbarFilter[] = [
    {
      kind: 'select',
      id: 'role',
      label: t('users.role'),
      allLabel: t('lists.all'),
      value: list.filter('role'),
      onChange: (role) => list.update({ role }),
      options: STAFF_ROLES.map((role) => ({ value: role, label: t(`roles.${role}`) })),
    },
    {
      kind: 'select',
      id: 'status',
      label: t('users.status'),
      allLabel: t('lists.all'),
      value: list.filter('status'),
      onChange: (status) => list.update({ status }),
      options: USER_STATUSES.map((status) => ({
        value: status,
        label: t(STATUS_LABELS[status]),
      })),
    },
  ];
  const chips = useFilterChips(toolbarFilters, { value: list.q, onRemove: list.clearSearch });
  const titles: Record<Mode['kind'], string> = {
    create: t('users.addTitle'),
    edit: t('users.editTitle'),
    reset: t('users.resetTitle'),
    issued: t('users.tempTitle'),
  };

  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('users.title')}
        description={t('users.lead')}
        actions={
          <SmallButton variant="primary" icon="plus" onPress={() => setMode({ kind: 'create' })}>
            {t('users.add')}
          </SmallButton>
        }
      />

      <Panel label={t('users.title')}>
        <PageToolbar
          search={{
            label: t('users.search'),
            placeholder: t('users.searchPlaceholder'),
            value: list.search,
            onChange: list.setSearch,
            onSubmit: list.onSearch,
          }}
          filters={toolbarFilters}
        />

        {resetRequests > 0 && list.filter('status') !== 'reset_requested' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border-l-4 border-[#0c2d4a] bg-[#e8f0f8] px-4 py-3">
            <p className="font-semibold">{t('users.requestsWaiting', { count: resetRequests })}</p>
            <SmallButton onPress={() => list.update({ status: 'reset_requested' })}>
              {t('users.showRequests')}
            </SmallButton>
          </div>
        )}

        <ResultBar
          summary={
            showing
              ? showing.count === 0
                ? t('users.noneFound')
                : ''
              : users.isPending
                ? t('common.loading')
                : ''
          }
          onClear={list.hasFilters ? list.clear : undefined}
          chips={chips}
        />
        {users.isError && <QueryError error={users.error} onRetry={() => void users.refetch()} />}
        {users.data && users.data.items.length > 0 && (
          <div
            className={`relative overflow-x-auto ${users.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            <table className={`${tableClass} min-w-[44rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t('users.name')}</th>
                  <th className={thClass}>{t('users.role')}</th>
                  <th className={thClass}>{t('users.status')}</th>
                  <th className={thClass}>{t('users.lastSignIn')}</th>
                  <th className={thClass}>
                    <span className="sr-only">{t('users.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.items.map((user) => {
                  const isSelf = user.id === me.data?.user.id;
                  return (
                    <tr
                      key={user.id}
                      className={`${rowClass} ${user.isActive ? '' : 'text-ink-muted'}`}
                    >
                      <td className={tdClass}>
                        <span className="block font-semibold">
                          {user.fullName}{' '}
                          {isSelf && <span className="font-normal">({t('users.you')})</span>}
                        </span>
                        <span className="text-ink-muted block text-sm break-words">
                          <EmailText email={user.email} />
                        </span>
                      </td>
                      <td className={tdClass}>
                        {t(`roles.${user.role}`)}
                        {user.jobTitle && (
                          <span className="text-ink-muted block text-sm">{user.jobTitle}</span>
                        )}
                        {user.workUnitId && (
                          <span className="text-ink-muted block text-sm">
                            {unitName(user.workUnitId)}
                          </span>
                        )}
                      </td>
                      <td className={tdClass}>
                        <UserStatus user={user} />
                      </td>
                      <td className={`${tdClass} text-sm whitespace-nowrap`}>
                        {user.lastLoginAt
                          ? formatDateTime(user.lastLoginAt, i18n.language)
                          : t('users.never')}
                      </td>
                      <td className={`${tdClass} text-right whitespace-nowrap`}>
                        <SmallButton
                          variant="quiet"
                          aria-label={`${t('users.edit')} ${user.fullName}`}
                          onPress={() => setMode({ kind: 'edit', user })}
                        >
                          {t('users.edit')}
                        </SmallButton>
                        {!isSelf && (
                          <SmallButton
                            variant="quiet"
                            aria-label={`${t('users.reset')} ${user.fullName}`}
                            onPress={() => setMode({ kind: 'reset', user })}
                          >
                            {t('users.reset')}
                          </SmallButton>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {users.data && users.data.total > 0 && (
          <Pagination
            info={users.data}
            onPage={list.setPage}
            summary={showing ? t('users.showing', showing) : undefined}
          />
        )}
      </Panel>

      <Dialog
        title={mode ? titles[mode.kind] : ''}
        isOpen={mode !== null}
        onOpenChange={(open) => !open && close()}
        // A temporary password on screen must not vanish with a stray click or Escape.
        isDismissable={mode?.kind !== 'issued'}
        role={mode?.kind === 'reset' ? 'alertdialog' : 'dialog'}
      >
        {mode?.kind === 'create' && (
          <CreateUserForm onCreated={(result) => setMode({ kind: 'issued', result })} />
        )}
        {mode?.kind === 'edit' && (
          <EditUserForm
            user={mode.user}
            isSelf={mode.user.id === me.data?.user.id}
            onSaved={close}
          />
        )}
        {mode?.kind === 'reset' && (
          <ResetConfirm
            user={mode.user}
            onIssued={(result) => setMode({ kind: 'issued', result })}
          />
        )}
        {mode?.kind === 'issued' && (
          <TemporaryPassword
            email={mode.result.user.email}
            password={mode.result.temporaryPassword}
            onDone={close}
          />
        )}
      </Dialog>
    </>
  );
}
