import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, NetworkError } from '@/api/client';
import {
  limitsText,
  useReplyComplaint,
  useUploadLimits,
  type PublicComplaintStatus,
} from '@/api/complaints';
import { Button } from '@/components/ui/Button';
import { ErrorSummary } from '@/components/ui/ErrorSummary';
import { FileUpload } from '@/components/ui/FileUpload';
import { TextField } from '@/components/ui/TextField';

/**
 * The question the investigator asked, and a form to answer it. Anonymous reporters can be reached
 * only this way, so it works with just the reference number and tracking code.
 */
export function InfoRequestReply({
  status,
  trackingCode,
  onAnswered,
}: {
  status: PublicComplaintStatus;
  trackingCode: string;
  onAnswered: (next: PublicComplaintStatus) => void;
}) {
  const { t, i18n } = useTranslation();
  const send = useReplyComplaint();
  const limits = useUploadLimits();
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ reply?: string; replyFiles?: string }>({});
  const [failure, setFailure] = useState<string>();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(undefined);
    if (!message.trim()) {
      setErrors({ reply: t('track.replyError') });
      return;
    }
    setErrors({});
    send.mutate(
      {
        reply: { referenceNumber: status.referenceNumber, trackingCode, message: message.trim() },
        files,
      },
      {
        onSuccess: onAnswered,
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'NOT_AWAITING_INFORMATION') {
            setFailure(t('track.notWaiting'));
          } else if (error instanceof ApiError && error.code === 'SCAN_UNAVAILABLE') {
            setFailure(t('errors.scanUnavailable'));
          } else if (error instanceof ApiError && error.status === 400) {
            setErrors({
              reply: error.fieldErrors.message?.[0],
              replyFiles: error.fieldErrors.files?.[0],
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

  const summary = (['reply', 'replyFiles'] as const).flatMap((id) =>
    errors[id] ? [{ id, message: errors[id] }] : [],
  );

  return (
    <section aria-labelledby="info-request" className="border-link mb-8 border-l-4 pl-5">
      <h2 id="info-request" className="heading-m mb-3">
        {t('track.infoRequestTitle')}
      </h2>
      <p className="mb-1">{t('track.infoRequestLead')}</p>
      <p className="mb-6 font-semibold break-words whitespace-pre-wrap">{status.infoRequest}</p>
      <ErrorSummary errors={summary} message={failure} />
      <form noValidate onSubmit={onSubmit}>
        <TextField
          id="reply"
          label={t('track.reply')}
          hint={t('track.replyHint')}
          value={message}
          onChange={setMessage}
          multiline
          rows={5}
          maxLength={4000}
          error={errors.reply}
        />
        <FileUpload
          id="replyFiles"
          label={t('track.replyFiles')}
          hint={t('track.replyFilesHint', limitsText(limits, i18n.language))}
          files={files}
          onChange={setFiles}
          accept={limits.extensions.join(',')}
          maxFiles={limits.files}
          error={errors.replyFiles}
        />
        <Button type="submit" isDisabled={send.isPending}>
          {send.isPending ? t('track.sending') : t('track.sendReply')}
        </Button>
      </form>
    </section>
  );
}
