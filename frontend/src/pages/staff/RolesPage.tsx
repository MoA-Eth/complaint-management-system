import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox as AriaCheckbox } from 'react-aria-components';
import type { StaffPermission, StaffRole } from '@/api/auth';
import {
  useRolePermissions,
  useSaveRolePermissions,
  type RolePermissions,
  type RolePermissionsInput,
} from '@/api/staff';
import { Icon } from '@/components/staff/Icon';
import { QueryError } from '@/components/staff/QueryError';
import { toast } from '@/components/staff/Toasts';
import {
  PageHeader,
  SmallButton,
  tableClass,
  tdClass,
  thClass,
  Panel,
} from '@/components/staff/controls';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { choiceBoxClass } from '@/components/ui/fieldStyles';
import { errorMessage } from '@/lib/errors';

type Grid = Record<StaffRole, StaffPermission[]>;

function toGrid(data: RolePermissions): Grid {
  const grid: Grid = {
    ADMIN: [],
    TEAM_LEAD: [],
    CASE_OFFICER: [],
    AUDITOR: [],
    SENIOR_MANAGER: [],
    LAWYER: [],
  };
  for (const row of data.roles) grid[row.role] = row.granted;
  return grid;
}

/** One cell: whether a role has a permission. Locked cells show why they cannot change. */
function Cell({
  label,
  checked,
  locked,
  onChange,
}: {
  label: string;
  checked: boolean;
  locked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <AriaCheckbox
      aria-label={label}
      isSelected={checked}
      isDisabled={locked}
      onChange={onChange}
      className="flex justify-center outline-none"
    >
      {({ isSelected, isFocusVisible, isHovered }) => (
        <span
          aria-hidden
          className={`${choiceBoxClass({ invalid: false, isSelected, isFocusVisible, isHovered })} ${
            locked ? 'opacity-60' : ''
          }`}
        >
          {isSelected && (
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.5"
            >
              <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" />
            </svg>
          )}
        </span>
      )}
    </AriaCheckbox>
  );
}

function PermissionsForm({ data }: { data: RolePermissions }) {
  const { t } = useTranslation();
  const save = useSaveRolePermissions();
  const [grid, setGrid] = useState<Grid>(() => toGrid(data));
  const lockedFor = (role: StaffRole) => data.roles.find((row) => row.role === role)?.locked ?? [];

  const toggle = (role: StaffRole, permission: StaffPermission, on: boolean) =>
    setGrid((current) => ({
      ...current,
      [role]: on
        ? data.permissions.filter((p) => p === permission || current[role].includes(p))
        : current[role].filter((p) => p !== permission),
    }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const input: RolePermissionsInput = {
      TEAM_LEAD: grid.TEAM_LEAD,
      CASE_OFFICER: grid.CASE_OFFICER,
      AUDITOR: grid.AUDITOR,
      SENIOR_MANAGER: grid.SENIOR_MANAGER,
      LAWYER: grid.LAWYER,
    };
    save.mutate(input, {
      onSuccess: (saved) => {
        setGrid(toGrid(saved));
        toast.success(t('rolePermissions.saved'));
      },
    });
  };

  // Toggling keeps the server's order, so the lists compare directly.
  const changed = data.roles.some((row) => row.granted.join() !== grid[row.role].join());

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary errors={[]} message={save.error ? errorMessage(t, save.error) : undefined} />
      <div className="relative overflow-x-auto">
        <table className={`${tableClass} min-w-[44rem]`}>
          <caption className="sr-only">{t('rolePermissions.caption')}</caption>
          <thead>
            <tr>
              <th scope="col" className={thClass}>
                {t('rolePermissions.permission')}
              </th>
              {data.roles.map((row) => (
                <th key={row.role} scope="col" className={`${thClass} text-center`}>
                  {t(`roles.${row.role}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.permissions.map((permission) => (
              <tr key={permission}>
                <th scope="row" className={`${tdClass} font-normal`}>
                  <span className="font-semibold">
                    {t(`rolePermissions.permissions.${permission}.title`)}
                  </span>
                  <span className="text-ink-muted block text-sm">
                    {t(`rolePermissions.permissions.${permission}.body`)}
                  </span>
                </th>
                {data.roles.map((row) => {
                  const locked = lockedFor(row.role).includes(permission);
                  return (
                    <td key={row.role} className={`${tdClass} text-center`}>
                      <Cell
                        label={t('rolePermissions.cellLabel', {
                          role: t(`roles.${row.role}`),
                          permission: t(`rolePermissions.permissions.${permission}.title`),
                        })}
                        checked={grid[row.role].includes(permission)}
                        locked={locked}
                        onChange={(on) => toggle(row.role, permission, on)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-ink-muted mt-3 flex items-center gap-2 text-sm">
        <Icon name="lock" />
        {t('rolePermissions.lockedNote')}
      </p>
      <div className="mt-6 flex gap-3">
        <SmallButton type="submit" variant="primary" isDisabled={save.isPending || !changed}>
          {t('rolePermissions.save')}
        </SmallButton>
        <SmallButton isDisabled={save.isPending || !changed} onPress={() => setGrid(toGrid(data))}>
          {t('rolePermissions.undo')}
        </SmallButton>
      </div>
    </form>
  );
}

/** Roles & permissions (US-047): what each role may do besides its fixed case steps. */
export function RolesPage() {
  const { t } = useTranslation();
  const permissions = useRolePermissions();
  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('rolePermissions.title')}
        description={t('rolePermissions.lead')}
      />
      <Panel>
        {permissions.isPending && <p>{t('common.loading')}</p>}
        {permissions.isError && (
          <QueryError error={permissions.error} onRetry={() => void permissions.refetch()} />
        )}
        {permissions.data && <PermissionsForm data={permissions.data} />}
      </Panel>
      <section aria-labelledby="fixed-steps" className="max-w-3xl">
        <h2 id="fixed-steps" className="mb-2 text-lg font-bold">
          {t('rolePermissions.fixedTitle')}
        </h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>{t('rolePermissions.fixed.teamLead')}</li>
          <li>{t('rolePermissions.fixed.caseOfficer')}</li>
          <li>{t('rolePermissions.fixed.seniorManager')}</li>
          <li>{t('rolePermissions.fixed.admin')}</li>
        </ul>
      </section>
    </>
  );
}
