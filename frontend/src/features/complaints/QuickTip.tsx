import { type FormEvent, useRef, useState } from 'react';
import { isLanguage } from '@/i18n';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useSubmitComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { inputClass } from '@/components/ui/fieldStyles';
import { GeezToggle, useGeezTyping } from '@/components/ui/GeezTyping';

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
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const typing = useGeezTyping(descriptionRef);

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
          preferredLanguage: isLanguage(i18n.language) ? i18n.language : 'en',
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

  const descriptionError = errors.description;
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby="quick-tip-title"
      className="text-ink rounded-[var(--radius-card)] bg-white p-5 shadow-[0_18px_44px_rgba(0,40,20,0.28)] sm:p-6"
    >
      <div className="flex items-start gap-3.5">
        <svg aria-hidden viewBox="0 0 32 32" className="text-brand mt-0.5 size-11 shrink-0">
          <path
            fill="currentColor"
            d="M16 2l12 4.5v9c0 7.6-5.1 12.9-12 14.5C9.1 28.4 4 23.1 4 15.5v-9z"
          />
          <path
            fill="none"
            stroke="#fff"
            strokeWidth="2.2"
            strokeLinecap="round"
            d="M12.5 14.5v-2a3.5 3.5 0 017 0v2"
          />
          <rect x="11" y="14.5" width="10" height="7.5" rx="1.5" fill="#fff" />
        </svg>
        <div>
          <h2
            id="quick-tip-title"
            className="text-brand-darker text-[1.25rem] leading-tight font-bold tracking-tight"
          >
            {t('home.quickTitle')}
          </h2>
          <p className="text-ink-muted mt-1 text-[0.9375rem]">{t('home.quickLead')}</p>
        </div>
      </div>

      <div id="quick-description-field" className="mt-4">
        <div className="flex items-end justify-between gap-3">
          <label htmlFor="quick-description" className="block text-[0.9375rem] font-semibold">
            {t('submit.description')}{' '}
            <span aria-hidden className="text-error">
              *
            </span>
          </label>
          {typing.available && <GeezToggle active={typing.active} onToggle={typing.toggle} />}
        </div>
        {descriptionError && (
          <p id="quick-description-error" className="text-error mt-1 text-[0.875rem] font-semibold">
            <span className="sr-only">{t('common.errorPrefix')}</span>
            {descriptionError}
          </p>
        )}
        <textarea
          ref={descriptionRef}
          id="quick-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={t('home.quickPlaceholder')}
          rows={3}
          required
          aria-invalid={descriptionError ? true : undefined}
          aria-describedby={descriptionError ? 'quick-description-error' : undefined}
          className={`${inputClass(Boolean(descriptionError))} mt-1.5 resize-y text-[0.9375rem]`}
        />
      </div>

      <div className="bg-brand/[0.07] mt-3 flex items-center justify-between gap-3 rounded-lg px-3 py-2.5">
        <p className="text-ink-muted min-w-0 text-[0.875rem] leading-snug">{t('home.quickMore')}</p>
        <Button
          variant="secondary"
          onPress={tellMore}
          className="!min-h-9 shrink-0 !px-4 !text-[0.9375rem]"
        >
          {t('home.quickYes')}
        </Button>
      </div>

      <div className="mt-3 [&>div]:mb-0">
        <Checkbox
          id="quick-declared"
          label={t('home.quickDeclaration')}
          checked={declared}
          onChange={setDeclared}
          error={errors.declaredTruthful}
        />
      </div>

      {message && (
        <p role="alert" className="text-error mt-3 font-semibold">
          {message}
        </p>
      )}
      <Button type="submit" isDisabled={submit.isPending} className="mt-3 w-full gap-2.5">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <path d="M2.5 11.2L21 3l-6.3 18-3.4-7.3z" />
        </svg>
        {submit.isPending ? t('home.quickSending') : t('home.quickSubmit')}
      </Button>
    </form>
  );
}
