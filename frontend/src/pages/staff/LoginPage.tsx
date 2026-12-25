import { landingPath } from '@/features/staff/permissions';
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

/** The staff workspace's sections; sign-in only returns to these. */
const STAFF_SECTIONS = ['dashboard', 'complaints', 'reports', 'audit', 'settings'];
/** Public pages that share the /complaints address with the staff case list. */
const PUBLIC_COMPLAINT_PAGES = /^\/complaints\/(new|submitted|track)(?=[/?#]|$)/;

/** Only return to pages inside the staff workspace, never to a public page or another site. */
export function safeNext(next: string | null): string {
  const section = next?.match(/^\/([a-z-]+)(?=[/?#]|$)/)?.[1];
  if (!next || !section || !STAFF_SECTIONS.includes(section) || PUBLIC_COMPLAINT_PAGES.test(next)) {
    return landingPath();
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
            result.user.mustChangePassword ? '/change-password' : safeNext(params.get('next')),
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
      <p className="text-brand border-line flex items-center gap-3 border-b pb-3 text-sm font-bold tracking-wide uppercase">
        <Icon name="team" className="size-6" />
        {t('login.eyebrow')}
      </p>
      <h1 className="mt-5 mb-5 text-2xl leading-tight font-bold">{t('login.title')}</h1>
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
          className="!mb-5"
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
          <span className="inline-flex items-center gap-2">
            <Icon name="signIn" className="size-5" />
            {login.isPending ? t('login.signingIn') : t('login.submit')}
          </span>
        </Button>
      </form>
      <div className="bg-brand/5 border-brand/20 text-ink mt-5 flex justify-center gap-3 rounded-[var(--radius-control)] border p-3 text-sm">
        <Icon name="key" className="text-brand mt-0.5 size-4" />
        <p>
          {t('login.forgot')} <Link to="/forgot-password">{t('login.forgotLink')}</Link>
        </p>
      </div>
      <p className="mt-4 text-center text-sm">
        <Link to="/" className="inline-flex items-center gap-1">
          <Icon name="chevronLeft" className="size-4" />
          {t('login.publicLink')}
        </Link>
      </p>
    </>
  );
}
