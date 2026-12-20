import { useTranslation } from 'react-i18next';
import { ApiError, NetworkError } from '@/api/client';
import { SmallButton } from './controls';

/** A failed load: says what went wrong in plain words and offers to try again. */
export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  let message = t('common.serverError');
  if (error instanceof NetworkError) message = t('common.networkError');
  else if (error instanceof ApiError && error.status === 403)
    message = t('staffErrors.forbiddenBody');
  else if (error instanceof ApiError && error.status === 404) message = t('staffErrors.notFound');
  // A request we cannot serve as asked (say, too long a period): our 400 messages are written
  // for people, and trying again would not help.
  const invalid = error instanceof ApiError && error.status === 400;
  if (invalid) message = Object.values(error.fieldErrors).flat()[0] ?? error.message;

  return (
    <div
      role="alert"
      className="border-error rounded-[var(--radius-control)] border-l-4 bg-[#fbeae8] px-4 py-3"
    >
      <p>{message}</p>
      {onRetry && !invalid && (
        <SmallButton className="mt-3" onPress={onRetry}>
          {t('common.tryAgain')}
        </SmallButton>
      )}
    </div>
  );
}
