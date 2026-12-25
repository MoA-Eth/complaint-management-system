import { useState } from 'react';
import { DialogActions } from '@/components/staff/Dialog';
import { useTranslation } from 'react-i18next';
import { SmallButton } from '@/components/staff/controls';

/** A one-time password for the administrator to hand over. It is never shown again. */
export function TemporaryPassword({
  email,
  password,
  onDone,
}: {
  email: string;
  password: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div>
      <p>{t('users.tempIntro', { email })}</p>
      <div className="border-line bg-surface-muted my-4 rounded-[var(--radius-control)] border p-4">
        <p className="text-ink-muted text-sm font-semibold">{t('users.tempLabel')}</p>
        <p
          data-testid="temporary-password"
          className="mt-1 font-mono text-2xl font-bold tracking-wider break-all select-all"
        >
          {password}
        </p>
      </div>
      <ul className="mb-5 list-disc space-y-1 pl-5 text-base">
        <li>{t('users.tempOnce')}</li>
        <li>{t('users.tempChange')}</li>
        <li>{t('users.tempPrivately')}</li>
      </ul>
      <DialogActions>
        <SmallButton icon="copy" onPress={() => void copy()}>
          {copied ? t('users.copied') : t('users.copy')}
        </SmallButton>
        <SmallButton variant="primary" onPress={onDone}>
          {t('users.tempDone')}
        </SmallButton>
      </DialogActions>
      <p className="sr-only" aria-live="polite">
        {copied ? t('users.copied') : ''}
      </p>
    </div>
  );
}
