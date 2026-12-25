import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, NetworkError } from '@/api/client';
import { useAppeal, type PublicComplaintStatus } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { TextField } from '@/components/ui/TextField';
import { formatDateTime } from '@/lib/format';

/**
 * "Disagree with the outcome?": the complainant can ask, once and within the appeal window, for
 * the outcome to be looked at again. The form opens from a button so the page stays calm.
 */
export function AppealForm({
  status,
  trackingCode,
  onAppealed,
}: {
  status: PublicComplaintStatus;
  trackingCode: string;
  onAppealed: (next: PublicComplaintStatus) => void;
}) {
  const { t, i18n } = useTranslation();
  const appeal = useAppeal();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(undefined);
    if (!reason.trim()) {
      setError(t('track.appealError'));
      return;
    }
    setError(undefined);
    appeal.mutate(
      { trackingCode, reason: reason.trim() },
      {
        onSuccess: onAppealed,
        onError: (failed) => {
          if (failed instanceof ApiError && failed.code === 'APPEAL_NOT_OPEN') {
            setFailure(t('track.appealClosed'));
          } else if (failed instanceof ApiError && failed.status === 400) {
            setError(failed.fieldErrors.reason?.[0] ?? t('track.appealError'));
          } else if (failed instanceof NetworkError) {
            setFailure(t('common.networkError'));
          } else {
            setFailure(t('common.serverError'));
          }
        },
      },
    );
  };

  return (
    <section
      aria-labelledby="appeal"
      className="border-line rounded-[var(--radius-card)] border bg-white p-5"
    >
      <h2 id="appeal" className="heading-m">
        {t('track.appealTitle')}
      </h2>
      {status.appealBy && (
        <p className="mt-2">
          {t('track.appealLead', { date: formatDateTime(status.appealBy, i18n.language) })}
        </p>
      )}
      {!open ? (
        <Button variant="secondary" className="mt-4 mb-0" onPress={() => setOpen(true)}>
          {t('track.appealStart')}
        </Button>
      ) : (
        <form noValidate onSubmit={onSubmit} className="mt-4">
          <ErrorSummary
            errors={error ? [{ id: 'appeal-reason', message: error }] : []}
            message={failure}
          />
          <TextField
            id="appeal-reason"
            geez
            label={t('track.appealReason')}
            hint={t('track.appealHint')}
            value={reason}
            onChange={setReason}
            multiline
            rows={5}
            maxLength={4000}
            error={error}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" isDisabled={appeal.isPending}>
              {appeal.isPending ? t('track.sending') : t('track.appealSend')}
            </Button>
            <Button variant="secondary" onPress={() => setOpen(false)}>
              {t('track.appealCancel')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
