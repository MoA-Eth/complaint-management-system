import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import {
  REGION_CODES,
  useCategories,
  useSubmitComplaint,
  CONTACT_METHODS,
  type ContactMethod,
} from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Select } from '@/components/ui/Select';
import { TextField } from '@/components/ui/TextField';
import {
  emptyForm,
  FIELD_ORDER,
  fromServerErrors,
  LIMITS,
  toRequest,
  validate,
  type ComplaintForm,
  type FormErrors,
} from '@/features/complaints/form';
import { localized } from '@/lib/format';
import { isOneOf } from '@/lib/guards';

/** One page, four short sections: what it is about, what happened, where, and who you are. */
export function SubmitComplaintPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const categories = useCategories();
  const submit = useSubmitComplaint();

  const [form, setForm] = useState<ComplaintForm>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState<string>();

  const list = categories.data ?? [];
  const selectedCategory = list.find((c) => c.id === form.categoryId);
  const set = <K extends keyof ComplaintForm>(key: K, value: ComplaintForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(form, list, t);
    setErrors(found);
    setFormMessage(undefined);
    if (Object.keys(found).length > 0) return;

    submit.mutate(toRequest(form, list, i18n.language), {
      onSuccess: (result) => {
        // Only in memory (router state): the tracking code must not end up in the URL or storage.
        void navigate('/complaints/submitted', { state: { result } });
      },
      onError: (error) => {
        if (
          error instanceof ApiError &&
          error.status === 400 &&
          Object.keys(error.fieldErrors).length
        ) {
          setErrors(fromServerErrors(error.fieldErrors, form, list));
        } else if (error instanceof ApiError && error.status === 429) {
          setFormMessage(t('errors.tooManySubmissions'));
        } else if (error instanceof NetworkError) {
          setFormMessage(t('common.networkError'));
        } else {
          setFormMessage(t('common.serverError'));
        }
      },
    });
  }

  const summary = FIELD_ORDER.flatMap((id) => (errors[id] ? [{ id, message: errors[id] }] : []));
  const contactOptions: { value: ContactMethod; label: string; reveal?: React.ReactNode }[] = [
    {
      value: 'SMS',
      label: t('submit.contactSms'),
      reveal: (
        <>
          <TextField
            id="complainantPhone"
            label={t('submit.phone')}
            hint={t('submit.phoneHint')}
            value={form.complainantPhone}
            onChange={(v) => set('complainantPhone', v)}
            error={errors.complainantPhone}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            width="medium"
          />
          <Checkbox
            id="smsConsent"
            label={t('submit.smsConsent')}
            checked={form.smsConsent}
            onChange={(v) => set('smsConsent', v)}
            error={errors.smsConsent}
          />
        </>
      ),
    },
    {
      value: 'EMAIL',
      label: t('submit.contactEmail'),
      reveal: (
        <TextField
          id="complainantEmail"
          label={t('submit.email')}
          value={form.complainantEmail}
          onChange={(v) => set('complainantEmail', v)}
          error={errors.complainantEmail}
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          width="medium"
        />
      ),
    },
    { value: 'NONE', label: t('submit.contactNone') },
  ];

  return (
    <div className="max-w-2xl">
      <Link to="/" className="mb-6 inline-block text-base">
        ‹ {t('common.back')}
      </Link>
      <ErrorSummary errors={summary} message={formMessage} />
      <h1 className="heading-xl mb-8">{t('submit.title')}</h1>

      <form noValidate onSubmit={onSubmit}>
        {categories.isPending && <p className="mb-8">{t('common.loading')}</p>}
        {categories.isError && (
          <div className="border-error mb-8 border-l-4 pl-4">
            <p className="font-bold">{t('errors.categoriesFailed')}</p>
            <Button variant="secondary" className="mt-3" onPress={() => void categories.refetch()}>
              {t('common.tryAgain')}
            </Button>
          </div>
        )}
        {categories.isSuccess && (
          <>
            <RadioGroup
              id="categoryId"
              label={t('submit.aboutTitle')}
              options={list.map((c) => ({ value: c.id, label: localized(c.name, i18n.language) }))}
              value={form.categoryId}
              onChange={(v) => setForm((f) => ({ ...f, categoryId: v, subcategoryId: null }))}
              error={errors.categoryId}
            />
            {selectedCategory && selectedCategory.children.length > 0 && (
              <RadioGroup
                id="subcategory"
                label={t('submit.subcategory')}
                labelSize="normal"
                options={selectedCategory.children.map((c) => ({
                  value: c.id,
                  label: localized(c.name, i18n.language),
                }))}
                value={form.subcategoryId}
                onChange={(v) => set('subcategoryId', v)}
                error={errors.subcategory}
              />
            )}
          </>
        )}

        <h2 className="heading-l mt-4 mb-6">{t('submit.detailsTitle')}</h2>
        <TextField
          id="subject"
          label={t('submit.subject')}
          hint={t('submit.subjectHint')}
          value={form.subject}
          onChange={(v) => set('subject', v)}
          error={errors.subject}
        />
        <TextField
          id="description"
          label={t('submit.description')}
          hint={t('submit.descriptionHint')}
          value={form.description}
          onChange={(v) => set('description', v)}
          error={errors.description}
          multiline
          rows={8}
          maxLength={LIMITS.description}
        />

        <h2 className="heading-l mt-4 mb-6">{t('submit.whereTitle')}</h2>
        <Select
          id="region"
          label={t('submit.region')}
          placeholder={t('submit.regionPlaceholder')}
          options={REGION_CODES.map((code) => ({ value: code, label: t(`regions.${code}`) }))}
          value={form.region}
          onChange={(v) => isOneOf(REGION_CODES, v) && set('region', v)}
          error={errors.region}
        />
        <TextField
          id="locationDetail"
          label={t('submit.locationDetail')}
          optional
          value={form.locationDetail}
          onChange={(v) => set('locationDetail', v)}
          error={errors.locationDetail}
        />
        <TextField
          id="relatedOffice"
          label={t('submit.relatedOffice')}
          hint={t('submit.relatedOfficeHint')}
          optional
          value={form.relatedOffice}
          onChange={(v) => set('relatedOffice', v)}
          error={errors.relatedOffice}
        />

        <h2 className="heading-l mt-4 mb-6">{t('submit.youTitle')}</h2>
        <RadioGroup
          id="isAnonymous"
          label={t('submit.anonymous')}
          labelSize="normal"
          hint={t('submit.anonymousHint')}
          value={form.anonymous}
          onChange={(v) => isOneOf(['yes', 'no'] as const, v) && set('anonymous', v)}
          error={errors.isAnonymous}
          options={[
            {
              value: 'no',
              label: t('submit.anonymousNo'),
              reveal: (
                <>
                  <TextField
                    id="complainantName"
                    label={t('submit.name')}
                    value={form.complainantName}
                    onChange={(v) => set('complainantName', v)}
                    error={errors.complainantName}
                    autoComplete="name"
                    spellCheck={false}
                  />
                  <RadioGroup
                    id="preferredContact"
                    label={t('submit.contact')}
                    labelSize="normal"
                    options={contactOptions}
                    value={form.preferredContact}
                    onChange={(v) => isOneOf(CONTACT_METHODS, v) && set('preferredContact', v)}
                    error={errors.preferredContact}
                  />
                </>
              ),
            },
            { value: 'yes', label: t('submit.anonymousYes') },
          ]}
        />

        <p className="text-ink-muted mb-6">{t('submit.privacyNote')}</p>
        <Button type="submit" isDisabled={submit.isPending || !categories.isSuccess}>
          {submit.isPending ? t('submit.submitting') : t('submit.submitButton')}
        </Button>
      </form>
    </div>
  );
}
