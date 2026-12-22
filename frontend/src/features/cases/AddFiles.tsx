import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { limitsText, useUploadLimits } from '@/api/complaints';
import { useAddFiles } from '@/api/staff';
import { SmallButton } from '@/components/staff/controls';
import { toast } from '@/components/staff/Toasts';
import { FileUpload } from '@/components/ui/FileUpload';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';

/** Files the case officer (or a team lead) adds while working the case. Only staff see them. */
export function AddFiles({ complaintId, label }: { complaintId: string; label?: string }) {
  const { t } = useTranslation();
  const add = useAddFiles(complaintId);
  const limits = useUploadLimits();
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | undefined>();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (files.length === 0) {
      setError(t('caseView.chooseFiles'));
      return;
    }
    setError(undefined);
    add.mutate(files, {
      onSuccess: () => {
        toast.success(t('caseView.filesAdded', { count: files.length }));
        setFiles([]);
      },
      onError: (failed) =>
        setError(
          fieldErrorsFor(failed, { files: 'files' }).byField.files ?? errorMessage(t, failed),
        ),
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="mt-4">
      <FileUpload
        id="case-files"
        label={label ?? t('caseView.addFiles')}
        hint={t('caseView.addFilesHint', limitsText(limits))}
        files={files}
        onChange={setFiles}
        accept={limits.extensions.join(',')}
        maxFiles={limits.files}
        error={error}
      />
      <SmallButton type="submit" isDisabled={add.isPending}>
        {t('caseView.uploadFiles')}
      </SmallButton>
    </form>
  );
}
