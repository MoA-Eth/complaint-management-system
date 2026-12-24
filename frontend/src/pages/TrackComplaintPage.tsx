import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError, NetworkError } from '@/api/client';
import { useTrackComplaint, type PublicComplaintStatus } from '@/api/complaints';
import { BackArrow, Button, secondaryLinkClass } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { StatusTag } from '@/components/ui/StatusTag';
import { PublicPageBand, publicCard } from '@/components/ui/PublicPage';
import { TextField } from '@/components/ui/TextField';
import { AppealForm } from '@/features/tracking/AppealForm';
import { FeedbackForm, ratingKey } from '@/features/tracking/FeedbackForm';
import { InfoRequestReply } from '@/features/tracking/InfoRequestReply';
import { isRecord } from '@/lib/guards';
import { formatDateTime, formatTime, localized } from '@/lib/format';

type Field = 'trackingCode';

const CODE = /^[0-9A-Za-z]{12}$/;

/** A white card on the grey page, with room inside. */
const card = `${publicCard} p-5 sm:p-6`;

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
            // About the code that was typed, so it shows on the field.
            setErrors({ trackingCode: t('track.notFound') });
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
      <div className="bg-page flex-1 pb-14">
        <PublicPageBand
          title={t('track.resultTitle', { reference: result.referenceNumber })}
          lead={tipTypes || undefined}
        >
          <button
            type="button"
            onClick={reset}
            className="border-line text-brand-darker hover:border-brand mt-5 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border bg-white px-4 text-[0.9375rem] font-semibold"
          >
            ‹ {t('track.checkAnother')}
          </button>
        </PublicPageBand>
        <div className="wide-width">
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
              <section aria-labelledby="current-status" className={`${card} mb-6`}>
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
      </div>
    );
  }

  const summary = (['trackingCode'] as const).flatMap((id) =>
    errors[id] ? [{ id, message: errors[id] }] : [],
  );

  return (
    <div className="bg-page flex-1 pb-14">
      <PublicPageBand title={t('track.title')} lead={t('track.lead')} />
      <div className="wide-width mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form noValidate onSubmit={onSubmit} className={publicCard}>
          <div className="px-5 pt-6 pb-2 sm:px-8 sm:pt-8">
            <ErrorSummary errors={summary} message={message} />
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
          </div>
          <div className="border-line-soft flex flex-wrap items-center justify-between gap-4 border-t bg-[#fafbfc] px-5 py-4 sm:px-8">
            <Link to="/" className={secondaryLinkClass}>
              <BackArrow />
              {t('common.back')}
            </Link>
            <Button type="submit" isDisabled={track.isPending}>
              {track.isPending ? t('track.checking') : t('track.submit')}
            </Button>
          </div>
        </form>
        <aside className="space-y-4">
          <HelpCard icon={KEY_ICON} title={t('track.helpCodeTitle')}>
            <p>{t('track.helpCodeBody')}</p>
            <p className="mt-2">{t('track.lost')}</p>
          </HelpCard>
          <HelpCard icon={PHONE_ICON} title={t('track.helpSmsTitle')}>
            <p>{t('track.helpSmsBody')}</p>
          </HelpCard>
        </aside>
      </div>
    </div>
  );
}

const KEY_ICON = (
  <>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l9-9M17 6l3 3M15 8l2 2" />
  </>
);
const PHONE_ICON = (
  <>
    <rect x="6" y="2" width="12" height="20" rx="2" />
    <path d="M11 18h2" />
  </>
);

/** A help card beside the form: an icon in a pale green circle, a title and the text. */
function HelpCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={`${publicCard} flex gap-4 p-5`}>
      <span
        aria-hidden
        className="bg-brand/10 text-brand inline-flex size-10 shrink-0 items-center justify-center rounded-full"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {icon}
        </svg>
      </span>
      <div className="text-[0.9375rem]">
        <h2 className="text-base font-bold">{title}</h2>
        <div className="text-ink-muted mt-1">{children}</div>
      </div>
    </div>
  );
}
