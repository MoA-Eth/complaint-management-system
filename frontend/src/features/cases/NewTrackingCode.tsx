import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNewTrackingCode, type StaffComplaintDetail } from '@/api/staff';
import { Dialog, DialogActions } from '@/components/staff/Dialog';
import { SmallButton } from '@/components/staff/controls';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { errorMessage } from '@/lib/errors';

/**
 * For a complainant who lost their tracking code: after checking who they are, a team lead gives
 * them a new one. It is shown once; the old code stops working.
 */
export function NewTrackingCode({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const issue = useNewTrackingCode(complaint.id);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!complaint.canReissueTrackingCode) return null;

  const close = () => {
    setOpen(false);
    setCode(null);
    setCopied(false);
    issue.reset();
  };
  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <SmallButton className="mt-3" onPress={() => setOpen(true)}>
        {t('trackingCode.button')}
      </SmallButton>
      <Dialog
        title={code ? t('trackingCode.issuedTitle') : t('trackingCode.title')}
        isOpen={open}
        // Once the code is on screen, it closes only by the button, so it is not lost by a stray click.
        isDismissable={!code}
        onOpenChange={(isOpen) => !isOpen && close()}
      >
        {code ? (
          <div>
            <p>{t('trackingCode.issuedIntro', { reference: complaint.referenceNumber })}</p>
            <div className="border-line bg-surface-muted my-4 rounded-[var(--radius-control)] border p-4">
              <p className="text-ink-muted text-sm font-semibold">{t('track.trackingCode')}</p>
              <p
                data-testid="new-tracking-code"
                className="mt-1 font-mono text-2xl font-bold tracking-wider select-all"
              >
                {code}
              </p>
            </div>
            <ul className="mb-5 list-disc space-y-1 pl-5">
              <li>{t('trackingCode.once')}</li>
              <li>{t('trackingCode.privately')}</li>
            </ul>
            <DialogActions>
              <SmallButton icon="copy" onPress={() => void copy()}>
                {copied ? t('users.copied') : t('users.copy')}
              </SmallButton>
              <SmallButton variant="primary" onPress={close}>
                {t('users.tempDone')}
              </SmallButton>
            </DialogActions>
            <p className="sr-only" aria-live="polite">
              {copied ? t('users.copied') : ''}
            </p>
          </div>
        ) : (
          <div>
            <ErrorSummary
              errors={[]}
              message={issue.error ? errorMessage(t, issue.error) : undefined}
            />
            <p className="mb-3">
              {t('trackingCode.body', { reference: complaint.referenceNumber })}
            </p>
            <ul className="mb-5 list-disc space-y-1 pl-5">
              <li>{t('trackingCode.checkIdentity')}</li>
              <li>{t('trackingCode.oldStops')}</li>
              <li>{t('trackingCode.audited')}</li>
            </ul>
            <DialogActions>
              <SmallButton onPress={close}>{t('common.cancel')}</SmallButton>
              <SmallButton
                variant="primary"
                isDisabled={issue.isPending}
                onPress={() =>
                  issue.mutate(undefined, { onSuccess: (r) => setCode(r.trackingCode) })
                }
              >
                {t('trackingCode.confirm')}
              </SmallButton>
            </DialogActions>
          </div>
        )}
      </Dialog>
    </>
  );
}
