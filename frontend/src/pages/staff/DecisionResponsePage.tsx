import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/api/auth';
import {
  useRecordDecisionResponse,
  useStaffComplaint,
  useStaffComplaints,
} from '@/api/staff';
import { KindTag } from '@/features/cases/KindTag';
import { PriorityTag } from '@/features/cases/Priority';
import { StatusTag } from '@/components/ui/StatusTag';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { PageHeader, Panel, SmallButton } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { Select } from '@/components/ui/Select';
import { SummaryList } from '@/components/ui/SummaryList';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/staff/Toasts';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { formatDateTime, localized } from '@/lib/format';

type DecisionField = 'complaintId' | 'decisionTaken' | 'decisionDate' | 'remark';

export function DecisionResponsePage() {
  const { t, i18n } = useTranslation();
  const meId = useMe().data?.user.id;
  const cases = useStaffComplaints({ assignee: 'me', status: 'AWAITING_DECISION' }, 100);
  const save = useRecordDecisionResponse();
  const [complaintId, setComplaintId] = useState('');
  const [decisionTaken, setDecisionTaken] = useState('');
  const [decisionDate, setDecisionDate] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<Partial<Record<DecisionField, string>>>({});

  const eligibleCases = (cases.data?.items ?? []).filter((item) => item.assignee?.id === meId);
  const selectedListItem = eligibleCases.find((item) => item.id === complaintId) ?? null;
  const selectedComplaint = useStaffComplaint(complaintId, Boolean(complaintId));
  const detail = selectedComplaint.data;
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<DecisionField, string>> = {};
    if (!complaintId) found.complaintId = t('decisionResponse.complaintRequired');
    if (!decisionTaken.trim()) found.decisionTaken = t('decisionResponse.decisionRequired');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(decisionDate)) {
      found.decisionDate = t('decisionResponse.dateRequired');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    save.mutate(
      {
        complaintId,
        decisionTaken: decisionTaken.trim(),
        decisionDate,
        ...(remark.trim() ? { remark: remark.trim() } : {}),
      },
      {
        onSuccess: () => {
          setComplaintId('');
          setDecisionTaken('');
          setDecisionDate('');
          setRemark('');
          toast.success(t('decisionResponse.saved'));
        },
        onError: (error) => {
          const mapped = fieldErrorsFor(error, {
            complaintId: 'complaintId',
            decisionTaken: 'decisionTaken',
            decisionDate: 'decisionDate',
            remark: 'remark',
          });
          setErrors(mapped.byField);
        },
      },
    );
  };

  const failure =
    save.error && Object.keys(errors).length === 0 ? errorMessage(t, save.error) : undefined;
  const summaryErrors: SummaryError[] = Object.entries(errors).map(([id, message]) => ({
    id: `decision-${id}`,
    message: message ?? '',
  }));

  return (
    <>
      <title>{`${t('decisionResponse.title')} | ${t('common.serviceName')}`}</title>
      <PageHeader
        eyebrow={t('staffNav.myCases')}
        title={t('decisionResponse.title')}
        description={t('decisionResponse.description')}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(19rem,0.9fr)]">
        <Panel label={t('decisionResponse.form')}>
          {cases.isPending ? (
            <p className="text-ink-muted">{t('common.loading')}</p>
          ) : cases.isError ? (
            <QueryError error={cases.error} onRetry={() => void cases.refetch()} />
          ) : eligibleCases.length === 0 ? (
            <p className="text-ink-muted">{t('decisionResponse.noEligibleCases')}</p>
          ) : (
            <form noValidate onSubmit={onSubmit} className="max-w-3xl">
              <ErrorSummary errors={summaryErrors} message={failure} />
              <Select
                id="decision-complaint"
                label={t('decisionResponse.complaintId')}
                placeholder={t('decisionResponse.chooseComplaint')}
                options={eligibleCases.map((item) => ({
                  value: item.id,
                  label: `${item.referenceNumber} · ${item.summary}`,
                }))}
                value={complaintId || null}
                onChange={(id) => {
                  save.reset();
                  setErrors({});
                  setComplaintId(id);
                }}
                error={errors.complaintId}
              />
              <TextField
                id="decision-taken"
                label={t('decisionResponse.decisionTaken')}
                value={decisionTaken}
                onChange={setDecisionTaken}
                multiline
                rows={5}
                maxLength={10000}
                error={errors.decisionTaken}
              />
              <TextField
                id="decision-date"
                label={t('decisionResponse.decisionDate')}
                value={decisionDate}
                onChange={setDecisionDate}
                type="date"
                error={errors.decisionDate}
              />
              <TextField
                id="decision-remark"
                label={t('decisionResponse.remark')}
                value={remark}
                onChange={setRemark}
                multiline
                rows={3}
                maxLength={4000}
                optional
                error={errors.remark}
              />
              <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
                {t('decisionResponse.submit')}
              </SmallButton>
            </form>
          )}
        </Panel>

        <Panel label={t('decisionResponse.casePreview')}>
          {!complaintId ? (
            <p className="text-ink-muted">{t('decisionResponse.selectCasePreview')}</p>
          ) : selectedComplaint.isPending ? (
            <p className="text-ink-muted">{t('common.loading')}</p>
          ) : selectedComplaint.isError ? (
            <QueryError error={selectedComplaint.error} onRetry={() => void selectedComplaint.refetch()} />
          ) : detail ? (
            <div className="space-y-5">
              <div>
                <p className="text-ink-muted text-sm font-semibold">{detail.referenceNumber}</p>
                <h2 className="mt-1 text-xl leading-tight font-bold">
                  {detail.tipTypes.length > 0
                    ? detail.tipTypes.map((type) => localized(type.name, i18n.language)).join(', ')
                    : t(`kinds.${detail.kind}`)}
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StatusTag status={detail.status} />
                  <PriorityTag priority={detail.priority} />
                  <KindTag kind={detail.kind} />
                </div>
              </div>
              <section aria-labelledby="decision-case-description">
                <h3 id="decision-case-description" className="mb-1 font-semibold">
                  {t('decisionResponse.descriptionLabel')}
                </h3>
                <p className="break-words whitespace-pre-wrap">{detail.description}</p>
              </section>
              {detail.decisionRecommendation && (
                <section aria-labelledby="decision-case-recommendation">
                  <h3 id="decision-case-recommendation" className="mb-1 font-semibold">
                    {t('decisionResponse.recommendation')}
                  </h3>
                  <p className="break-words whitespace-pre-wrap">
                    {detail.decisionRecommendation}
                  </p>
                </section>
              )}
              <SummaryList
                rows={[
                  {
                    key: 'received',
                    label: t('decisionResponse.received'),
                    value: formatDateTime(detail.receivedAt, i18n.language),
                  },
                  {
                    key: 'workUnit',
                    label: t('decisionResponse.workUnit'),
                    value: detail.workUnit ? localized(detail.workUnit.name, i18n.language) : '—',
                  },
                  {
                    key: 'responsibleUnit',
                    label: t('decisionResponse.responsibleUnit'),
                    value: detail.responsibleUnit
                      ? localized(detail.responsibleUnit.name, i18n.language)
                      : '—',
                  },
                  {
                    key: 'assignee',
                    label: t('decisionResponse.caseOfficer'),
                    value: detail.assignee?.name ?? '—',
                  },
                  {
                    key: 'dueAt',
                    label: t('decisionResponse.targetDate'),
                    value: detail.dueAt ? formatDateTime(detail.dueAt, i18n.language) : '—',
                  },
                ]}
              />
            </div>
          ) : selectedListItem ? (
            <p>{selectedListItem.summary}</p>
          ) : null}
        </Panel>
      </div>
    </>
  );
}
