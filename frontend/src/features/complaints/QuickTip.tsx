import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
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
      className="text-ink rounded-[var(--radius-card)] bg-white p-5 shadow-[0_2px_0_var(--color-brand-darker)]"
    >
      <h2 id="quick-tip-title" className="text-xl font-bold">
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
          rows={3}
        />
      </div>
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
      <p className="mt-3 text-center">
        {t('home.quickMore')}{' '}
        <AriaButton
          onPress={tellMore}
          className="text-brand data-[focus-visible]:bg-focus cursor-pointer font-semibold underline underline-offset-4 outline-none data-[hovered]:decoration-2"
        >
          {t('home.quickYes')}
        </AriaButton>
      </p>
    </form>
  );
}
