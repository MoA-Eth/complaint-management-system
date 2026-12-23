import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/api/auth';
import { useRecordDecisionResponse, useStaffComplaints } from '@/api/staff';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { PageHeader, Panel, SmallButton } from '@/components/staff/controls';
import { QueryError } from '@/components/staff/QueryError';
import { Select } from '@/components/ui/Select';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/staff/Toasts';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';

type DecisionField = 'complaintId' | 'decisionTaken' | 'decisionDate' | 'remark';

export function DecisionResponsePage() {
  const { t } = useTranslation();
  const meId = useMe().data?.user.id;
  const cases = useStaffComplaints({ assignee: 'me', status: 'AWAITING_DECISION' });
  const save = useRecordDecisionResponse();
  const [complaintId, setComplaintId] = useState('');
  const [decisionTaken, setDecisionTaken] = useState('');
  const [decisionDate, setDecisionDate] = useState('');
  const [remark, setRemark] = useState('');
  const [errors, setErrors] = useState<Partial<Record<DecisionField, string>>>({});

  const eligibleCases = (cases.data?.items ?? []).filter((item) => item.assignee?.id === meId);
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
      <Panel label={t('decisionResponse.form')}>
        {cases.isPending ? (
          <p>{t('common.loading')}</p>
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
              onChange={setComplaintId}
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
    </>
  );
}
