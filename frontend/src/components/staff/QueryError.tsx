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

  return (
    <div
      role="alert"
      className="border-error rounded-[var(--radius-control)] border-l-4 bg-[#fbeae8] px-4 py-3"
    >
      <p>{message}</p>
      {onRetry && (
        <SmallButton className="mt-3" onPress={onRetry}>
          {t('common.tryAgain')}
        </SmallButton>
      )}
    </div>
  );
}
