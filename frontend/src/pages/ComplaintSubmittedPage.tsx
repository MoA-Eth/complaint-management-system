import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { SubmittedComplaint } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { formatDateTime } from '@/lib/format';
import { isRecord } from '@/lib/guards';

function isSubmitted(value: unknown): value is SubmittedComplaint {
  return (
    isRecord(value) &&
    typeof value.referenceNumber === 'string' &&
    typeof value.trackingCode === 'string' &&
    typeof value.submittedAt === 'string'
  );
}

/**
 * Shows the reference number and tracking code once. They arrive in router state (memory only),
 * so after a reload or on a shared computer the code is gone, by design.
 */
export function ComplaintSubmittedPage() {
  const { t, i18n } = useTranslation();
  const state: unknown = useLocation().state;
  const result = isRecord(state) ? state.result : undefined;

  if (!isSubmitted(result)) {
    return (
      <div className="max-w-2xl">
        <h1 className="heading-xl">{t('submitted.goneTitle')}</h1>
        <p className="mt-5">{t('submitted.goneBody')}</p>
        <p className="mt-5">
          <Link to="/complaints/track">{t('submitted.trackLink')}</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="bg-brand p-6 text-center text-white sm:p-9">
        <h1 className="heading-xl">{t('submitted.panelTitle')}</h1>
        <p className="mt-6 text-lg sm:text-2xl">{t('submitted.referenceLabel')}</p>
        <p
          className="mt-1 text-2xl font-bold tracking-wide break-all sm:text-4xl"
          data-testid="reference-number"
        >
          {result.referenceNumber}
        </p>
        <p className="mt-6 text-lg sm:text-2xl">{t('submitted.trackingLabel')}</p>
        <p
          className="mt-1 font-mono text-2xl font-bold tracking-[0.2em] sm:text-4xl"
          data-testid="tracking-code"
        >
          {result.trackingCode}
        </p>
      </div>

      <div className="border-ink mt-8 border-l-[10px] pl-4">
        <p className="font-bold">{t('submitted.keepThese')}</p>
        <p className="mt-2">{t('submitted.keepTheseDetail')}</p>
      </div>
      <p className="text-ink-muted mt-6">
        {t('submitted.submittedOn', { date: formatDateTime(result.submittedAt, i18n.language) })}
      </p>
      <Button variant="secondary" className="mt-6 print:hidden" onPress={() => window.print()}>
        {t('submitted.print')}
      </Button>

      <h2 className="heading-m mt-12">{t('submitted.nextTitle')}</h2>
      <p className="mt-3">{t('submitted.next1')}</p>
      <p className="mt-3">{t('submitted.next2')}</p>
      <p className="mt-3">{t('submitted.next3')}</p>
      <p className="mt-6 print:hidden">
        <Link to="/complaints/track">{t('submitted.trackLink')}</Link>
      </p>
      <p className="mt-3 print:hidden">
        <Link to="/complaints/new">{t('submitted.another')}</Link>
      </p>
    </div>
  );
}
