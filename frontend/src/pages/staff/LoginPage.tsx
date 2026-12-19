import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useLogin, useMe } from '@/api/auth';
import { ApiError, NetworkError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { Icon } from '@/components/staff/Icon';
import { formatTime } from '@/lib/format';

/** Only return to pages inside the staff workspace, never to another site. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/app') || next.startsWith('//') || next.startsWith('/app/login')) {
    return '/app';
  }
  return next;
}

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const me = useMe();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SummaryError[]>([]);

  if (me.data) return <Navigate to={safeNext(params.get('next'))} replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: SummaryError[] = [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      found.push({ id: 'email', message: t('login.emailError') });
    }
    if (!password) found.push({ id: 'password', message: t('login.passwordError') });
    setErrors(found);
    if (found.length > 0) return;

    login.mutate(
      { email: email.trim(), password },
      {
        onSuccess: (result) => {
          void navigate(
            result.user.mustChangePassword ? '/app/change-password' : safeNext(params.get('next')),
            { replace: true },
          );
        },
        onError: () => setPassword(''),
      },
    );
  };

  let failure: string | undefined;
  if (login.error instanceof ApiError) {
    const retryAt = login.error.body.retryAt;
    if (login.error.code === 'ACCOUNT_LOCKED' && typeof retryAt === 'string') {
      failure = t('login.locked', { time: formatTime(retryAt, i18n.language) });
    } else if (login.error.code === 'INVALID_CREDENTIALS') {
      failure = t('login.invalid');
    } else if (login.error.status === 429) {
      failure = t('login.tooMany');
    } else {
      failure = t('common.serverError');
    }
  } else if (login.error instanceof NetworkError) {
    failure = t('common.networkError');
  }

  const fieldError = (id: string) => errors.find((e) => e.id === id)?.message;

  return (
    <>
      <title>{`${t('login.title')} | ${t('common.serviceName')}`}</title>
      <p className="text-brand text-sm font-semibold tracking-wide uppercase">
        {t('login.eyebrow')}
      </p>
      <h1 className="mt-1 text-3xl leading-tight font-bold">{t('login.title')}</h1>
      <p className="text-ink-muted mt-2 mb-8">{t('login.lead')}</p>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      <form noValidate onSubmit={onSubmit}>
        <TextField
          id="email"
          label={t('login.email')}
          value={email}
          onChange={setEmail}
          type="email"
          inputMode="email"
          autoComplete="username"
          spellCheck={false}
          error={fieldError('email')}
        />
        <TextField
          id="password"
          label={t('login.password')}
          value={password}
          onChange={setPassword}
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          spellCheck={false}
          error={fieldError('password')}
          className="!mb-4"
        />
        <Checkbox
          id="show-password"
          label={t('login.showPassword')}
          checked={showPassword}
          onChange={setShowPassword}
        />
        <Button type="submit" isDisabled={login.isPending} className="w-full">
          {login.isPending ? t('login.signingIn') : t('login.submit')}
        </Button>
      </form>
      <div className="bg-surface-muted text-ink-muted mt-8 flex gap-3 rounded-[var(--radius-control)] p-4 text-sm">
        <Icon name="key" className="mt-0.5 size-4" />
        <p>
          {t('login.forgot')} <Link to="/app/forgot-password">{t('login.forgotLink')}</Link>
        </p>
      </div>
      <p className="border-rule mt-8 border-t pt-6 text-sm">
        <Link to="/" className="inline-flex items-center gap-1">
          <Icon name="chevronLeft" className="size-4" />
          {t('login.publicLink')}
        </Link>
      </p>
    </>
  );
}
