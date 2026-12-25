import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/api/auth';
import { limitsText, useUploadLimits } from '@/api/complaints';
import { ApiError } from '@/api/client';
import {
  CASE_ACTIONS,
  DECISION_ACTIONS,
  DECISION_OUTCOMES,
  useAddFiles,
  useAddNote,
  useAssignees,
  useCaseAction,
  useCommitteeCandidates,
  useGiveOpinion,
  OPINIONS,
  type CommitteeMemberView,
  type Opinion,
  useSetPriority,
  useSaveDecisionRecommendation,
  type CaseAction,
  type DecisionAction,
  type DecisionOutcome,
  type Priority,
  type StaffComplaintDetail,
} from '@/api/staff';
import { Dialog, DialogActions } from '@/components/staff/Dialog';
import { Icon } from '@/components/staff/Icon';
import { SmallButton, Tag } from '@/components/staff/controls';
import { toast } from '@/components/staff/Toasts';
import { CheckboxGroup } from '@/components/ui/CheckboxGroup';
import { ErrorSummary, type SummaryError } from '@/components/ui/ErrorSummary';
import { FileUpload } from '@/components/ui/FileUpload';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Select } from '@/components/ui/Select';
import { TextField } from '@/components/ui/TextField';
import { ratingKey } from '@/features/tracking/FeedbackForm';
import { formatDateTime, localized } from '@/lib/format';
import { errorMessage, fieldErrorsFor } from '@/lib/errors';
import { PriorityField, suggestedPriority } from './Priority';

/** Steps that need a reason; the API refuses them without one too. */
const NOTE_REQUIRED = [
  'reject',
  'mark_duplicate',
  'return',
  'reopen',
  'decide',
  'more_investigation',
] as const;
type NoteAction = (typeof NOTE_REQUIRED)[number];
const needsNote = (action: CaseAction): action is NoteAction =>
  (NOTE_REQUIRED as readonly string[]).includes(action);
/** Steps that end a case early; shown in a quieter style. */
const SECONDARY: CaseAction[] = [
  'reject',
  'mark_duplicate',
  'return',
  'await_info',
  'more_investigation',
];

type Field =
  | 'note'
  | 'assigneeId'
  | 'summary'
  | 'response'
  | 'priority'
  | 'outcome'
  | 'decisionActions'
  | 'referredTo'
  | 'memberIds';
const FIELDS: Record<string, Field> = {
  priority: 'priority',
  outcome: 'outcome',
  decisionActions: 'decisionActions',
  referredTo: 'referredTo',
  note: 'note',
  assigneeId: 'assigneeId',
  memberIds: 'memberIds',
  summary: 'summary',
  response: 'response',
};

function ActionForm({
  complaint,
  action,
  onDone,
}: {
  complaint: StaffComplaintDetail;
  action: CaseAction;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const step = useCaseAction(complaint.id);
  const [values, setValues] = useState<
    Record<'note' | 'assigneeId' | 'summary' | 'response' | 'referredTo', string>
  >({
    note: '',
    assigneeId: complaint.assignee?.id ?? '',
    summary: '',
    // Senior managers start from the case officer's draft response.
    response: action === 'decide' ? (complaint.resolution.response ?? '') : '',
    referredTo: '',
  });
  const [outcome, setOutcome] = useState<DecisionOutcome | null>(null);
  const [decisionActions, setDecisionActions] = useState<DecisionAction[]>([]);
  const referring = outcome === 'UPHELD' && decisionActions.includes('EXTERNAL_REFERRAL');
  const assignees = useAssignees(action === 'assign');
  // One person or a committee (US-016). Starts on "Committee" when the case already has one or
  // its category is usually handled by one.
  const candidates = useCommitteeCandidates(action === 'assign');
  const [handledBy, setHandledBy] = useState<'individual' | 'committee'>(
    complaint.committee.length > 0 || complaint.tipTypes.some((c) => c.committeeByDefault)
      ? 'committee'
      : 'individual',
  );
  const [memberIds, setMemberIds] = useState<string[]>(
    Array.from(
      new Set([
        ...(complaint.assignee ? [complaint.assignee.id] : []),
        ...complaint.committee.map((member) => member.id),
      ]),
    ),
  );
  const [chairmanId, setChairmanId] = useState<string>(complaint.assignee?.id ?? '');
  const [priority, setPriority] = useState<Priority>(
    complaint.priority ?? suggestedPriority(complaint),
  );
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const set = (field: Field) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
  // Reassigning needs a reason (US-017).
  const reassigning = action === 'assign' && Boolean(complaint.assignee);
  // Assigning a new case classifies it on the way, so it asks for the priority too.
  const classifying =
    action === 'register' || (action === 'assign' && complaint.status === 'SUBMITTED');
  const noteNeeded = needsNote(action) || reassigning;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (noteNeeded && !values.note.trim()) found.note = t('caseActions.noteError');
    const members =
      action === 'assign' && handledBy === 'committee'
        ? memberIds.filter((id) => id !== chairmanId)
        : [];
    if (action === 'assign') {
      if (handledBy === 'committee') {
        if (memberIds.length < 2) found.memberIds = t('committee.membersError');
        if (!chairmanId || !memberIds.includes(chairmanId)) {
          found.assigneeId = t('committee.chairmanError');
        }
      } else if (!values.assigneeId) {
        found.assigneeId = t('caseActions.assigneeError');
      }
      if (memberIds.length > 10) found.memberIds = t('committee.tooMany');
    }
    if (classifying && !priority) found.priority = t('priority.error');
    if (action === 'propose') {
      if (!values.summary.trim()) found.summary = t('caseActions.summaryError');
      if (!values.response.trim()) found.response = t('caseActions.responseError');
    }
    if (action === 'uphold_appeal' && !values.response.trim()) {
      found.response = t('caseActions.uphold_appeal.responseError');
    }
    if (action === 'await_info' && !values.response.trim()) {
      found.response = t('caseActions.await_info.questionError');
    }
    if (action === 'decide') {
      if (!outcome) found.outcome = t('decision.outcomeError');
      if (outcome === 'UPHELD' && decisionActions.length === 0) {
        found.decisionActions = t('decision.actionsError');
      }
      if (referring && !values.referredTo.trim()) found.referredTo = t('decision.referredToError');
      if (!values.note.trim()) found.note = t('decision.reasonError');
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    step.mutate(
      {
        action,
        note: values.note.trim() || undefined,
        ...(action === 'assign'
          ? {
              assigneeId: handledBy === 'committee' ? chairmanId : values.assigneeId,
              memberIds: members,
            }
          : {}),
        ...(classifying ? { priority } : {}),
        ...(action === 'propose' ? { summary: values.summary.trim() } : {}),
        ...([
          'propose',
          'reject',
          'mark_duplicate',
          'decide',
          'await_info',
          'uphold_appeal',
        ].includes(action)
          ? { response: values.response.trim() || undefined }
          : {}),
        ...(action === 'decide' && outcome
          ? {
              outcome,
              decisionActions: outcome === 'UPHELD' ? decisionActions : [],
              referredTo: referring ? values.referredTo.trim() : undefined,
            }
          : {}),
      },
      {
        onSuccess: () => {
          toast.success(t(`caseActions.${action}.toast`));
          onDone();
        },
        onError: (error) => setErrors(fieldErrorsFor(error, FIELDS).byField),
      },
    );
  };

  // Anything the form cannot show next to a field: a conflict, no permission, a network failure.
  let failure: string | undefined;
  if (step.error instanceof ApiError && step.error.status === 409) {
    failure = t('caseActions.conflict');
  } else if (step.error instanceof ApiError && step.error.status === 403) {
    failure = t('caseActions.notAllowed');
  } else if (step.error) {
    failure =
      fieldErrorsFor(step.error, FIELDS).rest[0] ??
      (Object.keys(errors).length > 0 ? undefined : errorMessage(t, step.error));
  }
  const summaryErrors: SummaryError[] = Object.entries(errors).map(([id, message]) => ({
    id: `case-${id}`,
    message: message ?? '',
  }));

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary
        errors={summaryErrors}
        message={summaryErrors.length === 0 ? failure : undefined}
      />
      <p className="mb-4">
        {action === 'resolve' && complaint.decision?.actions.includes('EXTERNAL_REFERRAL')
          ? t('caseActions.resolve.referBody')
          : classifying && action === 'assign'
            ? t('caseActions.assign.newBody')
            : t(`caseActions.${action}.body`)}
      </p>

      {classifying && (
        <PriorityField
          id="case-priority"
          value={priority}
          onChange={setPriority}
          error={errors.priority}
        />
      )}

      {action === 'assign' && (
        <div className="border-line-soft bg-surface-muted mb-6 rounded-[var(--radius-control)] border p-4 text-sm">
          <RadioGroup
            id="case-handledBy"
            label={t('committee.handledBy')}
            labelSize="normal"
            options={[
              {
                value: 'individual',
                label: t('committee.individual'),
                reveal: (
                  <Select
                    id="case-assigneeId"
                    label={t('caseActions.assignee')}
                    placeholder={
                      assignees.data && assignees.data.length === 0
                        ? t('caseActions.nobodyToAssign')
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
                ),
              },
              {
                value: 'committee',
                label: t('committee.committee'),
                hint: t('committee.committeeHint'),
                reveal: (
                  <div className="space-y-4">
                    <CheckboxGroup
                      id="case-memberIds"
                      label={t('committee.members')}
                      hint={t('committee.membersHint')}
                      labelSize="normal"
                      options={(candidates.data ?? []).map((person) => ({
                        value: person.id,
                        label: `${person.name} · ${person.jobTitle ?? t(`roles.${person.role}`)}`,
                      }))}
                      value={memberIds}
                      onChange={(ids) => {
                        setMemberIds(ids);
                        if (!ids.includes(chairmanId)) setChairmanId('');
                      }}
                      error={errors.memberIds}
                    />
                    <Select
                      id="case-chairmanId"
                      label={t('committee.chairman')}
                      placeholder={t('committee.chooseChairman')}
                      options={(candidates.data ?? [])
                        .filter((person) => memberIds.includes(person.id))
                        .map((person) => ({
                          value: person.id,
                          label: `${person.name} · ${person.jobTitle ?? t(`roles.${person.role}`)}`,
                        }))}
                      value={chairmanId || null}
                      onChange={setChairmanId}
                      error={errors.assigneeId}
                    />
                  </div>
                ),
              },
            ]}
            value={handledBy}
            onChange={(value) => setHandledBy(value === 'committee' ? 'committee' : 'individual')}
          />
        </div>
      )}

      {(action === 'propose' || action === 'forward' || action === 'decide') &&
        complaint.committee.length > 0 && <CommitteeNotice committee={complaint.committee} />}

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

      {(action === 'forward' || action === 'decide' || action === 'more_investigation') &&
        complaint.resolution.summary && (
          <div className="bg-surface-muted mb-4 rounded-[var(--radius-control)] p-4">
            <p className="text-sm font-semibold">{t('caseView.findings')}</p>
            <p className="mb-3 break-words whitespace-pre-wrap">{complaint.resolution.summary}</p>
            <p className="text-sm font-semibold">{t('caseView.response')}</p>
            <p className="break-words whitespace-pre-wrap">{complaint.resolution.response}</p>
          </div>
        )}

      {action === 'resolve' && complaint.decision && (
        <div className="bg-surface-muted mb-4 rounded-[var(--radius-control)] p-4">
          <DecisionDetails decision={complaint.decision} />
        </div>
      )}

      {action === 'decide' && (
        <>
          <RadioGroup
            id="case-outcome"
            label={t('decision.outcome')}
            labelSize="normal"
            value={outcome}
            onChange={(next) => setOutcome(DECISION_OUTCOMES.find((o) => o === next) ?? null)}
            error={errors.outcome}
            options={DECISION_OUTCOMES.map((value) => ({
              value,
              label: t(`decision.${value}`),
              hint: t(`decision.${value}_hint`),
            }))}
          />
          {outcome === 'UPHELD' && (
            <CheckboxGroup
              id="case-decisionActions"
              label={t('decision.actions')}
              hint={t('decision.actionsHint')}
              labelSize="normal"
              value={decisionActions}
              onChange={(next) =>
                setDecisionActions(DECISION_ACTIONS.filter((value) => next.includes(value)))
              }
              error={errors.decisionActions}
              options={DECISION_ACTIONS.map((value) => ({
                value,
                label: t(`decision.${value}`),
              }))}
            />
          )}
          {referring && (
            <TextField
              id="case-referredTo"
              label={t('decision.referredTo')}
              hint={t('decision.referredToHint')}
              value={values.referredTo}
              onChange={set('referredTo')}
              maxLength={300}
              error={errors.referredTo}
            />
          )}
        </>
      )}

      <TextField
        id="case-note"
        label={
          reassigning
            ? t('caseActions.reassignReason')
            : needsNote(action)
              ? t(`caseActions.${action}.noteLabel`)
              : t('caseActions.note')
        }
        hint={t('caseActions.noteHint')}
        optional={!noteNeeded}
        value={values.note}
        onChange={set('note')}
        multiline
        rows={3}
        maxLength={4000}
        error={errors.note}
      />

      {action === 'await_info' && (
        <TextField
          id="case-response"
          label={t('caseActions.await_info.questionLabel')}
          hint={t('caseActions.await_info.questionHint')}
          value={values.response}
          onChange={set('response')}
          multiline
          rows={4}
          maxLength={2000}
          error={errors.response}
        />
      )}

      {action === 'decide' && (
        <TextField
          id="case-response"
          label={t('caseActions.response')}
          hint={t('decision.responseHint')}
          value={values.response}
          onChange={set('response')}
          multiline
          rows={4}
          maxLength={2000}
          error={errors.response}
        />
      )}

      {action === 'uphold_appeal' && (
        <TextField
          id="case-response"
          label={t('caseActions.uphold_appeal.responseLabel')}
          hint={t('caseActions.uphold_appeal.responseHint')}
          value={values.response}
          onChange={set('response')}
          multiline
          rows={4}
          maxLength={2000}
          error={errors.response}
        />
      )}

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

      <DialogActions>
        <SmallButton
          type="submit"
          variant={action === 'reject' || action === 'mark_duplicate' ? 'danger' : 'primary'}
          isDisabled={step.isPending}
        >
          {t(`caseActions.${action}.confirm`)}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

/** A new priority for an open case; the target date follows. */
function PriorityForm({
  complaint,
  onDone,
}: {
  complaint: StaffComplaintDetail;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const save = useSetPriority(complaint.id);
  const [priority, setPriority] = useState<Priority>(complaint.priority ?? 'MEDIUM');
  const [error, setError] = useState<string | undefined>();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (priority === complaint.priority) {
      setError(t('priority.same'));
      return;
    }
    setError(undefined);
    save.mutate(priority, {
      onSuccess: () => {
        toast.success(t('priority.changed', { priority: t(`priority.${priority}`) }));
        onDone();
      },
      onError: (failed) =>
        setError(fieldErrorsFor(failed, { priority: 'priority' }).byField.priority),
    });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <ErrorSummary
        errors={error ? [{ id: 'change-priority', message: error }] : []}
        message={!error && save.error ? errorMessage(t, save.error) : undefined}
      />
      <p className="mb-4">{t('priority.changeBody')}</p>
      <PriorityField id="change-priority" value={priority} onChange={setPriority} error={error} />
      <DialogActions>
        <SmallButton type="submit" variant="primary" isDisabled={save.isPending}>
          {t('priority.save')}
        </SmallButton>
      </DialogActions>
    </form>
  );
}

/** The steps this user can take on the case now, with their dialogs; shown beside the title. */
export function CaseSteps({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<CaseAction | null>(null);
  const [changingPriority, setChangingPriority] = useState(false);
  // A new case is classified by assigning it (with its priority), so there is no separate
  // Classify button; the API still accepts that step on its own.
  const actions = CASE_ACTIONS.filter(
    (action) => action !== 'register' && complaint.allowedActions.includes(action),
  );
  const main = actions.filter(
    (action) => !SECONDARY.includes(action) && action !== 'submit_for_decision',
  );
  const other = actions.filter((action) => SECONDARY.includes(action));
  const label = (action: CaseAction) =>
    action === 'assign' && complaint.assignee
      ? t('caseActions.reassign')
      : t(`caseActions.${action}.label`);

  if (actions.length === 0 && !complaint.canSetPriority) return null;

  return (
    <div className="flex flex-wrap gap-2 lg:justify-end">
      {main.map((action, index) => (
        <SmallButton
          key={action}
          variant={index === 0 ? 'primary' : 'secondary'}
          onPress={() => setOpen(action)}
          className="shrink-0"
        >
          {label(action)}
        </SmallButton>
      ))}
      {other.map((action) => (
        <SmallButton
          key={action}
          variant="neutral"
          onPress={() => setOpen(action)}
          className="shrink-0"
        >
          {label(action)}
        </SmallButton>
      ))}
      {complaint.canSetPriority && (
        <SmallButton
          variant="neutral"
          onPress={() => setChangingPriority(true)}
          className="shrink-0"
        >
          {t('priority.change')}
        </SmallButton>
      )}
      <Dialog
        title={t('priority.changeTitle')}
        isOpen={changingPriority}
        onOpenChange={(isOpen) => !isOpen && setChangingPriority(false)}
      >
        {changingPriority && (
          <PriorityForm complaint={complaint} onDone={() => setChangingPriority(false)} />
        )}
      </Dialog>

      <Dialog
        title={open ? t(`caseActions.${open}.title`) : ''}
        isOpen={open !== null}
        onOpenChange={(isOpen) => !isOpen && setOpen(null)}
        compact
        size="wide"
      >
        {open && <ActionForm complaint={complaint} action={open} onDone={() => setOpen(null)} />}
      </Dialog>
    </div>
  );
}

/** Where the case stands and who has it. */
export function CaseHandling({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  const hasSteps =
    CASE_ACTIONS.some(
      (action) => action !== 'register' && complaint.allowedActions.includes(action),
    ) || complaint.canSetPriority;

  return (
    <section
      aria-labelledby="case-handling"
      className="bg-surface border-line-soft rounded-[var(--radius-card)] border p-4"
    >
      {!hasSteps && (
        <p className="border-line-soft bg-surface-muted text-ink mb-4 flex items-start gap-2 rounded-[var(--radius-control)] border px-3 py-2.5 text-sm">
          <Icon name="info" className="text-ink-muted mt-0.5 size-4 shrink-0" />
          {t(`caseView.waiting.${complaint.status}`, { defaultValue: t('caseView.noSteps') })}
        </p>
      )}

      <h2 id="case-handling" className="mb-3 text-lg font-bold">
        {t('caseView.handling')}
      </h2>
      {/* Priority and target date are in the card above (SlaCard). */}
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
          <dt className="text-ink-muted text-sm">
            {complaint.committee.length > 0 ? t('committee.lead') : t('caseView.assignee')}
          </dt>
          <dd>{complaint.assignee?.name ?? t('caseView.notAssigned')}</dd>
        </div>
        {complaint.committee.length > 0 && (
          <div>
            <dt className="text-ink-muted text-sm">{t('committee.committee')}</dt>
            <dd>
              <ul>
                {complaint.committee.map((member) => (
                  <li key={member.id} className="mb-2">
                    {member.name}{' '}
                    <span className="text-ink-muted text-sm">
                      {member.jobTitle ?? t(`roles.${member.role}`)}
                    </span>
                    <span className="block">
                      <OpinionTag opinion={member.opinion} />
                    </span>
                    {member.opinionNote && (
                      <span className="text-ink-muted block text-sm break-words whitespace-pre-wrap">
                        {member.opinionNote}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {complaint.isCommitteeMember && (
                <p className="text-ink-muted mt-1 text-sm">{t('committee.youAreMember')}</p>
              )}
            </dd>
          </div>
        )}
        {complaint.escalatedAt && (
          <div>
            <dd className="text-error font-semibold">
              {t('caseView.escalated', {
                date: formatDateTime(complaint.escalatedAt, i18n.language),
              })}
            </dd>
          </div>
        )}
        {complaint.infoRequest && (
          <div>
            <dt className="text-ink-muted text-sm">{t('caseView.waitingFor')}</dt>
            <dd className="break-words whitespace-pre-wrap">{complaint.infoRequest}</dd>
          </div>
        )}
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
    </section>
  );
}

/** The complainant's appeal: when, why, and the answer once the outcome was kept. */
export function CaseAppeal({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  const appeal = complaint.appeal;
  if (!appeal) return null;
  const waiting = appeal.response === null;
  return (
    <section
      aria-labelledby="case-appeal"
      className={`bg-surface mb-8 rounded-[var(--radius-card)] border p-4 ${waiting ? 'border-error' : 'border-line-soft'}`}
    >
      <h2 id="case-appeal" className="text-lg font-bold">
        {t('caseView.appeal')}
      </h2>
      <p className="text-ink-muted text-sm">
        {t('caseView.appealedOn', { date: formatDateTime(appeal.appealedAt, i18n.language) })}
      </p>
      {appeal.reason && (
        <>
          <h3 className="mt-3 text-sm font-semibold">{t('caseView.appealReason')}</h3>
          <p className="break-words whitespace-pre-wrap">{appeal.reason}</p>
        </>
      )}
      {appeal.response && (
        <>
          <h3 className="mt-3 text-sm font-semibold">{t('caseView.appealResponse')}</h3>
          <p className="break-words whitespace-pre-wrap">{appeal.response}</p>
        </>
      )}
      {waiting && <p className="text-ink-muted mt-3 text-sm">{t('caseView.appealWaiting')}</p>}
    </section>
  );
}

/** The senior managers' decision: outcome, actions, where it was referred, and why. */
function DecisionDetails({
  decision,
}: {
  decision: NonNullable<StaffComplaintDetail['decision']>;
}) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <p className="font-semibold">{t(`decision.${decision.outcome}`)}</p>
      {decision.actions.length > 0 && (
        <ul className="mt-1 list-disc pl-6">
          {decision.actions.map((value) => (
            <li key={value}>
              {t(`decision.${value}`)}
              {value === 'EXTERNAL_REFERRAL' && decision.referredTo && <>: {decision.referredTo}</>}
            </li>
          ))}
        </ul>
      )}
      {decision.reason && (
        <>
          <p className="text-ink-muted mt-3 text-sm font-semibold">{t('decision.reason')}</p>
          <p className="break-words whitespace-pre-wrap">{decision.reason}</p>
        </>
      )}
      <p className="text-ink-muted mt-3 text-sm">
        {t('decision.decidedBy', {
          name: decision.decidedBy?.name ?? '—',
          date: formatDateTime(decision.decidedAt, i18n.language),
        })}
      </p>
    </>
  );
}

/** Back with the case officer: a proposal kept from before is not the current outcome. */
const REWORK_STATUSES = new Set<string>([
  'REOPENED',
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'AWAITING_INFORMATION',
]);

/** The findings and the response, once proposed. Internal findings are labelled as such. */
export function CaseResolution({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const { summary, response } = complaint.resolution;
  if (!summary && !response && !complaint.decisionRecommendation && !complaint.decision)
    return null;
  const earlier = REWORK_STATUSES.has(complaint.status);
  return (
    <section aria-labelledby="case-resolution" className="mb-8">
      {complaint.decision && (
        <div className="bg-surface border-line-soft mb-6 rounded-[var(--radius-card)] border p-4">
          <h2 className="mb-2 text-lg font-bold">{t('decision.title')}</h2>
          <DecisionDetails decision={complaint.decision} />
        </div>
      )}
      <h2 id="case-resolution" className="mb-2 text-lg font-bold">
        {t(earlier ? 'caseView.earlierProposal' : 'caseView.resolution')}
      </h2>
      {earlier && (
        <p className="text-ink-muted mb-4 text-sm">{t('caseView.earlierProposalLead')}</p>
      )}
      {summary && (
        <>
          <p className="text-ink-muted text-sm font-semibold">{t('caseView.findings')}</p>
          <p className="mb-4 break-words whitespace-pre-wrap">{summary}</p>
        </>
      )}
      {complaint.decisionRecommendation && (
        <>
          <p className="text-ink-muted text-sm font-semibold">
            {t('caseView.decisionRecommendation')}
          </p>
          <p className="mb-4 break-words whitespace-pre-wrap">{complaint.decisionRecommendation}</p>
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

/** What we asked the complainant and what they answered from the tracking page. */
export function CaseReplies({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  if (complaint.replies.length === 0) return null;
  return (
    <section aria-labelledby="case-replies" className="mb-8">
      <h2 id="case-replies" className="mb-3 text-lg font-bold">
        {t('caseView.replies')}
      </h2>
      <ul className="space-y-3">
        {complaint.replies.map((reply) => (
          <li
            key={reply.id}
            className="border-line-soft rounded-[var(--radius-control)] border px-4 py-3"
          >
            <p className="text-ink-muted text-sm">
              {formatDateTime(reply.createdAt, i18n.language)}
            </p>
            <p className="text-ink-muted mt-2 text-sm font-semibold">{t('caseView.question')}</p>
            <p className="break-words whitespace-pre-wrap">{reply.question}</p>
            <p className="text-ink-muted mt-2 text-sm font-semibold">{t('caseView.answer')}</p>
            <p className="break-words whitespace-pre-wrap">{reply.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How the complainant rated the handling of their case, once per resolution (US-045). */
export function CaseFeedback({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  if (complaint.feedback.length === 0) return null;
  return (
    <section aria-labelledby="case-feedback" className="mb-8">
      <h2 id="case-feedback" className="mb-3 text-lg font-bold">
        {t('caseView.feedback')}
      </h2>
      <ul className="space-y-3">
        {complaint.feedback.map((entry) => (
          <li
            key={entry.id}
            className="border-line-soft rounded-[var(--radius-control)] border px-4 py-3"
          >
            <p className="text-ink-muted text-sm">
              {formatDateTime(entry.createdAt, i18n.language)}
            </p>
            <p className="mt-1 font-semibold">
              {t('caseView.feedbackRating', {
                rating: entry.rating,
                label: t(`feedback.ratings.${ratingKey(entry.rating)}`),
              })}
            </p>
            {entry.comment && (
              <p className="mt-1 break-words whitespace-pre-wrap">{entry.comment}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Internal notes, oldest first, with a box to add one. Never shown to the complainant. */
const OPINION_TONE = {
  AGREE: 'success',
  AGREE_WITH_CONDITIONS: 'warning',
  DISAGREE: 'danger',
} as const;

function OpinionTag({ opinion }: { opinion: Opinion | null }) {
  const { t } = useTranslation();
  if (!opinion) return <Tag>{t('committee.waiting')}</Tag>;
  return <Tag tone={OPINION_TONE[opinion]}>{t(`committee.opinion.${opinion}`)}</Tag>;
}

/** Before a resolution goes forward: who has not given an opinion, and who disagrees. */
function CommitteeNotice({ committee }: { committee: CommitteeMemberView[] }) {
  const { t } = useTranslation();
  const waiting = committee.filter((m) => !m.opinion).map((m) => m.name);
  const disagree = committee.filter((m) => m.opinion === 'DISAGREE').map((m) => m.name);
  const conditions = committee
    .filter((m) => m.opinion === 'AGREE_WITH_CONDITIONS')
    .map((m) => m.name);
  const allAgree = waiting.length === 0 && disagree.length === 0 && conditions.length === 0;
  return (
    <div
      className={`mb-4 rounded-[var(--radius-control)] border-l-4 px-4 py-3 ${
        allAgree ? 'border-logo-green bg-surface-muted' : 'border-logo-yellow bg-surface-muted'
      }`}
    >
      <p className="font-semibold">{t('committee.noticeTitle')}</p>
      {allAgree && <p>{t('committee.allAgree')}</p>}
      {waiting.length > 0 && <p>{t('committee.waitingFor', { names: waiting.join(', ') })}</p>}
      {conditions.length > 0 && (
        <p>{t('committee.withConditions', { names: conditions.join(', ') })}</p>
      )}
      {disagree.length > 0 && (
        <p className="text-error font-semibold">
          {t('committee.disagrees', { names: disagree.join(', ') })}
        </p>
      )}
    </div>
  );
}

/** A committee member's sign-off (agree, with conditions, or not), changeable until decided. */
export function CommitteeOpinionForm({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const give = useGiveOpinion(complaint.id);
  const myId = useMe().data?.user.id;
  const mine = complaint.committee.find((m) => m.id === myId);
  const [opinion, setOpinion] = useState<Opinion | null>(mine?.opinion ?? null);
  const [note, setNote] = useState(mine?.opinionNote ?? '');
  const [errors, setErrors] = useState<{ opinion?: string; note?: string }>({});
  if (!complaint.canGiveOpinion) return null;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found: { opinion?: string; note?: string } = {};
    if (!opinion) found.opinion = t('committee.opinionError');
    if (opinion && opinion !== 'AGREE' && !note.trim()) found.note = t('committee.reasonError');
    setErrors(found);
    if (!opinion || Object.keys(found).length > 0) return;
    give.mutate(
      { opinion, note: note.trim() || undefined },
      {
        onSuccess: () => toast.success(t('committee.saved')),
        onError: (failed) => setErrors({ note: errorMessage(t, failed) }),
      },
    );
  };

  return (
    <section
      aria-labelledby="committee-opinion"
      className="bg-surface border-line-soft mb-8 rounded-[var(--radius-card)] border p-4"
    >
      <h2 id="committee-opinion" className="mb-1 text-lg font-bold">
        {t('committee.yourOpinion')}
      </h2>
      <p className="text-ink-muted mb-3 text-sm">{t('committee.yourOpinionLead')}</p>
      <form noValidate onSubmit={onSubmit}>
        <RadioGroup
          id="committee-opinion-choice"
          label={t('committee.opinionLabel')}
          labelSize="normal"
          options={OPINIONS.map((value) => ({ value, label: t(`committee.opinion.${value}`) }))}
          value={opinion}
          onChange={(value) => setOpinion(OPINIONS.find((o) => o === value) ?? null)}
          error={errors.opinion}
        />
        <TextField
          id="committee-opinion-note"
          label={t('committee.reason')}
          hint={t('committee.reasonHint')}
          optional={opinion === 'AGREE'}
          value={note}
          onChange={setNote}
          multiline
          rows={3}
          maxLength={2000}
          error={errors.note}
        />
        <SmallButton type="submit" variant="primary" isDisabled={give.isPending}>
          {mine?.opinion ? t('committee.update') : t('committee.submit')}
        </SmallButton>
      </form>
    </section>
  );
}

export function CaseOfficerInformation({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const meId = useMe().data?.user.id;
  const addFiles = useAddFiles(complaint.id);
  const addNote = useAddNote(complaint.id);
  const saveRecommendation = useSaveDecisionRecommendation(complaint.id);
  const submitForDecision = useCaseAction(complaint.id);
  const canSubmitForDecision = complaint.allowedActions.includes('submit_for_decision');
  const canEditRecommendation = complaint.assignee?.id === meId;
  const limits = useUploadLimits();
  const [files, setFiles] = useState<File[]>([]);
  const [fileLabels, setFileLabels] = useState<Record<string, string>>({});
  const [body, setBody] = useState('');
  const [recommendation, setRecommendation] = useState(complaint.decisionRecommendation ?? '');
  const [confirmingSave, setConfirmingSave] = useState(false);
  const [informationSaved, setInformationSaved] = useState(
    Boolean(complaint.decisionRecommendation),
  );
  const [errors, setErrors] = useState<{
    files?: string;
    body?: string;
    recommendation?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;
  const setSelectedFiles = (next: File[]) => {
    setFiles(next);
    setFileLabels((current) =>
      Object.fromEntries(next.map((file) => [fileKey(file), current[fileKey(file)] ?? ''])),
    );
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setErrors({});
    setSubmitError(undefined);
    setConfirmingSave(true);
  };

  const saveInformation = async () => {
    setConfirmingSave(false);
    const currentRecommendation = complaint.decisionRecommendation ?? '';
    const updatedRecommendation = recommendation.trim();
    let submittingForDecision = false;
    try {
      if (canEditRecommendation && updatedRecommendation !== currentRecommendation) {
        await saveRecommendation.mutateAsync(updatedRecommendation);
      }
      if (complaint.canAddFiles && files.length > 0) {
        await addFiles.mutateAsync({
          files,
          labels: files.map((file) => fileLabels[fileKey(file)]?.trim() ?? ''),
        });
      }
      const findingNotes = body.trim();
      if (complaint.canAddNote && findingNotes) {
        await addNote.mutateAsync(findingNotes);
      }
      if (canSubmitForDecision) {
        submittingForDecision = true;
        await submitForDecision.mutateAsync({ action: 'submit_for_decision' });
      }
      await queryClient.invalidateQueries({
        queryKey: ['staff', 'complaint', complaint.id],
        exact: true,
        refetchType: 'active',
      });
      setFiles([]);
      setFileLabels({});
      setBody('');
      setInformationSaved(true);
      toast.success(
        t(
          submittingForDecision
            ? 'caseActions.submit_for_decision.toast'
            : complaint.assignee?.id === meId
              ? 'caseView.caseOfficerInformationSaved'
              : 'caseView.notesAndFilesSaved',
        ),
      );
    } catch (failed) {
      setSubmitError(errorMessage(t, failed));
      setErrors({
        files:
          files.length > 0 ? fieldErrorsFor(failed, { files: 'files' }).byField.files : undefined,
        body: body.trim() ? fieldErrorsFor(failed, { body: 'body' }).byField.body : undefined,
        recommendation:
          recommendation.trim() !== (complaint.decisionRecommendation ?? '')
            ? fieldErrorsFor(failed, { recommendation: 'recommendation' }).byField.recommendation
            : undefined,
      });
    }
  };

  if (
    !complaint.canAddFiles &&
    !complaint.canAddNote &&
    !canEditRecommendation &&
    !canSubmitForDecision
  ) {
    return null;
  }

  const isPending =
    addFiles.isPending ||
    addNote.isPending ||
    saveRecommendation.isPending ||
    submitForDecision.isPending;
  const recommendationChanged =
    canEditRecommendation && recommendation.trim() !== (complaint.decisionRecommendation ?? '');
  const hasChanges =
    (complaint.canAddFiles && files.length > 0) ||
    (complaint.canAddNote && body.trim().length > 0) ||
    recommendationChanged;

  return (
    <section
      aria-labelledby="case-officer-information"
      className="bg-surface border-line-soft rounded-[var(--radius-card)] border p-4"
    >
      <h2 id="case-officer-information" className="mb-4 text-lg font-bold">
        {t(
          complaint.assignee?.id === meId
            ? 'caseView.caseOfficerInformation'
            : 'caseView.notesAndFiles',
        )}
      </h2>
      <form noValidate onSubmit={onSubmit}>
        <ErrorSummary
          errors={submitError ? [{ id: 'submit-for-decision', message: submitError }] : []}
        />
        {complaint.canAddFiles && (
          <div className="border-line-soft mb-6 rounded-[var(--radius-control)] border p-4">
            <FileUpload
              id="case-officer-files"
              label={
                complaint.committee.length > 0 && complaint.assignee?.id === meId
                  ? t('caseView.addCommitteeFiles')
                  : t('caseView.addFiles')
              }
              hint={t('caseView.addFilesHint', limitsText(limits))}
              files={files}
              onChange={setSelectedFiles}
              accept={limits.extensions.join(',')}
              maxFiles={limits.files}
              error={errors.files}
            />
            {files.map((file) => (
              <TextField
                key={fileKey(file)}
                id={`case-file-label-${fileKey(file)}`}
                label={t('caseView.attachmentLabel', { name: file.name })}
                value={fileLabels[fileKey(file)] ?? ''}
                onChange={(value) =>
                  setFileLabels((current) => ({ ...current, [fileKey(file)]: value }))
                }
                maxLength={500}
                optional
              />
            ))}
          </div>
        )}

        {complaint.canAddNote && (
          <div className="border-line-soft mb-6 rounded-[var(--radius-control)] border p-4">
            <h3 className="mb-3 font-bold">{t('caseView.findingNotes')}</h3>
            <TextField
              id="case-officer-note"
              label={t('caseView.addFindingNote')}
              value={body}
              onChange={setBody}
              multiline
              rows={3}
              maxLength={4000}
              error={errors.body}
            />
          </div>
        )}

        {canEditRecommendation && (
          <div className="border-line-soft mb-6 rounded-[var(--radius-control)] border p-4">
            <TextField
              id="case-decision-recommendation"
              label={t('caseView.decisionRecommendation')}
              value={recommendation}
              onChange={setRecommendation}
              multiline
              rows={4}
              maxLength={4000}
              optional
              error={errors.recommendation}
            />
          </div>
        )}

        <SmallButton
          type="submit"
          variant="primary"
          isDisabled={isPending || (!hasChanges && !canSubmitForDecision)}
        >
          {complaint.assignee?.id !== meId
            ? t('caseView.saveNotesAndFiles')
            : informationSaved
              ? t('caseView.updateCaseOfficerInformation')
              : t('caseView.saveCaseOfficerInformation')}
        </SmallButton>
      </form>
      <Dialog
        title={t(
          complaint.assignee?.id === meId
            ? 'caseView.caseOfficerInformation'
            : 'caseView.notesAndFiles',
        )}
        isOpen={confirmingSave}
        onOpenChange={(isOpen) => !isOpen && setConfirmingSave(false)}
      >
        <p className="mb-5">
          {t(
            canSubmitForDecision
              ? 'caseView.saveCaseOfficerInformationSubmitConfirm'
              : complaint.assignee?.id === meId
                ? 'caseView.saveCaseOfficerInformationConfirm'
                : 'caseView.saveNotesAndFilesConfirm',
          )}
        </p>
        <DialogActions>
          <SmallButton variant="secondary" onPress={() => setConfirmingSave(false)}>
            {t('common.cancel')}
          </SmallButton>
          <SmallButton
            variant="primary"
            isDisabled={isPending}
            onPress={() => void saveInformation()}
          >
            {canSubmitForDecision
              ? t('caseView.saveAndSubmitCaseOfficerInformation')
              : informationSaved
                ? t('caseView.updateCaseOfficerInformation')
                : complaint.assignee?.id === meId
                  ? t('caseView.saveCaseOfficerInformation')
                  : t('caseView.saveNotesAndFiles')}
          </SmallButton>
        </DialogActions>
      </Dialog>
    </section>
  );
}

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
    add.mutate(body.trim(), {
      onSuccess: () => {
        setBody('');
        toast.success(t('caseView.noteSaved'));
      },
      onError: (failed) => setError(fieldErrorsFor(failed, { body: 'body' }).byField.body),
    });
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
          {add.isError && !error && (
            <p role="alert" className="text-error mb-3 font-semibold">
              {errorMessage(t, add.error)}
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
