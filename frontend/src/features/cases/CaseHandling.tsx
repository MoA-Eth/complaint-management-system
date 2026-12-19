import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/api/auth';
import { ApiError } from '@/api/client';
import {
  CASE_ACTIONS,
  useAddNote,
  useAdminWorkUnits,
  useAssignees,
  useCaseAction,
  type CaseAction,
  type StaffComplaintDetail,
} from '@/api/staff';
import { Dialog } from '@/components/staff/Dialog';
import { SmallButton } from '@/components/staff/controls';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { Select } from '@/components/ui/Select';
import { TextField } from '@/components/ui/TextField';
import { formatDateTime, localized } from '@/lib/format';

/** Steps that need a reason; the API refuses them without one too. */
const NOTE_REQUIRED = ['reject', 'mark_duplicate', 'await_info', 'return', 'reopen'] as const;
type NoteAction = (typeof NOTE_REQUIRED)[number];
const needsNote = (action: CaseAction): action is NoteAction =>
  (NOTE_REQUIRED as readonly string[]).includes(action);
/** Steps that end a case early; shown in a quieter style. */
const SECONDARY: CaseAction[] = ['reject', 'mark_duplicate', 'return', 'await_info'];

type Field = 'note' | 'workUnitId' | 'assigneeId' | 'summary' | 'response';

function ActionForm({
  complaint,
  action,
  onDone,
}: {
  complaint: StaffComplaintDetail;
  action: CaseAction;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const step = useCaseAction(complaint.id);
  const units = useAdminWorkUnits();
  const supervisorUnit = me.data?.user.role === 'SUPERVISOR' ? me.data.user.workUnitId : null;
  const [values, setValues] = useState<Record<Field, string>>({
    note: '',
    workUnitId: supervisorUnit ?? complaint.responsibleUnit?.id ?? complaint.workUnit.id,
    assigneeId: complaint.assignee?.id ?? '',
    summary: '',
    response: '',
  });
  const assignees = useAssignees(action === 'assign' ? values.workUnitId : null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const set = (field: Field) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (needsNote(action) && !values.note.trim()) found.note = t('caseActions.noteError');
    if (action === 'assign') {
      if (!values.workUnitId) found.workUnitId = t('caseActions.unitError');
      if (!values.assigneeId) found.assigneeId = t('caseActions.assigneeError');
    }
    if (action === 'propose') {
      if (!values.summary.trim()) found.summary = t('caseActions.summaryError');
      if (!values.response.trim()) found.response = t('caseActions.responseError');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    step.mutate(
      {
        action,
        note: values.note.trim() || undefined,
        ...(action === 'assign'
          ? { workUnitId: values.workUnitId, assigneeId: values.assigneeId }
          : {}),
        ...(action === 'propose' ? { summary: values.summary.trim() } : {}),
        ...(['propose', 'reject', 'mark_duplicate'].includes(action)
          ? { response: values.response.trim() || undefined }
          : {}),
      },
      {
        onSuccess: onDone,
        onError: (error) => {
          if (error instanceof ApiError) {
            const fields: Partial<Record<Field, string>> = {};
            for (const [key, messages] of Object.entries(error.fieldErrors)) {
              if (['note', 'workUnitId', 'assigneeId', 'summary', 'response'].includes(key)) {
                fields[key as Field] = messages[0];
              }
            }
            setErrors(fields);
          }
        },
      },
    );
  };

  let failure: string | undefined;
  if (step.error instanceof ApiError && step.error.code !== 'VALIDATION_FAILED') {
    failure = step.error.status === 409 ? t('caseActions.conflict') : t('caseActions.notAllowed');
  } else if (step.error && !(step.error instanceof ApiError)) {
    failure = t('common.serverError');
  }
  const summaryErrors: SummaryError[] = Object.entries(errors).map(([id, message]) => ({
    id: `case-${id}`,
    message: message ?? '',
  }));

  const unitOptions = (units.data ?? [])
    .filter((unit) => unit.isActive && (!supervisorUnit || unit.id === supervisorUnit))
    .map((unit) => ({ value: unit.id, label: localized(unit.name, i18n.language) }));

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary
        errors={summaryErrors}
        message={summaryErrors.length === 0 ? failure : undefined}
      />
      <p className="mb-4">{t(`caseActions.${action}.body`)}</p>

      {action === 'assign' && (
        <>
          <Select
            id="case-workUnitId"
            label={t('caseActions.unit')}
            placeholder={t('caseActions.choose')}
            options={unitOptions}
            value={values.workUnitId || null}
            onChange={(value) => setValues((v) => ({ ...v, workUnitId: value, assigneeId: '' }))}
            error={errors.workUnitId}
          />
          <Select
            id="case-assigneeId"
            label={t('caseActions.assignee')}
            placeholder={
              assignees.data && assignees.data.length === 0
                ? t('caseActions.nobodyInUnit')
                : t('caseActions.choose')
            }
            options={(assignees.data ?? []).map((person) => ({
              value: person.id,
              label: person.name,
            }))}
            value={values.assigneeId || null}
            onChange={set('assigneeId')}
            error={errors.assigneeId}
          />
        </>
      )}

      {action === 'propose' && (
        <>
          <TextField
            id="case-summary"
            label={t('caseActions.summary')}
            hint={t('caseActions.summaryHint')}
            value={values.summary}
            onChange={set('summary')}
            multiline
            rows={4}
            maxLength={4000}
            error={errors.summary}
          />
          <TextField
            id="case-response"
            label={t('caseActions.response')}
            hint={t('caseActions.responseHint')}
            value={values.response}
            onChange={set('response')}
            multiline
            rows={4}
            maxLength={2000}
            error={errors.response}
          />
        </>
      )}

      {action === 'approve' && complaint.resolution.response && (
        <div className="bg-surface-muted mb-4 rounded-[var(--radius-control)] p-4">
          <p className="text-sm font-semibold">{t('caseView.findings')}</p>
          <p className="mb-3 whitespace-pre-wrap">{complaint.resolution.summary}</p>
          <p className="text-sm font-semibold">{t('caseView.response')}</p>
          <p className="whitespace-pre-wrap">{complaint.resolution.response}</p>
        </div>
      )}

      <TextField
        id="case-note"
        label={needsNote(action) ? t(`caseActions.${action}.noteLabel`) : t('caseActions.note')}
        hint={t('caseActions.noteHint')}
        optional={!needsNote(action)}
        value={values.note}
        onChange={set('note')}
        multiline
        rows={3}
        maxLength={4000}
        error={errors.note}
      />

      {(action === 'reject' || action === 'mark_duplicate') && (
        <TextField
          id="case-response"
          label={t('caseActions.response')}
          hint={t('caseActions.responseHint')}
          optional
          value={values.response}
          onChange={set('response')}
          multiline
          rows={3}
          maxLength={2000}
          error={errors.response}
        />
      )}

      <SmallButton
        type="submit"
        variant={action === 'reject' || action === 'mark_duplicate' ? 'danger' : 'primary'}
        isDisabled={step.isPending}
      >
        {t(`caseActions.${action}.confirm`)}
      </SmallButton>
    </form>
  );
}

/** Where the case stands, who has it, and the steps this user can take now. */
export function CaseHandling({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<CaseAction | null>(null);
  const actions = CASE_ACTIONS.filter((action) => complaint.allowedActions.includes(action));
  const main = actions.filter((action) => !SECONDARY.includes(action));
  const other = actions.filter((action) => SECONDARY.includes(action));
  const label = (action: CaseAction) =>
    action === 'assign' && complaint.assignee
      ? t('caseActions.reassign')
      : t(`caseActions.${action}.label`);

  return (
    <section
      aria-labelledby="case-handling"
      className="border-line-soft rounded-[var(--radius-card)] border p-4"
    >
      <h2 id="case-handling" className="mb-3 text-lg font-bold">
        {t('caseView.handling')}
      </h2>
      <dl className="space-y-2">
        <div>
          <dt className="text-ink-muted text-sm">{t('caseView.responsibleUnit')}</dt>
          <dd>
            {complaint.responsibleUnit
              ? localized(complaint.responsibleUnit.name, i18n.language)
              : t('caseView.notAssigned')}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted text-sm">{t('caseView.assignee')}</dt>
          <dd>{complaint.assignee?.name ?? t('caseView.notAssigned')}</dd>
        </div>
        {complaint.resolution.resolvedAt && (
          <div>
            <dt className="text-ink-muted text-sm">{t('caseView.resolvedAt')}</dt>
            <dd>{formatDateTime(complaint.resolution.resolvedAt, i18n.language)}</dd>
          </div>
        )}
        {complaint.resolution.closedAt && (
          <div>
            <dt className="text-ink-muted text-sm">{t('caseView.closedAt')}</dt>
            <dd>{formatDateTime(complaint.resolution.closedAt, i18n.language)}</dd>
          </div>
        )}
      </dl>

      {actions.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {main.map((action, index) => (
            <SmallButton
              key={action}
              variant={index === 0 ? 'primary' : 'secondary'}
              onPress={() => setOpen(action)}
            >
              {label(action)}
            </SmallButton>
          ))}
          {other.map((action) => (
            <SmallButton key={action} variant="neutral" onPress={() => setOpen(action)}>
              {label(action)}
            </SmallButton>
          ))}
        </div>
      ) : (
        <p className="text-ink-muted mt-4 text-sm">{t('caseView.noSteps')}</p>
      )}

      <Dialog
        title={open ? t(`caseActions.${open}.title`) : ''}
        isOpen={open !== null}
        onOpenChange={(isOpen) => !isOpen && setOpen(null)}
      >
        {open && <ActionForm complaint={complaint} action={open} onDone={() => setOpen(null)} />}
      </Dialog>
    </section>
  );
}

/** The findings and the response, once proposed. Internal findings are labelled as such. */
export function CaseResolution({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const { summary, response } = complaint.resolution;
  if (!summary && !response) return null;
  return (
    <section aria-labelledby="case-resolution" className="mb-8">
      <h2 id="case-resolution" className="mb-2 text-lg font-bold">
        {t('caseView.resolution')}
      </h2>
      {summary && (
        <>
          <p className="text-ink-muted text-sm font-semibold">{t('caseView.findings')}</p>
          <p className="mb-4 break-words whitespace-pre-wrap">{summary}</p>
        </>
      )}
      {response && (
        <>
          <p className="text-ink-muted text-sm font-semibold">{t('caseView.response')}</p>
          <p className="break-words whitespace-pre-wrap">{response}</p>
        </>
      )}
    </section>
  );
}

/** Internal notes, oldest first, with a box to add one. Never shown to the complainant. */
export function CaseNotes({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  const add = useAddNote(complaint.id);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!body.trim()) {
      setError(t('caseActions.noteError'));
      return;
    }
    setError(undefined);
    add.mutate(body.trim(), { onSuccess: () => setBody('') });
  };

  return (
    <section aria-labelledby="case-notes" className="mb-8">
      <h2 id="case-notes" className="mb-1 text-lg font-bold">
        {t('caseView.notes')}
      </h2>
      <p className="text-ink-muted mb-3 text-sm">{t('caseView.notesLead')}</p>
      {complaint.notes.length === 0 ? (
        <p className="text-ink-muted mb-4">{t('caseView.noNotes')}</p>
      ) : (
        <ul className="mb-4 space-y-3">
          {complaint.notes.map((note) => (
            <li
              key={note.id}
              className="border-line-soft rounded-[var(--radius-control)] border px-4 py-3"
            >
              <p className="text-ink-muted text-sm">
                <span className="text-ink font-semibold">{note.author.name}</span>
                {' · '}
                {formatDateTime(note.createdAt, i18n.language)}
                {note.action && (
                  <>
                    {' · '}
                    {t(`caseActions.${note.action}.label`)}
                  </>
                )}
              </p>
              <p className="mt-1 break-words whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ul>
      )}
      {complaint.canAddNote && (
        <form noValidate onSubmit={onSubmit}>
          <TextField
            id="new-note"
            label={t('caseView.addNote')}
            value={body}
            onChange={setBody}
            multiline
            rows={3}
            maxLength={4000}
            error={error}
          />
          {add.isError && (
            <p role="alert" className="text-error mb-3 font-semibold">
              {t('common.serverError')}
            </p>
          )}
          <SmallButton type="submit" isDisabled={add.isPending}>
            {t('caseView.saveNote')}
          </SmallButton>
        </form>
      )}
    </section>
  );
}
