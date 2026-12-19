import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useLogin, useMe } from '@/api/auth';
import { ApiError, NetworkError } from '@/api/client';
import { Button } from '@/components/ui/Button';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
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
      <h1 className="heading-l mb-6">{t('login.title')}</h1>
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
          type="password"
          autoComplete="current-password"
          spellCheck={false}
          error={fieldError('password')}
        />
        <Button type="submit" isDisabled={login.isPending}>
          {login.isPending ? t('login.signingIn') : t('login.submit')}
        </Button>
      </form>
      <p className="text-ink-muted mt-8 text-base">{t('login.forgot')}</p>
      <p className="mt-4 text-base">
        <Link to="/">{t('login.publicLink')}</Link>
      </p>
    </>
  );
}
