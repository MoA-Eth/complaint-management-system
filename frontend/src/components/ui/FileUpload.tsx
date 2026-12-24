import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { smallTextClass, useCompactFields } from './fieldSize';
import { errorClass, fieldGroup, hintClass, labelClass } from './fieldStyles';

export interface FileUploadProps {
  id: string;
  label: string;
  hint?: string;
  files: File[];
  onChange: (files: File[]) => void;
  /** e.g. ".pdf,.jpg,.jpeg,.png,.docx" */
  accept: string;
  maxFiles: number;
  error?: string;
}

/** Size in the units people know: "820 KB", "3.4 MB". */
export function formatFileSize(bytes: number, language: string): string {
  const unit = bytes >= 1024 * 1024 ? 'megabyte' : 'kilobyte';
  const value = unit === 'megabyte' ? bytes / (1024 * 1024) : Math.max(1, bytes / 1024);
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : language, {
    style: 'unit',
    unit,
    maximumFractionDigits: unit === 'megabyte' ? 1 : 0,
  }).format(value);
}

/**
 * Choose files one or several at a time; each chosen file is listed with a Remove button. A
 * native file input, so it works with every browser, screen reader and phone camera.
 */
export function FileUpload({
  id,
  label,
  hint,
  files,
  onChange,
  accept,
  maxFiles,
  error,
}: FileUploadProps) {
  const { t, i18n } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const compact = useCompactFields();
  const invalid = Boolean(error);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function add(list: FileList | null) {
    if (!list || list.length === 0) return;
    // Same name and size: treat as the same file chosen twice.
    const key = (file: File) => `${file.name}:${file.size}`;
    const known = new Set(files.map(key));
    onChange([...files, ...Array.from(list).filter((file) => !known.has(key(file)))]);
    if (input.current) input.current.value = '';
  }

  return (
    <div id={`${id}-field`} className={fieldGroup(invalid)}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {hint && (
        <p
          id={hintId}
          className={compact ? `text-ink-muted mt-1 block ${smallTextClass(true)}` : hintClass}
        >
          {hint}
        </p>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        multiple
        accept={accept}
        disabled={files.length >= maxFiles}
        aria-describedby={[hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined}
        aria-invalid={invalid || undefined}
        onChange={(event) => add(event.currentTarget.files)}
        className={
          `mt-2 block w-full max-w-full text-transparent ${compact ? 'text-base' : 'text-base sm:text-lg'} ` +
          'file:border-line file:bg-surface file:mr-4 file:min-h-11 file:cursor-pointer file:border ' +
          'file:text-brand file:rounded-[var(--radius-control)] file:px-4 file:py-2 file:font-semibold ' +
          'hover:file:border-brand file:transition-colors ' +
          'focus-visible:outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2 ' +
          'disabled:opacity-60'
        }
      />
      {error && (
        <p id={errorId} className={errorClass}>
          <span className="sr-only">{t('common.errorPrefix')}</span>
          {error}
        </p>
      )}
      {files.length > 0 && (
        <ul aria-live="polite" className="border-rule mt-4 divide-y border-y">
          {files.map((file, index) => (
            <li
              key={`${file.name}:${file.size}`}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"
            >
              <span className="min-w-0 break-words">
                <span className="font-semibold">{file.name}</span>{' '}
                <span className="text-ink-muted">({formatFileSize(file.size, i18n.language)})</span>
              </span>
              <Button
                variant="secondary"
                className="!min-h-9 !px-3 !py-1"
                aria-label={t('submit.removeFile', { name: file.name })}
                onPress={() => onChange(files.filter((_, i) => i !== index))}
              >
                {t('submit.remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <p className={`text-ink-muted mt-2 ${compact ? 'text-sm' : ''}`}>
        {t('submit.filesChosen', { count: files.length, max: maxFiles })}
      </p>
    </div>
  );
}
