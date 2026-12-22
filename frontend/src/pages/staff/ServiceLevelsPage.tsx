import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  PRIORITIES,
  useAddHoliday,
  useHolidays,
  useRemoveHoliday,
  useSaveServiceLevels,
  useServiceLevels,
  type Priority,
  type ServiceLevels,
} from '@/api/staff';
import { QueryError } from '@/components/staff/QueryError';
import { toast } from '@/components/staff/Toasts';
import {
  DateInput,
  PageHeader,
  SmallButton,
  rowClass,
  tableClass,
  tdClass,
  thClass,
  Panel,
} from '@/components/staff/controls';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { formatCalendarDate } from '@/lib/format';

const DAYS = /^\d{1,3}$/;

/** Working days per priority. Changes apply to cases registered or re-prioritised afterwards. */
function TargetsForm({ levels }: { levels: ServiceLevels }) {
  const { t } = useTranslation();
  const save = useSaveServiceLevels();
  const [values, setValues] = useState<Record<Priority, string>>({
    CRITICAL: String(levels.CRITICAL),
    HIGH: String(levels.HIGH),
    MEDIUM: String(levels.MEDIUM),
    LOW: String(levels.LOW),
  });
  const [errors, setErrors] = useState<SummaryError[]>([]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = PRIORITIES.filter((priority) => {
      const text = values[priority].trim();
      return !DAYS.test(text) || Number(text) < 1 || Number(text) > 365;
    }).map((priority) => ({ id: `sla-${priority}`, message: t('serviceLevels.daysError') }));
    setErrors(found);
    if (found.length > 0) return;
    const next: ServiceLevels = {
      CRITICAL: Number(values.CRITICAL),
      HIGH: Number(values.HIGH),
      MEDIUM: Number(values.MEDIUM),
      LOW: Number(values.LOW),
    };
    save.mutate(next, {
      onSuccess: () => toast.success(t('serviceLevels.saved')),
      onError: (error) =>
        setErrors(
          Object.entries(
            fieldErrorsFor(
              error,
              Object.fromEntries(PRIORITIES.map((priority) => [priority, `sla-${priority}`])),
            ).byField,
          ).map(([id, message]) => ({ id, message: message ?? '' })),
        ),
    });
  };

  const failure = save.error && errors.length === 0 ? errorMessage(t, save.error) : undefined;
  return (
    <form noValidate onSubmit={onSubmit} className="max-w-xl">
      <ErrorSummary errors={errors} message={failure} />
      {PRIORITIES.map((priority) => (
        <TextField
          key={priority}
          id={`sla-${priority}`}
          label={t('serviceLevels.daysFor', { priority: t(`priority.${priority}`) })}
          value={values[priority]}
          onChange={(value) => setValues((v) => ({ ...v, [priority]: value }))}
          inputMode="numeric"
          width="short"
          error={errors.find((e) => e.id === `sla-${priority}`)?.message}
        />
      ))}
      <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
        {t('serviceLevels.save')}
      </SmallButton>
    </form>
  );
}

function Holidays() {
  const { t, i18n } = useTranslation();
  const holidays = useHolidays();
  const add = useAddHoliday();
  const remove = useRemoveHoliday();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<SummaryError[]>([]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      found.push({ id: 'holiday-date', message: t('serviceLevels.dateError') });
    }
    const length = name.trim().length;
    if (length < 2 || length > 120) {
      found.push({ id: 'holiday-name', message: t('serviceLevels.nameError') });
    }
    setErrors(found);
    if (found.length > 0) return;
    add.mutate(
      { date, name: name.trim() },
      {
        onSuccess: () => {
          toast.success(t('serviceLevels.holidayAdded', { name: name.trim() }));
          setDate('');
          setName('');
        },
        onError: (error) =>
          setErrors(
            Object.entries(
              fieldErrorsFor(error, { date: 'holiday-date', name: 'holiday-name' }).byField,
            ).map(([id, message]) => ({ id, message: message ?? '' })),
          ),
      },
    );
  };

  const fieldError = (id: string) => errors.find((e) => e.id === id)?.message;
  return (
    <>
      {holidays.isError && (
        <QueryError error={holidays.error} onRetry={() => void holidays.refetch()} />
      )}
      {holidays.data && holidays.data.length === 0 && (
        <p className="text-ink-muted mb-4">{t('serviceLevels.noHolidays')}</p>
      )}
      {holidays.data && holidays.data.length > 0 && (
        <div className="relative mb-6 overflow-x-auto">
          <table className={`${tableClass} max-w-2xl`}>
            <thead>
              <tr>
                <th className={thClass}>{t('serviceLevels.date')}</th>
                <th className={thClass}>{t('serviceLevels.name')}</th>
                <th className={thClass}>
                  <span className="sr-only">{t('users.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {holidays.data.map((holiday) => (
                <tr key={holiday.date} className={rowClass}>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {formatCalendarDate(holiday.date, i18n.language)}
                  </td>
                  <td className={tdClass}>{holiday.name}</td>
                  <td className={`${tdClass} text-right`}>
                    <SmallButton
                      variant="quiet"
                      isDisabled={remove.isPending}
                      aria-label={`${t('serviceLevels.remove')} ${holiday.name}`}
                      onPress={() =>
                        remove.mutate(holiday.date, {
                          onSuccess: () =>
                            toast.success(
                              t('serviceLevels.holidayRemoved', { name: holiday.name }),
                            ),
                          onError: (error) => toast.error(errorMessage(t, error)),
                        })
                      }
                    >
                      {t('serviceLevels.remove')}
                    </SmallButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form noValidate onSubmit={onSubmit} className="max-w-xl">
        <h3 className="mb-3 font-bold">{t('serviceLevels.addTitle')}</h3>
        <ErrorSummary
          errors={errors}
          message={add.error && errors.length === 0 ? errorMessage(t, add.error) : undefined}
        />
        <div className="mb-4 w-48">
          <DateInput
            id="holiday-date"
            label={t('serviceLevels.date')}
            value={date}
            onChange={setDate}
          />
          {fieldError('holiday-date') && (
            <p className="text-error mt-1 font-semibold">{fieldError('holiday-date')}</p>
          )}
        </div>
        <TextField
          id="holiday-name"
          label={t('serviceLevels.name')}
          hint={t('serviceLevels.nameHint')}
          value={name}
          onChange={setName}
          error={fieldError('holiday-name')}
        />
        <SmallButton type="submit" variant="primary" icon="plus" isDisabled={add.isPending}>
          {t('serviceLevels.add')}
        </SmallButton>
      </form>
    </>
  );
}

export function ServiceLevelsPage() {
  const { t } = useTranslation();
  const levels = useServiceLevels();
  return (
    <>
      <PageHeader
        eyebrow={t('pageGroups.administration')}
        title={t('serviceLevels.title')}
        description={t('serviceLevels.lead')}
      />

      <Panel>
        <section aria-labelledby="targets">
          <h2 id="targets" className="mb-1 text-lg font-bold">
            {t('serviceLevels.targetsTitle')}
          </h2>
          <p className="text-ink-muted mb-4 max-w-3xl">{t('serviceLevels.targetsLead')}</p>
          {levels.isPending && <p>{t('common.loading')}</p>}
          {levels.isError && (
            <QueryError error={levels.error} onRetry={() => void levels.refetch()} />
          )}
          {levels.data && <TargetsForm levels={levels.data} />}
        </section>
      </Panel>

      <Panel>
        <section aria-labelledby="holidays">
          <h2 id="holidays" className="mb-1 text-lg font-bold">
            {t('serviceLevels.holidaysTitle')}
          </h2>
          <p className="text-ink-muted mb-4 max-w-3xl">{t('serviceLevels.holidaysLead')}</p>
          <Holidays />
        </section>
      </Panel>
    </>
  );
}
