import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useSubmitComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { TextField } from '@/components/ui/TextField';

const MIN = 20;
const MAX = 5000;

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
    else if (text.length < MIN || text.length > MAX)
      found.description = t('errors.descriptionLength');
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
      className="text-ink rounded-[var(--radius-card)] bg-white p-5 shadow-[0_2px_0_var(--color-brand-darker)] sm:p-6"
    >
      <h2 id="quick-tip-title" className="text-xl font-bold">
        {t('home.quickTitle')}
      </h2>
      <p className="text-ink-muted mt-1">{t('home.quickLead')}</p>
      <div className="mt-4">
        <TextField
          id="quick-description"
          label={t('submit.description')}
          hint={t('home.quickHint')}
          value={description}
          onChange={setDescription}
          error={errors.description}
          multiline
          rows={4}
          maxLength={MAX}
        />
      </div>
      <Checkbox
        id="quick-declared"
        label={t('submit.declaration')}
        checked={declared}
        onChange={setDeclared}
        error={errors.declaredTruthful}
      />
      {message && (
        <p role="alert" className="text-error mb-4 font-semibold">
          {message}
        </p>
      )}
      <div className="flex flex-col gap-3">
        <Button type="submit" isDisabled={submit.isPending}>
          {submit.isPending ? t('home.quickSending') : t('home.quickSubmit')}
        </Button>
        <div className="border-line-soft border-t pt-3">
          <p className="mb-2 font-semibold">{t('home.quickMore')}</p>
          <Button variant="secondary" onPress={tellMore} className="w-full">
            {t('home.quickYes')}
          </Button>
        </div>
      </div>
    </form>
  );
}
