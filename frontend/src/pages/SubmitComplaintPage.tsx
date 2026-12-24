import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { CompactFieldsContext } from '@/components/ui/fieldSize';
import { ApiError, NetworkError } from '@/api/client';
import {
  EVIDENCE_OPTIONS,
  limitsText,
  useUploadLimits,
  INCIDENT_STATUSES,
  useCategories,
  useSubmitComplaint,
  useWorkUnits,
  type ReportKind,
} from '@/api/complaints';
import { BackArrow, Button, secondaryLinkClass } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { CheckboxGroup } from '@/components/ui/CheckboxGroup';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { FileUpload } from '@/components/ui/FileUpload';
import { PublicPageBand, publicCard } from '@/components/ui/PublicPage';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Select } from '@/components/ui/Select';
import { SummaryList, type SummaryRow } from '@/components/ui/SummaryList';
import { TextField } from '@/components/ui/TextField';
import {
  emptyForm,
  errorsOn,
  FIELD_ORDER,
  firstStepWithErrors,
  fromServerErrors,
  stepsFor,
  toRequest,
  validate,
  type ComplaintForm,
  type FormErrors,
  type StepId,
} from '@/features/complaints/form';
import { localized } from '@/lib/format';
import { isOneOf } from '@/lib/guards';

const OTHER = 'OTHER';
const NOT_KNOWN = 'NOT_KNOWN';
const YES_NO = ['yes', 'no'] as const;

/**
 * A page's heading. Shown for a new page, it takes focus and the page scrolls to the top, for
 * screen readers and for people on small screens.
 */
function StepHeading({
  focus,
  compact,
  children,
}: {
  focus: boolean;
  compact: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focus) return;
    ref.current?.focus();
    window.scrollTo({ top: 0 });
  }, [focus]);
  return (
    <h2
      ref={ref}
      tabIndex={-1}
      className={`${compact ? 'mb-4 text-lg leading-tight font-bold sm:text-xl' : 'heading-m mb-6'} outline-none`}
    >
      {children}
    </h2>
  );
}

/** The public side takes tip-offs only: /complaints/new/tip. */
const KIND_BY_PATH: Record<string, ReportKind> = { tip: 'TIP' };

/** /complaints/new/:kind, with a fresh form for each kind. */
export function SubmitComplaintPage() {
  const { kind } = useParams();
  const reportKind = kind ? KIND_BY_PATH[kind] : undefined;
  if (kind === 'complaint') return <Navigate to="/complaints/new/tip" replace />;
  if (!reportKind) return <Navigate to="/" replace />;
  return <ReportForm key={reportKind} kind={reportKind} />;
}

/**
 * The report form, one page at a time. A complaint asks what it is about and how to reach the
 * complainant; a tip needs only what happened. "Would you like to give more details?" adds the
 * optional pages. Nothing is sent until the last page.
 */
function ReportForm({ kind }: { kind: ReportKind }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const categories = useCategories(kind);
  const workUnits = useWorkUnits();
  const submit = useSubmitComplaint();

  // The start page's quick report hands over what was already written, for someone who can say more.
  const state: unknown = useLocation().state;
  const handedOver =
    typeof state === 'object' && state !== null && 'description' in state ? state.description : '';
  const [form, setForm] = useState<ComplaintForm>(() =>
    typeof handedOver === 'string' && handedOver
      ? { ...emptyForm(kind), description: handedOver, wantsMore: 'yes' }
      : emptyForm(kind),
  );
  const [step, setStep] = useState<StepId>(() => stepsFor(form)[0]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formMessage, setFormMessage] = useState<string>();
  // A new page starts at its heading; when it opens with errors, the first field with an error takes focus.
  const [focusHeading, setFocusHeading] = useState(false);

  const lang = i18n.language;
  const complaint = kind === 'COMPLAINT';
  const limits = useUploadLimits();
  const limitText = limitsText(limits, lang);
  const steps = stepsFor(form);
  const index = Math.max(0, steps.indexOf(step));

  const set = <K extends keyof ComplaintForm>(key: K, value: ComplaintForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const yesNo =
    (key: 'hasWitnesses' | 'reportedElsewhere' | 'hasConflictOfInterest' | 'wantsMore') =>
    (value: string) =>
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

  function goTo(next: StepId, shown: FormErrors = {}) {
    setFocusHeading(Object.keys(shown).length === 0);
    setErrors(shown);
    setFormMessage(undefined);
    setStep(next);
  }

  function onContinue() {
    const here = errorsOn(step, validate(form, t, new Date(), limits));
    if (Object.keys(here).length > 0) {
      setErrors(here);
      return;
    }
    goTo(steps[index + 1] ?? 'review');
  }

  function onBack() {
    if (index === 0) void navigate('/');
    else goTo(steps[index - 1]);
  }

  /** Server errors on an earlier page take the person back there. */
  function showErrors(found: FormErrors) {
    const page = firstStepWithErrors(steps, found);
    if (page) goTo(page, errorsOn(page, found));
    else setFormMessage(t('common.serverError'));
  }

  function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step !== 'review') {
      onContinue();
      return;
    }
    const found = validate(form, t, new Date(), limits);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setErrors({});
    setFormMessage(undefined);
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
          showErrors(fromServerErrors(error.fieldErrors));
        } else if (error instanceof ApiError && error.status === 413) {
          showErrors({ files: t('errors.filesTooLarge', limitText) });
        } else if (error instanceof ApiError && error.status === 400) {
          // Too many files, or a malformed upload.
          showErrors({ files: t('errors.filesTooMany', limitText) });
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

  const typeChoices = (
    <CheckboxGroup
      id="tipTypeIds"
      label={
        complaint ? t('submit.complaintTypes') : `${t('submit.tipTypes')} ${t('common.optional')}`
      }
      labelSize="normal"
      hint={t('submit.tipTypesHint')}
      options={[
        ...(categories.data ?? []).map((c) => ({ value: c.id, label: localized(c.name, lang) })),
        {
          value: OTHER,
          label: t('submit.otherTipType'),
          reveal: (
            <TextField
              id="otherTipType"
              geez
              label={
                complaint ? t('submit.otherComplaintTypeLabel') : t('submit.otherTipTypeLabel')
              }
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
  );

  // The hint's last paragraph, when there are two, is the warning about sensitive details.
  const [descriptionHint, descriptionWarning] = (
    complaint ? t('submit.complaintDescriptionHint') : t('submit.descriptionHint')
  ).split(/\n\n(?=[^\n]*$)/);
  const description = (
    <>
      <TextField
        id="description"
        geez
        label={complaint ? t('submit.complaintDescription') : t('submit.description')}
        hint={descriptionHint}
        value={form.description}
        onChange={(v) => set('description', v)}
        error={errors.description}
        multiline
        rows={8}
      />
      {descriptionWarning && (
        <p className="border-logo-yellow/60 -mt-3 mb-8 flex gap-3 rounded-[var(--radius-control)] border bg-[#fff8e1] p-3 text-[0.9375rem] sm:-mt-5">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="mt-0.5 size-5 shrink-0 text-[#8a6100]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 3 2 20h20L12 3z M12 10v4 M12 17v.5" />
          </svg>
          <span>{descriptionWarning}</span>
        </p>
      )}
    </>
  );

  const wantsMore = (
    <RadioGroup
      tiles
      id="wantsMore"
      label={complaint ? t('submit.wantsMore') : t('submit.wantsMoreTip')}
      labelSize="normal"
      hint={complaint ? t('submit.wantsMoreHintComplaint') : t('submit.wantsMoreHintTip')}
      options={[
        { value: 'yes', label: t('submit.wantsMoreYes') },
        { value: 'no', label: t('submit.wantsMoreNo') },
      ]}
      value={form.wantsMore}
      onChange={yesNo('wantsMore')}
    />
  );

  const occurredOn = (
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
  );

  const reportedElsewhere = (
    <RadioGroup
      tiles
      id="reportedElsewhere"
      label={`${t('submit.reportedElsewhere')} ${t('common.optional')}`}
      labelSize="normal"
      options={yesNoOptions(
        <TextField
          id="reportedElsewhereTo"
          geez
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
  );

  const contact = (
    <>
      <TextField
        id="complainantName"
        geez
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
  );

  let content: ReactNode;
  switch (step) {
    case 'complaint':
      content = (
        <>
          {typeChoices}
          <Select
            id="workUnitId"
            label={t('submit.complaintWorkUnit')}
            placeholder={t('submit.workUnitPlaceholder')}
            options={units}
            value={form.workUnitId}
            onChange={(v) => set('workUnitId', v)}
            error={errors.workUnitId}
          />
          {description}
          {wantsMore}
        </>
      );
      break;
    case 'complaintMore':
      content = (
        <>
          {occurredOn}
          <FileUpload
            id="files"
            label={`${t('submit.complaintFiles')} ${t('common.optional')}`}
            hint={t('submit.complaintFilesHint', limitText)}
            files={form.files}
            onChange={(files) => set('files', files)}
            accept={limits.extensions.join(',')}
            maxFiles={limits.files}
            error={errors.files}
          />
          {reportedElsewhere}
        </>
      );
      break;
    case 'contact':
      content = (
        <>
          <p className="mb-6">{t('submit.contactLead')}</p>
          {contact}
        </>
      );
      break;
    case 'tipDescribe':
      content = (
        <>
          {description}
          {wantsMore}
        </>
      );
      break;
    case 'tipDetails':
      content = (
        <>
          {typeChoices}
          <Select
            id="workUnitId"
            label={`${t('submit.workUnit')} ${t('common.optional')}`}
            placeholder={t('submit.workUnitPlaceholder')}
            options={units}
            value={form.workUnitId}
            onChange={(v) => set('workUnitId', v)}
            error={errors.workUnitId}
          />
          {occurredOn}
          <RadioGroup
            tiles
            id="incidentStatus"
            label={`${t('submit.incidentStatus')} ${t('common.optional')}`}
            labelSize="normal"
            options={INCIDENT_STATUSES.map((value) => ({
              value,
              label: t(`submit.incident.${value}`),
            }))}
            value={form.incidentStatus}
            onChange={(v) => isOneOf(INCIDENT_STATUSES, v) && set('incidentStatus', v)}
            error={errors.incidentStatus}
          />
          <TextField
            id="suspectNames"
            geez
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
            label={`${t('submit.harms')} ${t('common.optional')}`}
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
            geez
            label={t('submit.otherHarm')}
            optional
            value={form.otherHarm}
            onChange={(v) => set('otherHarm', v)}
            error={errors.otherHarm}
          />
        </>
      );
      break;
    case 'tipEvidence':
      content = (
        <>
          <RadioGroup
            tiles
            id="evidence"
            label={`${t('submit.evidence')} ${t('common.optional')}`}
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
                      geez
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
                    geez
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
            tiles
            id="hasWitnesses"
            label={`${t('submit.hasWitnesses')} ${t('common.optional')}`}
            labelSize="normal"
            hint={t('submit.hasWitnessesHint')}
            options={yesNoOptions()}
            value={form.hasWitnesses}
            onChange={yesNo('hasWitnesses')}
            error={errors.hasWitnesses}
          />
          {reportedElsewhere}
          <RadioGroup
            tiles
            id="hasConflictOfInterest"
            label={`${t('submit.conflictOfInterest')} ${t('common.optional')}`}
            labelSize="normal"
            hint={t('submit.conflictOfInterestHint')}
            options={yesNoOptions()}
            value={form.hasConflictOfInterest}
            onChange={yesNo('hasConflictOfInterest')}
            error={errors.hasConflictOfInterest}
          />
        </>
      );
      break;
    case 'tipYou':
      content = (
        <RadioGroup
          tiles
          id="isAnonymous"
          label={t('submit.anonymous')}
          labelSize="normal"
          hint={t('submit.tipYouLead')}
          value={form.anonymous}
          onChange={(v) => isOneOf(YES_NO, v) && set('anonymous', v)}
          error={errors.isAnonymous}
          options={[
            { value: 'yes', label: t('submit.anonymousYes'), hint: t('submit.anonymousYesHint') },
            {
              value: 'no',
              label: t('submit.anonymousNo'),
              hint: t('submit.anonymousNoHint'),
              reveal: contact,
            },
          ]}
        />
      );
      break;
    case 'review':
      content = (
        <>
          <p className="mb-6">{t('submit.reviewLead')}</p>
          <SummaryList rows={reviewRows()} />
          <Checkbox
            id="declaredTruthful"
            label={t('submit.declaration')}
            checked={form.declaredTruthful}
            onChange={(v) => set('declaredTruthful', v)}
            error={errors.declaredTruthful}
          />
        </>
      );
      break;
  }

  /** The answers so far, each with a way back to its page. */
  function reviewRows(): SummaryRow[] {
    const more = form.wantsMore === 'yes';
    const notGiven = <span className="text-ink-muted">{t('submit.notGiven')}</span>;
    const typeNames = [
      ...(categories.data ?? [])
        .filter((c) => form.tipTypeIds.includes(c.id))
        .map((c) => localized(c.name, lang)),
      ...(form.otherSelected && form.otherTipType.trim() ? [form.otherTipType.trim()] : []),
    ].join(', ');
    const unit = units.find((u) => u.value === form.workUnitId)?.label;
    const row = (key: string, label: string, value: ReactNode, page: StepId): SummaryRow => ({
      key,
      label,
      value: (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 break-words whitespace-pre-line">{value}</div>
          <AriaButton
            className="text-link data-[focus-visible]:outline-focus-ring shrink-0 cursor-default rounded-[2px] font-semibold underline outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2"
            onPress={() => goTo(page)}
            aria-label={t('submit.changeWhat', { what: label })}
          >
            {t('submit.change')}
          </AriaButton>
        </div>
      ),
    });
    const identity = `${form.complainantName.trim()}, ${form.complainantPhone.trim()}`;
    if (complaint) {
      return [
        row('type', t('submit.complaintTypes'), typeNames || notGiven, 'complaint'),
        row('unit', t('submit.complaintWorkUnit'), unit ?? notGiven, 'complaint'),
        row('description', t('submit.complaintDescription'), form.description.trim(), 'complaint'),
        ...(more
          ? [
              row(
                'occurredOn',
                t('submit.occurredOn'),
                form.occurredOn || notGiven,
                'complaintMore',
              ),
              row(
                'files',
                t('submit.complaintFiles'),
                form.files.length ? t('submit.filesCount', { count: form.files.length }) : notGiven,
                'complaintMore',
              ),
            ]
          : []),
        row('contact', t('submit.steps.contact'), identity, 'contact'),
      ];
    }
    const anonymous = form.anonymous !== 'no';
    return [
      row('description', t('submit.description'), form.description.trim(), 'tipDescribe'),
      row(
        'more',
        t('submit.moreDetails'),
        more ? t('submit.moreGiven') : t('submit.moreNotGiven'),
        'tipDescribe',
      ),
      ...(more
        ? [
            row('type', t('submit.tipTypes'), typeNames || notGiven, 'tipDetails'),
            row('unit', t('submit.workUnit'), unit ?? notGiven, 'tipDetails'),
            row(
              'evidence',
              t('submit.evidence'),
              form.evidence ? t(`submit.evidenceOption.${form.evidence}`) : notGiven,
              'tipEvidence',
            ),
          ]
        : []),
      row(
        'you',
        t('submit.howReporting'),
        anonymous ? t('submit.anonymousYes') : `${t('submit.anonymousNo')}: ${identity}`,
        more ? 'tipYou' : 'tipDescribe',
      ),
    ];
  }

  const last = step === 'review';
  const title = complaint ? t('submit.complaintTitle') : t('submit.tipTitle');
  return (
    <CompactFieldsContext value={complaint}>
      <div className={`bg-page flex-1 pb-14 ${complaint ? 'text-sm' : ''}`}>
        <PublicPageBand
          title={title}
          compact={complaint}
          lead={
            index === 0 ? (complaint ? t('submit.complaintLead') : t('submit.tipLead')) : undefined
          }
        >
          {ready && <Stepper steps={steps} index={index} compact={complaint} />}
        </PublicPageBand>

        <div className="wide-width mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className={`${publicCard} ${complaint ? 'text-sm' : ''}`}>
            {!ready && (
              <div className="p-5 sm:p-8">
                {failed ? (
                  <div className="border-error border-l-4 pl-4">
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
                ) : (
                  <p>{t('common.loading')}</p>
                )}
                <Link to="/" className={`${secondaryLinkClass} mt-6`}>
                  <BackArrow />
                  {t('common.back')}
                </Link>
              </div>
            )}

            {ready && (
              <form noValidate onSubmit={onSend}>
                <div className="px-5 pt-6 pb-2 sm:px-8 sm:pt-8">
                  <ErrorSummary errors={summary} message={formMessage} />
                  <p className="text-ink-muted mb-1 text-sm font-semibold">
                    {t('submit.stepOf', { current: index + 1, total: steps.length })}
                  </p>
                  <StepHeading key={step} focus={focusHeading} compact={complaint}>
                    {t(`submit.steps.${step}`)}
                  </StepHeading>
                  {content}
                </div>
                <div className="border-line-soft flex flex-wrap items-center justify-between gap-4 border-t bg-[#fafbfc] px-5 py-4 sm:px-8">
                  <Button variant="secondary" onPress={onBack} className="gap-2">
                    <BackArrow />
                    {t('submit.back')}
                  </Button>
                  <Button type="submit" isDisabled={last && submit.isPending}>
                    {last
                      ? submit.isPending
                        ? t('submit.submitting')
                        : t('submit.submitButton')
                      : t('submit.next')}
                  </Button>
                </div>
              </form>
            )}
          </div>

          <aside className={`${publicCard} p-5 sm:p-6 lg:sticky lg:top-6`}>
            <h2 className={`${complaint ? 'text-base' : 'text-lg'} font-bold`}>
              {t('home.howTitle')}
            </h2>
            <ol className="mt-4 space-y-4">
              {(['step1', 'step2', 'step3'] as const).map((key, i) => (
                <li key={key} className="flex gap-3">
                  <span
                    aria-hidden
                    className="bg-brand/10 text-brand inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold">{t(`home.${key}Title`)}</span>
                    <span className="text-ink-muted block text-[0.8125rem] sm:text-sm">
                      {t(`home.${key}Body`)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    </CompactFieldsContext>
  );
}

/** The pages of the form as numbered steps: done ones ticked, the current one in brand green. */
function Stepper({ steps, index, compact }: { steps: StepId[]; index: number; compact: boolean }) {
  const { t } = useTranslation();
  return (
    <ol aria-hidden className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-3">
      {steps.map((id, i) => {
        const done = i < index;
        const current = i === index;
        return (
          <li key={id} className="flex items-center gap-2">
            <span
              className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                done
                  ? 'bg-brand text-white'
                  : current
                    ? 'bg-brand ring-brand/25 text-white ring-4'
                    : 'border-line bg-surface text-ink-muted border'
              }`}
            >
              {done ? '✓' : i + 1}
            </span>
            <span
              className={`${compact ? 'text-xs' : 'text-sm'} ${current ? 'text-ink font-semibold' : 'text-ink-muted hidden sm:inline'}`}
            >
              {t(`submit.steps.${id}`)}
            </span>
            {i < steps.length - 1 && (
              <span aria-hidden className="bg-line mx-1 hidden h-px w-6 sm:block" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
