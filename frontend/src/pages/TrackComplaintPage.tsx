import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useTrackComplaint, type PublicComplaintStatus } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { StatusTag } from '@/components/ui/StatusTag';
import { SummaryList } from '@/components/ui/SummaryList';
import { TextField } from '@/components/ui/TextField';
import { FeedbackForm, ratingKey } from '@/features/tracking/FeedbackForm';
import { InfoRequestReply } from '@/features/tracking/InfoRequestReply';
import { formatDateTime, formatTime, localized } from '@/lib/format';

type Field = 'referenceNumber' | 'trackingCode';

const REFERENCE = /^[A-Za-z]{3}-\d{4}-\d{8}$/;
const CODE = /^[0-9A-Za-z]{8}$/;

export function TrackComplaintPage() {
  const { t, i18n } = useTranslation();
  const track = useTrackComplaint();
  const [referenceNumber, setReferenceNumber] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string>();
  const [result, setResult] = useState<PublicComplaintStatus>();
  // Kept (off screen) so the complainant can answer a request for information.
  const [verifiedCode, setVerifiedCode] = useState('');
  const [answered, setAnswered] = useState(false);
  const [rated, setRated] = useState(false);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!REFERENCE.test(referenceNumber.trim()))
      found.referenceNumber = t('errors.referenceNumber');
    if (!CODE.test(trackingCode.replace(/[\s-]/g, '')))
      found.trackingCode = t('errors.trackingCode');
    setErrors(found);
    setMessage(undefined);
    if (Object.keys(found).length > 0) return;

    track.mutate(
      { referenceNumber: referenceNumber.trim(), trackingCode: trackingCode.trim() },
      {
        onSuccess: (status) => {
          setResult(status);
          setVerifiedCode(trackingCode.trim());
          setAnswered(false);
          setRated(false);
          // The code is no longer needed on screen once the complaint is shown.
          setTrackingCode('');
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'COMPLAINT_NOT_FOUND') {
            setMessage(t('track.notFound'));
          } else if (error instanceof ApiError && error.code === 'TRACKING_LOCKED') {
            const retryAt = typeof error.body.retryAt === 'string' ? error.body.retryAt : undefined;
            setMessage(
              t('track.locked', { time: retryAt ? formatTime(retryAt, i18n.language) : '' }),
            );
          } else if (error instanceof ApiError && error.status === 400) {
            setErrors({
              referenceNumber: error.fieldErrors.referenceNumber?.[0],
              trackingCode: error.fieldErrors.trackingCode?.[0],
            });
          } else if (error instanceof NetworkError) {
            setMessage(t('common.networkError'));
          } else {
            setMessage(t('common.serverError'));
          }
        },
      },
    );
  }

  if (result) {
    const tipTypes = [
      ...result.tipTypes.map((name) => localized(name, i18n.language)),
      ...(result.otherTipType ? [result.otherTipType] : []),
    ].join(', ');
    const detail = (t('statusDetail', { returnObjects: true }) as Record<string, string>)[
      result.status
    ];
    return (
      <div className="max-w-2xl">
        <h1 className="heading-l mb-6">
          {t('track.resultTitle', { reference: result.referenceNumber })}
        </h1>
        <div className="mb-8">
          <StatusTag status={result.status} />
          {detail && <p className="mt-3">{detail}</p>}
        </div>
        {answered && (
          <p aria-live="polite" className="border-logo-green mb-8 border-l-4 pl-5 font-semibold">
            {t('track.replySent')}
          </p>
        )}
        {rated && (
          <p aria-live="polite" className="border-logo-green mb-8 border-l-4 pl-5 font-semibold">
            {t('feedback.thanks')}
          </p>
        )}
        {result.canGiveFeedback && (
          <FeedbackForm
            status={result}
            trackingCode={verifiedCode}
            onGiven={(next) => {
              setResult(next);
              setRated(true);
            }}
          />
        )}
        {result.infoRequest && (
          <InfoRequestReply
            status={result}
            trackingCode={verifiedCode}
            onAnswered={(next) => {
              setResult(next);
              setAnswered(true);
            }}
          />
        )}
        <SummaryList
          rows={[
            { key: 'tipTypes', label: t('track.tipTypes'), value: tipTypes },
            {
              key: 'workUnit',
              label: t('track.workUnit'),
              value: localized(result.workUnit, i18n.language),
            },
            {
              key: 'submitted',
              label: t('track.submittedAt'),
              value: formatDateTime(result.submittedAt, i18n.language),
            },
            {
              key: 'updated',
              label: t('track.lastUpdatedAt'),
              value: formatDateTime(result.lastUpdatedAt, i18n.language),
            },
            {
              key: 'expected',
              label: t('track.expectedResolution'),
              value: result.expectedResolutionAt
                ? formatDateTime(result.expectedResolutionAt, i18n.language)
                : t('common.notSetYet'),
            },
            {
              key: 'response',
              label: t('track.response'),
              value: result.response ?? t('track.noResponseYet'),
            },
            ...(result.feedback
              ? [
                  {
                    key: 'feedback',
                    label: t('feedback.yourRating'),
                    value: t(`feedback.ratings.${ratingKey(result.feedback.rating)}`),
                  },
                ]
              : []),
          ]}
        />
        <Button
          variant="secondary"
          onPress={() => {
            setResult(undefined);
            setReferenceNumber('');
            setVerifiedCode('');
            setAnswered(false);
            setRated(false);
          }}
        >
          {t('track.checkAnother')}
        </Button>
      </div>
    );
  }

  const summary = (['referenceNumber', 'trackingCode'] as const).flatMap((id) =>
    errors[id] ? [{ id, message: errors[id] }] : [],
  );

  return (
    <div className="max-w-2xl">
      <Link to="/" className="mb-6 inline-block text-base">
        ‹ {t('common.back')}
      </Link>
      <ErrorSummary errors={summary} message={message} />
      <h1 className="heading-xl">{t('track.title')}</h1>
      <p className="lead mt-5 mb-8">{t('track.lead')}</p>
      <form noValidate onSubmit={onSubmit}>
        <TextField
          id="referenceNumber"
          label={t('track.referenceNumber')}
          hint={t('track.referenceHint')}
          value={referenceNumber}
          onChange={setReferenceNumber}
          error={errors.referenceNumber}
          spellCheck={false}
          autoComplete="off"
          width="medium"
        />
        <TextField
          id="trackingCode"
          label={t('track.trackingCode')}
          hint={t('track.trackingHint')}
          value={trackingCode}
          onChange={setTrackingCode}
          error={errors.trackingCode}
          spellCheck={false}
          autoComplete="off"
          width="short"
        />
        <Button type="submit" isDisabled={track.isPending}>
          {track.isPending ? t('track.checking') : t('track.submit')}
        </Button>
      </form>
      <p className="text-ink-muted mt-8">{t('track.lost')}</p>
    </div>
  );
}
