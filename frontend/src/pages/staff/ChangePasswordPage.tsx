import { landingPath } from '@/features/staff/permissions';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { Button as AriaButton } from 'react-aria-components';
import { useChangePassword, useLogout, useMe } from '@/api/auth';
import { ApiError, NetworkError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { PageLoading } from '@/pages/PageLoading';

const FIELDS = ['currentPassword', 'newPassword', 'confirmPassword'] as const;
type Field = (typeof FIELDS)[number];

export function ChangePasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const me = useMe();
  const change = useChangePassword();
  const logout = useLogout();
  const [values, setValues] = useState<Record<Field, string>>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

  if (me.isPending) return <PageLoading />;
  if (!me.data) return <Navigate to="/login?next=%2Fchange-password" replace />;
  const forced = me.data.user.mustChangePassword;
  const minLength = me.data.passwordMinLength ?? 12;

  const set = (field: Field) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!values.currentPassword)
      found.currentPassword = t(forced ? 'password.temporaryRequired' : 'password.currentRequired');
    if ([...new Intl.Segmenter().segment(values.newPassword)].length < minLength) {
      found.newPassword = t('password.tooShort', { count: minLength });
    }
    if (values.confirmPassword !== values.newPassword) {
      found.confirmPassword = t('password.mismatch');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    change.mutate(
      { currentPassword: values.currentPassword, newPassword: values.newPassword },
      {
        onSuccess: () =>
          void navigate(landingPath(), {
            replace: true,
            state: { flash: forced ? 'passwordSet' : 'passwordChanged' },
          }),
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
            setErrors({
              currentPassword: error.fieldErrors.currentPassword?.[0],
              newPassword: error.fieldErrors.newPassword?.[0],
            });
          }
        },
      },
    );
  };

  const summary: SummaryError[] = FIELDS.flatMap((id) => {
    const message = errors[id];
    return message ? [{ id, message }] : [];
  });
  let failure: string | undefined;
  if (change.error instanceof NetworkError) failure = t('common.networkError');
  else if (change.error instanceof ApiError && change.error.code !== 'VALIDATION_FAILED') {
    failure = change.error.status === 429 ? t('login.tooMany') : t('common.serverError');
  }

  return (
    <>
      <title>{`${t('password.title')} | ${t('common.serviceName')}`}</title>
      <h1 className="heading-l mb-4">{forced ? t('password.forcedTitle') : t('password.title')}</h1>
      {forced && <p className="mb-6">{t('password.forcedLead')}</p>}
      <ErrorSummary errors={summary} message={summary.length === 0 ? failure : undefined} />
      <form noValidate onSubmit={onSubmit}>
        {/* Lets password managers save the new password against the right account. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={me.data.user.email}
          readOnly
          hidden
        />
        <TextField
          id="currentPassword"
          label={forced ? t('password.temporary') : t('password.current')}
          value={values.currentPassword}
          onChange={set('currentPassword')}
          type="password"
          autoComplete="current-password"
          spellCheck={false}
          error={errors.currentPassword}
        />
        <TextField
          id="newPassword"
          label={t('password.new')}
          hint={t('password.newHint', { count: minLength })}
          value={values.newPassword}
          onChange={set('newPassword')}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          error={errors.newPassword}
        />
        <TextField
          id="confirmPassword"
          label={t('password.confirm')}
          value={values.confirmPassword}
          onChange={set('confirmPassword')}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          error={errors.confirmPassword}
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" isDisabled={change.isPending}>
            {change.isPending ? t('password.saving') : t('password.submit')}
          </Button>
          {forced ? (
            <AriaButton
              onPress={() =>
                logout.mutate(undefined, {
                  onSettled: () => void navigate('/login', { replace: true }),
                })
              }
              className="text-link data-[focus-visible]:outline-focus-ring cursor-default rounded-[2px] text-lg font-semibold outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[hovered]:underline"
            >
              {t('staffNav.signOut')}
            </AriaButton>
          ) : (
            <Link to="/dashboard" className="text-lg">
              {t('common.cancel')}
            </Link>
          )}
        </div>
      </form>
    </>
  );
}
