import { useTranslation } from 'react-i18next';
import type { ReportKind } from '@/api/complaints';
import { Tag } from '@/components/staff/controls';

/** "Complaint" or "Whistleblower tip", so the two are told apart at a glance. */
export function KindTag({ kind }: { kind: ReportKind }) {
  const { t } = useTranslation();
  return <Tag tone={kind === 'TIP' ? 'info' : 'neutral'}>{t(`kinds.${kind}`)}</Tag>;
}
