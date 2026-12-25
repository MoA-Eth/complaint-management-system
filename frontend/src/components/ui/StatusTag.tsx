import { useTranslation } from 'react-i18next';
import type { ComplaintStatus } from '@/api/complaints';
import { Hint } from '@/components/ui/Hint';

/** Colour reflects meaning only: in progress (blue), needs the complainant (yellow), done (green). */
const tone: Partial<Record<ComplaintStatus, string>> = {
  AWAITING_INFORMATION: 'bg-[#fff7bf] text-[#594d00]',
  RESOLVED: 'bg-[#cce2d8] text-[#005a30]',
  CLOSED: 'bg-[#cce2d8] text-[#005a30]',
  REJECTED: 'bg-[#f4cdc6] text-[#2a0b06]',
  WITHDRAWN: 'bg-surface-muted text-ink',
  DUPLICATE: 'bg-surface-muted text-ink',
};

/**
 * `wrap` lets a long label break onto two lines, for narrow table columns. `hint` (staff pages)
 * explains on hover what the status means for the work.
 */
export function StatusTag({
  status,
  wrap = false,
  hint = false,
}: {
  status: ComplaintStatus;
  wrap?: boolean;
  hint?: boolean;
}) {
  const { t } = useTranslation();
  const tag = (
    <strong
      className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${wrap ? 'max-w-[10rem] rounded-2xl leading-snug' : 'whitespace-nowrap'} ${tone[status] ?? 'bg-[#d2e2f1] text-[#0c2d4a]'}`}
    >
      {t(`status.${status}`)}
    </strong>
  );
  return hint ? <Hint text={t(`hints.status.${status}`)}>{tag}</Hint> : tag;
}
