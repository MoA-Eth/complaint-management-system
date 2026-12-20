import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import {
  EVIDENCE_OPTIONS,
  limitsText,
  useUploadLimits,
  INCIDENT_STATUSES,
  useCategories,
  useSubmitComplaint,
  useWorkUnits,
} from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { CheckboxGroup } from '@/components/ui/CheckboxGroup';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { FileUpload } from '@/components/ui/FileUpload';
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

const OTHER = 'OTHER';
const NOT_KNOWN = 'NOT_KNOWN';
const YES_NO = ['yes', 'no'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-rule mt-10 border-t-2 pt-8 first:mt-0 first:border-t-0 first:pt-0">
      <h2 className="heading-m mb-5">{title}</h2>
      {children}
    </section>
  );
}

/**
 * The Ministry's corruption and misconduct complaint form, on one page in its five parts:
 * the wrongdoing, what happened, evidence, earlier reports, and the reporter.
 */
export function SubmitComplaintPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const categories = useCategories();
  const workUnits = useWorkUnits();
  const submit = useSubmitComplaint();

  const [form, setForm] = useState<ComplaintForm>(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState<string>();

  const lang = i18n.language;
  const limits = useUploadLimits();
  const limitText = limitsText(limits, lang);
  const set = <K extends keyof ComplaintForm>(key: K, value: ComplaintForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const yesNo =
    (key: 'hasWitnesses' | 'reportedElsewhere' | 'hasConflictOfInterest') => (value: string) =>
      isOneOf(YES_NO, value) && set(key, value);
  const yesNoOptions = (reveal?: ReactNode) => [
    { value: 'yes', label: t('submit.yes'), reveal },
    { value: 'no', label: t('submit.no') },
  ];

  const ready = categories.isSuccess && workUnits.isSuccess;
  const failed = categories.isError || workUnits.isError;
  const units = (workUnits.data ?? []).map((unit) => ({
    value: unit.id,
    label: localized(unit.name, lang),
  }));

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate(form, t, new Date(), limits);
    setErrors(found);
    setFormMessage(undefined);
    if (Object.keys(found).length > 0) return;

    submit.mutate(toRequest(form, lang), {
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
          setErrors(fromServerErrors(error.fieldErrors));
        } else if (error instanceof ApiError && error.status === 413) {
          setErrors({ files: t('errors.filesTooLarge', limitText) });
        } else if (error instanceof ApiError && error.status === 400) {
          // Too many files, or a malformed upload.
          setErrors({ files: t('errors.filesTooMany', limitText) });
        } else if (error instanceof ApiError && error.code === 'SCAN_UNAVAILABLE') {
          setFormMessage(t('errors.scanUnavailable'));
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
  const harms = [
    ...(form.harmToInstitution ? ['institution'] : []),
    ...(form.harmToPeople ? ['people'] : []),
  ];

  return (
    <div className="max-w-2xl">
      <Link to="/" className="mb-6 inline-block text-base">
        ‹ {t('common.back')}
      </Link>
      <ErrorSummary errors={summary} message={formMessage} />
      <h1 className="heading-l mb-4">{t('submit.title')}</h1>
      <p className="mb-8 text-lg">{t('submit.lead')}</p>

      {!ready && !failed && <p className="mb-8">{t('common.loading')}</p>}
      {failed && (
        <div className="border-error mb-8 border-l-4 pl-4">
          <p className="font-bold">{t('errors.listsFailed')}</p>
          <Button
            variant="secondary"
            className="mt-3"
            onPress={() => {
              void categories.refetch();
              void workUnits.refetch();
            }}
          >
            {t('common.tryAgain')}
          </Button>
        </div>
      )}

      {ready && (
        <form noValidate onSubmit={onSubmit}>
          <Section title={t('submit.basicsTitle')}>
            <CheckboxGroup
              id="tipTypeIds"
              label={t('submit.tipTypes')}
              labelSize="normal"
              hint={t('submit.tipTypesHint')}
              options={[
                ...categories.data.map((c) => ({ value: c.id, label: localized(c.name, lang) })),
                {
                  value: OTHER,
                  label: t('submit.otherTipType'),
                  reveal: (
                    <TextField
                      id="otherTipType"
                      label={t('submit.otherTipTypeLabel')}
                      value={form.otherTipType}
                      onChange={(v) => set('otherTipType', v)}
                      error={errors.otherTipType}
                    />
                  ),
                },
              ]}
              value={[...form.tipTypeIds, ...(form.otherSelected ? [OTHER] : [])]}
              onChange={(values) =>
                setForm((f) => ({
                  ...f,
                  tipTypeIds: values.filter((v) => v !== OTHER),
                  otherSelected: values.includes(OTHER),
                }))
              }
              error={errors.tipTypeIds}
            />
            <Select
              id="workUnitId"
              label={t('submit.workUnit')}
              placeholder={t('submit.workUnitPlaceholder')}
              options={units}
              value={form.workUnitId}
              onChange={(v) => set('workUnitId', v)}
              error={errors.workUnitId}
            />
            <TextField
              id="occurredOn"
              label={t('submit.occurredOn')}
              hint={t('submit.occurredOnHint')}
              optional
              type="date"
              width="medium"
              value={form.occurredOn}
              onChange={(v) => set('occurredOn', v)}
              error={errors.occurredOn}
            />
            <RadioGroup
              id="incidentStatus"
              label={t('submit.incidentStatus')}
              labelSize="normal"
              options={INCIDENT_STATUSES.map((value) => ({
                value,
                label: t(`submit.incident.${value}`),
              }))}
              value={form.incidentStatus}
              onChange={(v) => isOneOf(INCIDENT_STATUSES, v) && set('incidentStatus', v)}
              error={errors.incidentStatus}
            />
          </Section>

          <Section title={t('submit.detailsTitle')}>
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
            <TextField
              id="suspectNames"
              label={t('submit.suspectNames')}
              hint={t('submit.suspectNamesHint')}
              optional
              value={form.suspectNames}
              onChange={(v) => set('suspectNames', v)}
              error={errors.suspectNames}
              spellCheck={false}
            />
            <Select
              id="suspectWorkUnitId"
              label={`${t('submit.suspectWorkUnit')} ${t('common.optional')}`}
              placeholder={t('submit.workUnitPlaceholder')}
              options={[{ value: NOT_KNOWN, label: t('submit.notKnown') }, ...units]}
              value={form.suspectWorkUnitId}
              onChange={(v) => set('suspectWorkUnitId', v === NOT_KNOWN ? null : v)}
              error={errors.suspectWorkUnitId}
            />
            <TextField
              id="estimatedLossBirr"
              label={t('submit.estimatedLoss')}
              hint={t('submit.estimatedLossHint')}
              optional
              inputMode="decimal"
              width="medium"
              value={form.estimatedLoss}
              onChange={(v) => set('estimatedLoss', v)}
              error={errors.estimatedLossBirr}
            />
            <CheckboxGroup
              id="harms"
              label={t('submit.harms')}
              labelSize="normal"
              hint={t('submit.harmsHint')}
              options={[
                { value: 'institution', label: t('submit.harmToInstitution') },
                { value: 'people', label: t('submit.harmToPeople') },
              ]}
              value={harms}
              onChange={(values) =>
                setForm((f) => ({
                  ...f,
                  harmToInstitution: values.includes('institution'),
                  harmToPeople: values.includes('people'),
                }))
              }
            />
            <TextField
              id="otherHarm"
              label={t('submit.otherHarm')}
              optional
              value={form.otherHarm}
              onChange={(v) => set('otherHarm', v)}
              error={errors.otherHarm}
            />
          </Section>

          <Section title={t('submit.evidenceTitle')}>
            <RadioGroup
              id="evidence"
              label={t('submit.evidence')}
              labelSize="normal"
              options={EVIDENCE_OPTIONS.map((value) => ({
                value,
                label: t(`submit.evidenceOption.${value}`),
                reveal:
                  value === 'HAS_EVIDENCE' ? (
                    <>
                      <FileUpload
                        id="files"
                        label={t('submit.files')}
                        hint={t('submit.filesHint', limitText)}
                        files={form.files}
                        onChange={(files) => set('files', files)}
                        accept={limits.extensions.join(',')}
                        maxFiles={limits.files}
                        error={errors.files}
                      />
                      <TextField
                        id="evidenceNote"
                        label={t('submit.evidenceNote')}
                        hint={t('submit.evidenceNoteHint')}
                        optional
                        multiline
                        rows={3}
                        value={form.evidenceNote}
                        onChange={(v) => set('evidenceNote', v)}
                        error={errors.evidenceNote}
                      />
                    </>
                  ) : value === 'KNOWS_LOCATION' ? (
                    <TextField
                      id="evidenceNote"
                      label={t('submit.evidenceLocation')}
                      optional
                      multiline
                      rows={3}
                      value={form.evidenceNote}
                      onChange={(v) => set('evidenceNote', v)}
                      error={errors.evidenceNote}
                    />
                  ) : undefined,
              }))}
              value={form.evidence}
              onChange={(v) => isOneOf(EVIDENCE_OPTIONS, v) && set('evidence', v)}
              error={errors.evidence}
            />
            <RadioGroup
              id="hasWitnesses"
              label={t('submit.hasWitnesses')}
              labelSize="normal"
              hint={t('submit.hasWitnessesHint')}
              options={yesNoOptions()}
              value={form.hasWitnesses}
              onChange={yesNo('hasWitnesses')}
              error={errors.hasWitnesses}
            />
          </Section>

          <Section title={t('submit.earlierTitle')}>
            <RadioGroup
              id="reportedElsewhere"
              label={t('submit.reportedElsewhere')}
              labelSize="normal"
              options={yesNoOptions(
                <TextField
                  id="reportedElsewhereTo"
                  label={t('submit.reportedElsewhereTo')}
                  optional
                  value={form.reportedElsewhereTo}
                  onChange={(v) => set('reportedElsewhereTo', v)}
                  error={errors.reportedElsewhereTo}
                />,
              )}
              value={form.reportedElsewhere}
              onChange={yesNo('reportedElsewhere')}
              error={errors.reportedElsewhere}
            />
            <RadioGroup
              id="hasConflictOfInterest"
              label={t('submit.conflictOfInterest')}
              labelSize="normal"
              hint={t('submit.conflictOfInterestHint')}
              options={yesNoOptions()}
              value={form.hasConflictOfInterest}
              onChange={yesNo('hasConflictOfInterest')}
              error={errors.hasConflictOfInterest}
            />
          </Section>

          <Section title={t('submit.youTitle')}>
            <RadioGroup
              id="isAnonymous"
              label={t('submit.anonymous')}
              labelSize="normal"
              value={form.anonymous}
              onChange={(v) => isOneOf(YES_NO, v) && set('anonymous', v)}
              error={errors.isAnonymous}
              options={[
                {
                  value: 'yes',
                  label: t('submit.anonymousYes'),
                  hint: t('submit.anonymousYesHint'),
                },
                {
                  value: 'no',
                  label: t('submit.anonymousNo'),
                  hint: t('submit.anonymousNoHint'),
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
                      <TextField
                        id="complainantEmail"
                        label={t('submit.email')}
                        optional
                        value={form.complainantEmail}
                        onChange={(v) => set('complainantEmail', v)}
                        error={errors.complainantEmail}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        spellCheck={false}
                        width="medium"
                      />
                    </>
                  ),
                },
              ]}
            />
            <Checkbox
              id="declaredTruthful"
              label={t('submit.declaration')}
              checked={form.declaredTruthful}
              onChange={(v) => set('declaredTruthful', v)}
              error={errors.declaredTruthful}
            />
          </Section>

          <Button type="submit" isDisabled={submit.isPending}>
            {submit.isPending ? t('submit.submitting') : t('submit.submitButton')}
          </Button>
        </form>
      )}
    </div>
  );
}
