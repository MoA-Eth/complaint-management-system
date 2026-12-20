import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, NetworkError } from '@/api/client';
import { useGiveFeedback, type PublicComplaintStatus } from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { TextField } from '@/components/ui/TextField';

export const RATINGS = ['5', '4', '3', '2', '1'] as const;

/** The translation key for a rating from the API. */
export const ratingKey = (rating: number) => RATINGS.find((r) => r === String(rating)) ?? '3';

/**
 * Once the complaint is resolved, the complainant rates how it was handled (US-045), from Very
 * satisfied to Very dissatisfied, with an optional comment. Works for anonymous reporters too.
 */
export function FeedbackForm({
  status,
  trackingCode,
  onGiven,
}: {
  status: PublicComplaintStatus;
  trackingCode: string;
  onGiven: (next: PublicComplaintStatus) => void;
}) {
  const { t } = useTranslation();
  const give = useGiveFeedback();
  const [rating, setRating] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<{ rating?: string; comment?: string }>({});
  const [failure, setFailure] = useState<string>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(undefined);
    if (!rating) {
      setErrors({ rating: t('feedback.ratingError') });
      return;
    }
    setErrors({});
    give.mutate(
      {
        referenceNumber: status.referenceNumber,
        trackingCode,
        rating: Number(rating),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      },
      {
        onSuccess: onGiven,
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'FEEDBACK_ALREADY_GIVEN') {
            setFailure(t('feedback.alreadyGiven'));
          } else if (error instanceof ApiError && error.code === 'FEEDBACK_NOT_OPEN') {
            setFailure(t('feedback.notOpen'));
          } else if (error instanceof ApiError && error.status === 400) {
            setErrors({
              rating: error.fieldErrors.rating?.[0],
              comment: error.fieldErrors.comment?.[0],
            });
          } else if (error instanceof NetworkError) {
            setFailure(t('common.networkError'));
          } else {
            setFailure(t('common.serverError'));
          }
        },
      },
    );
  };

  const summary = (['rating', 'comment'] as const).flatMap((id) =>
    errors[id] ? [{ id, message: errors[id] }] : [],
  );

  return (
    <section aria-labelledby="feedback" className="border-link mb-8 border-l-4 pl-5">
      <h2 id="feedback" className="heading-m mb-3">
        {t('feedback.title')}
      </h2>
      <p className="mb-6">{t('feedback.lead')}</p>
      <ErrorSummary errors={summary} message={failure} />
      <form noValidate onSubmit={onSubmit}>
        <RadioGroup
          id="rating"
          label={t('feedback.rating')}
          labelSize="normal"
          options={RATINGS.map((value) => ({ value, label: t(`feedback.ratings.${value}`) }))}
          value={rating}
          onChange={setRating}
          error={errors.rating}
        />
        <TextField
          id="comment"
          label={t('feedback.comment')}
          hint={t('feedback.commentHint')}
          value={comment}
          onChange={setComment}
          multiline
          rows={4}
          maxLength={2000}
          error={errors.comment}
        />
        <Button type="submit" isDisabled={give.isPending}>
          {give.isPending ? t('track.sending') : t('feedback.send')}
        </Button>
      </form>
    </section>
  );
}
