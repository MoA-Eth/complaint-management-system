import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useTrackComplaint, type PublicComplaintStatus } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { StatusTag } from '@/components/ui/StatusTag';
import { TextField } from '@/components/ui/TextField';
import { AppealForm } from '@/features/tracking/AppealForm';
import { FeedbackForm, ratingKey } from '@/features/tracking/FeedbackForm';
import { InfoRequestReply } from '@/features/tracking/InfoRequestReply';
import { isRecord } from '@/lib/guards';
import { formatDateTime, formatTime, localized } from '@/lib/format';

type Field = 'trackingCode';

const CODE = /^[0-9A-Za-z]{12}$/;

/** A white box on the grey page, and a pale green one for help beside it. */
const card = 'border-line rounded-[var(--radius-card)] border bg-white p-5';
const helpBox = 'rounded-[var(--radius-card)] bg-[#e6f2ea] p-4';

export function TrackComplaintPage() {
  const { t, i18n } = useTranslation();
  const track = useTrackComplaint();
  // A code typed on the start page arrives in router state (memory only, never in the address).
  const location = useLocation();
  const navigate = useNavigate();
  const [handedCode] = useState(() => {
    const state: unknown = location.state;
    return isRecord(state) && typeof state.trackingCode === 'string'
      ? state.trackingCode.trim()
      : '';
  });
  const [trackingCode, setTrackingCode] = useState(handedCode);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<string>();
  const [result, setResult] = useState<PublicComplaintStatus>();
  // Kept (off screen) so the complainant can answer a request for information.
  const [verifiedCode, setVerifiedCode] = useState('');
  const [answered, setAnswered] = useState(false);
  const [rated, setRated] = useState(false);
  const [appealed, setAppealed] = useState(false);

  // Look a handed-over code up at once, and drop it from the history entry so going back or
  // reloading does not keep it.
  const handedOver = useRef(false);
  useEffect(() => {
    if (handedOver.current || !handedCode) return;
    handedOver.current = true;
    void navigate('.', { replace: true, state: null });
    send(handedCode);
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies -- only once, on arrival
  }, [handedCode, navigate]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    lookUp(trackingCode);
  }

  function lookUp(entered: string) {
    const code = entered.trim();
    const found: Partial<Record<Field, string>> = {};
    if (!CODE.test(code.replace(/[\s-]/g, ''))) found.trackingCode = t('errors.trackingCode');
    setErrors(found);
    setMessage(undefined);
    if (Object.keys(found).length > 0) return;
    send(code);
  }

  /** Asks for the report; the server checks the code too, so a handed-over one needs no check. */
  function send(code: string) {
    track.mutate(
      { trackingCode: code },
      {
        onSuccess: (status) => {
          setResult(status);
          setVerifiedCode(code);
          setAnswered(false);
          setRated(false);
          setAppealed(false);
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
            setErrors({ trackingCode: error.fieldErrors.trackingCode?.[0] });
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
    const reset = () => {
      setResult(undefined);
      setVerifiedCode('');
      setAnswered(false);
      setRated(false);
      setAppealed(false);
    };
    return (
      <div className="max-w-5xl">
        <button
          type="button"
          onClick={reset}
          className="text-link hover:text-link-hover mb-6 cursor-pointer text-base underline underline-offset-4"
        >
          ‹ {t('track.checkAnother')}
        </button>
        <h1 className="heading-l">
          {t('track.resultTitle', { reference: result.referenceNumber })}
        </h1>
        {tipTypes && <p className="text-ink-muted mt-2 mb-6">{tipTypes}</p>}
        {answered && (
          <p aria-live="polite" className="border-logo-green my-6 border-l-4 pl-5 font-semibold">
            {t('track.replySent')}
          </p>
        )}
        {appealed && (
          <p aria-live="polite" className="border-logo-green my-6 border-l-4 pl-5 font-semibold">
            {t('track.appealSent')}
          </p>
        )}
        {rated && (
          <p aria-live="polite" className="border-logo-green my-6 border-l-4 pl-5 font-semibold">
            {t('feedback.thanks')}
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            <section aria-labelledby="current-status" className={`${card} mb-8`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="current-status" className="heading-m">
                  {t('track.currentStatus')}
                </h2>
                <StatusTag status={result.status} />
              </div>
              {detail && <p className="mt-3">{detail}</p>}
              <h3 className="border-line mt-5 border-t pt-4 font-bold">{t('track.response')}</h3>
              <p className="mt-1 break-words whitespace-pre-wrap">
                {result.response ?? (
                  <span className="text-ink-muted">{t('track.noResponseYet')}</span>
                )}
              </p>
              {result.appeal && (
                <>
                  <h3 className="border-line mt-5 border-t pt-4 font-bold">
                    {t('track.yourAppeal')}
                  </h3>
                  <p className="text-ink-muted mt-1">
                    {t('track.appealedOn', {
                      date: formatDateTime(result.appeal.appealedAt, i18n.language),
                    })}
                  </p>
                  {result.appeal.response && (
                    <>
                      <h3 className="mt-3 font-bold">{t('track.appealResponse')}</h3>
                      <p className="mt-1 break-words whitespace-pre-wrap">
                        {result.appeal.response}
                      </p>
                    </>
                  )}
                </>
              )}
            </section>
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
            {result.canGiveFeedback && (
              <FeedbackForm
                trackingCode={verifiedCode}
                onGiven={(next) => {
                  setResult(next);
                  setRated(true);
                }}
              />
            )}
          </div>

          <div className="space-y-6 self-start">
            {result.canAppeal && (
              <AppealForm
                status={result}
                trackingCode={verifiedCode}
                onAppealed={(next) => {
                  setResult(next);
                  setAppealed(true);
                }}
              />
            )}
            <aside aria-labelledby="report-details" className={card}>
              <h2 id="report-details" className="heading-m mb-3">
                {t('track.details')}
              </h2>
              <dl className="space-y-3">
                <div>
                  <dt className="text-ink-muted text-sm">{t('track.submittedAt')}</dt>
                  <dd className="font-semibold">
                    {formatDateTime(result.submittedAt, i18n.language)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted text-sm">{t('track.lastUpdatedAt')}</dt>
                  <dd className="font-semibold">
                    {formatDateTime(result.lastUpdatedAt, i18n.language)}
                  </dd>
                </div>
                {/* A tip may not say where it happened: then the row is left out. */}
                {result.workUnit && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('track.workUnit')}</dt>
                    <dd className="font-semibold">{localized(result.workUnit, i18n.language)}</dd>
                  </div>
                )}
                {result.feedback && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('feedback.yourRating')}</dt>
                    <dd className="font-semibold">
                      {t(`feedback.ratings.${ratingKey(result.feedback.rating)}`)}
                    </dd>
                  </div>
                )}
              </dl>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  const summary = (['trackingCode'] as const).flatMap((id) =>
    errors[id] ? [{ id, message: errors[id] }] : [],
  );

  return (
    <div className="max-w-5xl">
      <Link to="/" className="mb-6 inline-block text-base">
        ‹ {t('common.back')}
      </Link>
      <ErrorSummary errors={summary} message={message} />
      <h1 className="heading-xl">{t('track.title')}</h1>
      <p className="lead mt-5 mb-8">{t('track.lead')}</p>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form noValidate onSubmit={onSubmit} className={`${card} self-start`}>
          <TextField
            id="trackingCode"
            label={t('track.trackingCode')}
            hint={t('track.trackingHint')}
            value={trackingCode}
            onChange={setTrackingCode}
            error={errors.trackingCode}
            spellCheck={false}
            autoComplete="off"
            width="medium"
          />
          <Button type="submit" isDisabled={track.isPending}>
            {track.isPending ? t('track.checking') : t('track.submit')}
          </Button>
        </form>
        <aside className="space-y-4 self-start">
          <div className={helpBox}>
            <h2 className="font-bold">{t('track.helpCodeTitle')}</h2>
            <p className="mt-1">{t('track.helpCodeBody')}</p>
            <p className="mt-2">{t('track.lost')}</p>
          </div>
          <div className={helpBox}>
            <h2 className="font-bold">{t('track.helpSmsTitle')}</h2>
            <p className="mt-1">{t('track.helpSmsBody')}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
