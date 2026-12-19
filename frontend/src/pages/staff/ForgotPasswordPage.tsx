import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useForgotPassword } from '@/api/auth';
import { ApiError, NetworkError } from '@/api/client';
import { Icon } from '@/components/staff/Icon';
import { Button } from '@/components/ui/Button';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';

/**
 * Staff who forgot their password ask the administrators for a new one. There is no email to
 * send a reset link with, so an administrator checks who it is and hands over a temporary password.
 */
export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const request = useForgotPassword();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<SummaryError[]>([]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    const found: SummaryError[] = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
      ? []
      : [{ id: 'email', message: t('login.emailError') }];
    setErrors(found);
    if (found.length > 0) return;
    request.mutate(
      { email: address },
      {
        onSuccess: () => {
          setSentTo(address);
          requestAnimationFrame(() => sentHeading.current?.focus());
        },
      },
    );
  };

  let failure: string | undefined;
  if (request.error instanceof ApiError) {
    failure = request.error.status === 429 ? t('login.tooMany') : t('common.serverError');
  } else if (request.error instanceof NetworkError) {
    failure = t('common.networkError');
  }

  const back = (
    <p className="border-rule mt-8 border-t pt-6 text-sm">
      <Link to="/app/login" className="inline-flex items-center gap-1">
        <Icon name="chevronLeft" className="size-4" />
        {t('forgotPassword.backToSignIn')}
      </Link>
    </p>
  );

  if (sentTo) {
    return (
      <>
        <title>{`${t('forgotPassword.sentTitle')} | ${t('common.serviceName')}`}</title>
        <h1
          ref={sentHeading}
          tabIndex={-1}
          className="text-3xl leading-tight font-bold outline-none"
        >
          {t('forgotPassword.sentTitle')}
        </h1>
        <p className="mt-4">{t('forgotPassword.sentBody', { email: sentTo })}</p>
        <p className="text-ink-muted mt-3">{t('forgotPassword.sentNext')}</p>
        {back}
      </>
    );
  }

  return (
    <>
      <title>{`${t('forgotPassword.title')} | ${t('common.serviceName')}`}</title>
      <p className="text-brand text-sm font-semibold tracking-wide uppercase">
        {t('login.eyebrow')}
      </p>
      <h1 className="mt-1 text-3xl leading-tight font-bold">{t('forgotPassword.title')}</h1>
      <p className="text-ink-muted mt-2 mb-8">{t('forgotPassword.lead')}</p>
      <ErrorSummary errors={errors} message={errors.length === 0 ? failure : undefined} />
      <form noValidate onSubmit={onSubmit}>
        <TextField
          id="email"
          label={t('forgotPassword.email')}
          value={email}
          onChange={setEmail}
          type="email"
          inputMode="email"
          autoComplete="username"
          spellCheck={false}
          error={errors.find((e) => e.id === 'email')?.message}
        />
        <Button type="submit" isDisabled={request.isPending} className="w-full">
          {request.isPending ? t('forgotPassword.sending') : t('forgotPassword.submit')}
        </Button>
      </form>
      {back}
    </>
  );
}
