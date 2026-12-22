import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useSubmitComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { TextField } from '@/components/ui/TextField';

/**
 * The start page's quick report: an anonymous tip with only what happened. Anyone who can say
 * more goes on to the full tip form with their description already filled in.
 */
export function QuickTip() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const submit = useSubmitComplaint();
  const [description, setDescription] = useState('');
  const [declared, setDeclared] = useState(false);
  const [errors, setErrors] = useState<{ description?: string; declaredTruthful?: string }>({});
  const [message, setMessage] = useState<string>();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = description.trim();
    const found: typeof errors = {};
    if (!text) found.description = t('errors.descriptionRequired');
    if (!declared) found.declaredTruthful = t('errors.declaredTruthful');
    setErrors(found);
    setMessage(undefined);
    if (Object.keys(found).length > 0) return;
    submit.mutate(
      {
        report: {
          kind: 'TIP',
          description: text,
          declaredTruthful: true,
          preferredLanguage: i18n.language === 'am' ? 'am' : 'en',
        },
        files: [],
      },
      {
        // Only in memory (router state): the tracking code must not end up in the URL or storage.
        onSuccess: (result) => void navigate('/complaints/submitted', { state: { result } }),
        onError: (error) => {
          if (error instanceof ApiError && error.status === 429)
            setMessage(t('errors.tooManySubmissions'));
          else if (error instanceof NetworkError) setMessage(t('common.networkError'));
          else setMessage(t('common.serverError'));
        },
      },
    );
  }

  const tellMore = () =>
    void navigate('/complaints/new/tip', { state: { description: description.trim() } });

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="quick-tip-title"
      className="text-ink rounded-[var(--radius-card)] bg-white p-5 shadow-[0_20px_50px_rgba(0,0,0,0.35)] sm:p-6"
    >
      <h2 id="quick-tip-title" className="flex items-center gap-2 text-lg font-semibold">
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="text-brand size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        </svg>
        {t('home.quickTitle')}
      </h2>
      <div className="mt-3">
        <TextField
          id="quick-description"
          label={t('submit.description')}
          value={description}
          onChange={setDescription}
          error={errors.description}
          multiline
          rows={4}
        />
      </div>
      <p className="text-ink-muted -mt-3 text-[0.9375rem]">{t('home.quickMore')}</p>
      <Button
        variant="secondary"
        onPress={tellMore}
        className="mt-2 mb-6 !min-h-10 gap-1.5 !px-4 !text-base"
      >
        <span aria-hidden>+</span>
        {t('home.quickYes')}
      </Button>
      <Checkbox
        id="quick-declared"
        label={t('home.quickDeclaration')}
        checked={declared}
        onChange={setDeclared}
        error={errors.declaredTruthful}
      />
      {message && (
        <p role="alert" className="text-error mb-4 font-semibold">
          {message}
        </p>
      )}
      <Button type="submit" isDisabled={submit.isPending} className="w-full">
        {submit.isPending ? t('home.quickSending') : t('home.quickSubmit')}
      </Button>
    </form>
  );
}
