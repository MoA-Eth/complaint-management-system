import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useMe } from '@/api/auth';
import { Link, useParams } from 'react-router';
import {
  attachmentUrl,
  investigatorAttachmentUrl,
  useStaffComplaint,
  useAssignableComplaintUsers,
  useAssignComplaint,
  useAddInternalComplaintNote,
  useAddInvestigatorAttachments,
  useCreateComplaintCommittee,
  useCommitteeDecision,
  type HistoryEntry,
  type StaffComplaintDetail,
} from '@/api/staff';
import { Icon } from '@/components/staff/Icon';
import { QueryError } from '@/components/staff/QueryError';
import { Tag } from '@/components/staff/controls';
import { StatusTag } from '@/components/ui/StatusTag';
import { SummaryList } from '@/components/ui/SummaryList';
import { TextField } from '@/components/ui/TextField';
import { FilterSelect, SmallButton } from '@/components/staff/controls';
import { Dialog } from '@/components/staff/Dialog';
import { Checkbox } from '@/components/ui/Checkbox';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { actionLabel } from '@/features/audit/actions';
import { FileUpload, formatFileSize } from '@/components/ui/FileUpload';
import { formatCalendarDate, formatDateTime, formatNumber, localized } from '@/lib/format';

function historyDetail(entry: HistoryEntry): string | null {
  if (!entry.after || typeof entry.after !== 'object') return null;
  const after = entry.after as Record<string, unknown>;
  if (entry.action === 'complaint.assigned') {
    const name = typeof after.assigneeName === 'string' ? after.assigneeName : null;
    const role = typeof after.assigneeRole === 'string' ? after.assigneeRole : null;
    return name ? `Assigned to ${name}${role ? ` (${role.charAt(0) + role.slice(1).toLowerCase()})` : ''}` : null;
  }
  if (entry.action === 'complaint.internal_note_added') {
    return typeof after.note === 'string' ? after.note : null;
  }
  if (entry.action === 'complaint.investigator_attachment_added') {
    return typeof after.name === 'string' ? `Attached: ${after.name}` : 'Evidence attached';
  }
  if (entry.action === 'complaint.investigator_attachment_downloaded') {
    return 'Investigation evidence downloaded';
  }
  return null;
}

function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  const { t, i18n } = useTranslation();
  return (
    <ol className="border-rule border-l-2 pl-5">
      {entries.map((entry) => (
        <li key={entry.id} className="relative pb-5 last:pb-0">
          <span
            aria-hidden
            className="bg-ink absolute top-2 -left-[27px] size-3 rounded-full ring-2 ring-white"
          />
          <p className="font-semibold">{actionLabel(t, entry.action)}</p>
          {historyDetail(entry) && (
            <p className="mt-1 text-sm whitespace-pre-wrap break-words">{historyDetail(entry)}</p>
          )}
          <p className="text-ink-muted mt-1 text-sm">
            {formatDateTime(entry.occurredAt, i18n.language)}
            {' · '}
            {entry.actor.name ?? t(`actorTypes.${entry.actor.type}`)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Attachments({ complaint }: { complaint: StaffComplaintDetail }) {
  const { t, i18n } = useTranslation();
  if (complaint.attachments.length === 0) {
    return <span className="text-ink-muted">{t('caseView.noFiles')}</span>;
  }
  return (
    <ul className="space-y-2">
      {complaint.attachments.map((file) => (
        <li key={file.id} className="break-words">
          <a
            href={attachmentUrl(complaint.id, file.id)}
            download={file.name}
            className="font-semibold"
          >
            {file.name}
          </a>{' '}
          <span className="text-ink-muted text-sm">
            ({formatFileSize(file.sizeBytes, i18n.language)})
          </span>
        </li>
      ))}
      <li className="text-ink-muted text-sm">{t('caseView.downloadAudited')}</li>
    </ul>
  );
}

export function ComplaintDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const me = useMe();
  const canAssign = me.data?.user.role === 'OFFICER';
  const complaint = useStaffComplaint(id);
  const addNote = useAddInternalComplaintNote(id);
  const addAttachments = useAddInvestigatorAttachments(id);
  const [investigatorFiles, setInvestigatorFiles] = useState<File[]>([]);
  const assignableUsers = useAssignableComplaintUsers(canAssign);
  const assignment = useAssignComplaint(id);
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [actionMode, setActionMode] = useState<'committee' | 'assign' | null>(null);
  const [committeeName, setCommitteeName] = useState('');
  const [committeeMemberIds, setCommitteeMemberIds] = useState<string[]>([]);
  const [committeeChairId, setCommitteeChairId] = useState<string | null>(null);
  const [committeeDecision, setCommitteeDecision] = useState('');
  const [committeeOutcome, setCommitteeOutcome] = useState<'RESOLVED' | 'ESCALATED' | 'NEEDS_FOLLOWUP' | 'DISMISSED' | null>(null);
  const createCommittee = useCreateComplaintCommittee(id);
  const committeeDecisionMutation = useCommitteeDecision(id);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();

  const back = (
    <Link to="/app/complaints" className="mb-4 inline-flex items-center gap-1 text-base">
      <Icon name="chevronLeft" className="size-4" />
      {t('complaints.backToList')}
    </Link>
  );

  if (complaint.isPending) {
    return (
      <>
        {back}
        <p>{t('common.loading')}</p>
      </>
    );
  }
  if (complaint.isError) {
    return (
      <>
        {back}
        <QueryError error={complaint.error} onRetry={() => void complaint.refetch()} />
      </>
    );
  }

  const c = complaint.data;

  const submitInvestigatorAttachments = () => {
    if (investigatorFiles.length === 0) return;
    addAttachments.mutate(investigatorFiles, {
      onSuccess: () => setInvestigatorFiles([]),
    });
  };

  const submitAssignment = () => {
    if (!selectedAssignee) return;
    assignment.mutate({ assigneeId: selectedAssignee }, { onSuccess: () => setActionMode(null) });
  };

  const submitCommittee = () => {
    if (committeeName.trim().length < 2 || committeeMemberIds.length === 0 || !committeeChairId) return;
    if (!committeeMemberIds.includes(committeeChairId)) return;
    createCommittee.mutate(
      { name: committeeName.trim(), chairId: committeeChairId, memberIds: committeeMemberIds },
      { onSuccess: () => setActionMode(null) },
    );
  };

  const submitCommitteeDecision = (event: FormEvent) => {
    event.preventDefault();
    if (!committeeOutcome || committeeDecision.trim().length < 1) return;
    committeeDecisionMutation.mutate({ outcome: committeeOutcome, decision: committeeDecision.trim() });
  };

  const submitNote = (event: FormEvent) => {
    event.preventDefault();
    const cleanNote = note.trim();
    if (!cleanNote) {
      setNoteError(t('caseView.internalNoteError'));
      return;
    }
    setNoteError(undefined);
    addNote.mutate(
      { note: cleanNote },
      {
        onSuccess: () => setNote(''),
      },
    );
  };

  const lang = i18n.language;
  const notGiven = <span className="text-ink-muted">{t('caseView.notGiven')}</span>;
  const yesNo = (value: boolean) => (value ? t('submit.yes') : t('submit.no'));
  const tipTypes = [
    ...c.tipTypes.map((type) => localized(type.name, lang)),
    ...(c.otherTipType ? [`${t('submit.otherTipType')}: ${c.otherTipType}`] : []),
  ];
  const harms = [
    ...(c.harmToInstitution ? [t('submit.harmToInstitution')] : []),
    ...(c.harmToPeople ? [t('submit.harmToPeople')] : []),
    ...(c.otherHarm ? [c.otherHarm] : []),
  ];

  return (
    <>
      <title>{`${c.referenceNumber} | ${t('common.serviceName')}`}</title>
      {back}
      <div className="border-line-soft mb-4 rounded-[var(--radius-card)] border bg-white px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-ink-muted text-xs font-semibold uppercase tracking-[0.08em]">Complaint {c.referenceNumber}</p>
            <h1 className="mt-1 max-w-4xl text-xl leading-snug font-bold break-words sm:text-2xl">
              {tipTypes.join(', ')}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <StatusTag status={c.status} />
          {c.tipTypes.some((type) => type.isSensitive) && (
            <Tag tone="danger">{t('complaints.sensitive')}</Tag>
          )}
          {c.isAnonymous && <Tag>{t('complaints.anonymous')}</Tag>}
          {c.incidentStatus === 'ONGOING' && <Tag tone="danger">{t('caseView.ongoing')}</Tag>}
          </div>
        </div>
      </div>

      {canAssign && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
          <SmallButton variant="secondary" onPress={() => setActionMode('committee')}>Form committee</SmallButton>
          <SmallButton variant="secondary" onPress={() => setActionMode('assign')}>Refer to</SmallButton>
        </div>
      )}

      <Dialog
        title="Form investigation committee"
        isOpen={actionMode === 'committee'}
        onOpenChange={(open) => !open && setActionMode(null)}
      >
        <div className="space-y-4">
          <TextField id="committee-name" label="Committee name" value={committeeName} onChange={setCommitteeName} />
          <div>
            <p className="mb-2 text-sm font-semibold">Committee members</p>
            <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
              {(assignableUsers.data ?? []).map((user) => (
                <Checkbox
                  key={user.id}
                  id={`committee-member-${user.id}`}
                  label={`${user.name} — ${user.role}`}
                  checked={committeeMemberIds.includes(user.id)}
                  onChange={(checked) => {
                    setCommitteeMemberIds((current) => checked
                      ? [...current, user.id]
                      : current.filter((id) => id !== user.id));
                    if (!checked && committeeChairId === user.id) setCommitteeChairId(null);
                  }}
                />
              ))}
            </div>
          </div>
          {committeeMemberIds.length > 0 && (
            <RadioGroup
              id="committee-chair"
              label="Committee chairman"
              labelSize="normal"
              value={committeeChairId}
              onChange={setCommitteeChairId}
              options={(assignableUsers.data ?? [])
                .filter((user) => committeeMemberIds.includes(user.id))
                .map((user) => ({ value: user.id, label: user.name, hint: user.role }))}
            />
          )}
          <SmallButton
            variant="primary"
            isDisabled={committeeName.trim().length < 2 || committeeMemberIds.length === 0 || !committeeChairId || createCommittee.isPending}
            onPress={submitCommittee}
          >
            {createCommittee.isPending ? 'Forming...' : 'Form committee'}
          </SmallButton>
        </div>
      </Dialog>

      <Dialog
        title="Refer complaint to a user"
        isOpen={actionMode === 'assign'}
        onOpenChange={(open) => !open && setActionMode(null)}
      >
        <FilterSelect
          label="Refer to"
          allLabel="Select a user"
          value={selectedAssignee}
          onChange={setSelectedAssignee}
          options={(assignableUsers.data ?? []).map((user) => ({
            value: user.id,
            label: `${user.name} — ${user.role.charAt(0) + user.role.slice(1).toLowerCase()}`,
          }))}
        />
        <SmallButton variant="primary" isDisabled={!selectedAssignee || assignment.isPending} onPress={submitAssignment} className="mt-4">
          {assignment.isPending ? 'Referring...' : 'Refer complaint'}
        </SmallButton>
      </Dialog>

      <div className="lg:h-[calc(100dvh-18rem)] lg:overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.65fr)_minmax(18rem,.75fr)] lg:gap-4">
        <div className="border-line-soft min-w-0 rounded-[var(--radius-card)] border bg-white p-4 sm:p-5 lg:h-full lg:overflow-y-auto lg:pr-3 staff-scrollbar">
          <h2 className="mb-2 text-sm font-bold text-ink-muted uppercase tracking-[0.06em]">{t('caseView.description')}</h2>
          <p className="mb-6 text-sm leading-6 break-words whitespace-pre-wrap">{c.description}</p>

          <h2 className="border-line-soft mb-2 border-t pt-5 text-sm font-bold">{t('caseView.wrongdoing')}</h2>
          <SummaryList
            rows={[
              {
                key: 'workUnit',
                label: t('caseView.workUnit'),
                value: localized(c.workUnit.name, lang),
              },
              {
                key: 'occurredOn',
                label: t('caseView.occurredOn'),
                value: c.occurredOn ? formatCalendarDate(c.occurredOn, lang) : notGiven,
              },
              {
                key: 'incidentStatus',
                label: t('caseView.incidentStatus'),
                value: t(`submit.incident.${c.incidentStatus}`),
              },
              { key: 'suspects', label: t('caseView.suspects'), value: c.suspectNames ?? notGiven },
              {
                key: 'suspectWorkUnit',
                label: t('caseView.suspectWorkUnit'),
                value: c.suspectWorkUnit ? localized(c.suspectWorkUnit.name, lang) : notGiven,
              },
              {
                key: 'loss',
                label: t('caseView.estimatedLoss'),
                value: c.estimatedLossBirr
                  ? t('caseView.birr', { amount: formatNumber(Number(c.estimatedLossBirr), lang) })
                  : notGiven,
              },
              {
                key: 'harm',
                label: t('caseView.harm'),
                value: harms.length > 0 ? harms.join('; ') : notGiven,
              },
            ]}
          />

          <h2 className="border-line-soft mt-6 mb-2 border-t pt-5 text-sm font-bold">{t('caseView.evidenceTitle')}</h2>
          <SummaryList
            rows={[
              {
                key: 'evidence',
                label: t('caseView.evidence'),
                value: t(`submit.evidenceOption.${c.evidence}`),
              },
              ...(c.evidenceNote
                ? [
                    {
                      key: 'evidenceNote',
                      label: t('caseView.evidenceNote'),
                      value: c.evidenceNote,
                    },
                  ]
                : []),
              { key: 'files', label: t('caseView.files'), value: <Attachments complaint={c} /> },
              { key: 'witnesses', label: t('caseView.witnesses'), value: yesNo(c.hasWitnesses) },
            ]}
          />

          <h2 className="border-line-soft mt-6 mb-2 border-t pt-5 text-sm font-bold">{t('caseView.otherDetails')}</h2>
          <SummaryList
            rows={[
              {
                key: 'reportedElsewhere',
                label: t('caseView.reportedElsewhere'),
                value: c.reportedElsewhere
                  ? (c.reportedElsewhereTo ?? t('submit.yes'))
                  : t('submit.no'),
              },
              {
                key: 'conflict',
                label: t('caseView.conflictOfInterest'),
                value: yesNo(c.hasConflictOfInterest),
              },
              { key: 'channel', label: t('complaints.channel'), value: t(`channels.${c.channel}`) },
              {
                key: 'received',
                label: t('complaints.received'),
                value: formatDateTime(c.receivedAt, lang),
              },
              {
                key: 'statusChanged',
                label: t('caseView.statusChanged'),
                value: formatDateTime(c.statusChangedAt, lang),
              },
            ]}
          />
        </div>

        <div className="mt-4 min-w-0 space-y-3 pr-1 lg:mt-0 lg:h-full lg:overflow-y-auto staff-scrollbar">
          <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
            <h2 className="mb-1 text-sm font-bold">{t('caseView.assignment')}</h2>
            <p className="text-sm">
              <span className="text-ink-muted">{t('caseView.assignee')}: </span>
              <strong>{c.assignee?.name ?? t('caseView.unassigned')}</strong>
            </p>
          </section>

          {c.committee && (
            <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
              <h2 className="mb-2 text-base font-bold">Investigation committee</h2>
              <p className="text-sm font-semibold">{c.committee.name}</p>
              <p className="text-ink-muted mt-1 text-xs">
                Chairman: {c.committee.chair.name}
              </p>
              <p className="mt-2 text-xs">
                Members: {c.committee.members.map((member) => member.name).join(', ')}
              </p>
              {c.committee.decision && (
                <div className="mt-3 border-t pt-3">
                  <p className="text-xs font-semibold">Decision: {c.committee.decisionOutcome}</p>
                  <p className="mt-1 text-sm whitespace-pre-wrap">{c.committee.decision}</p>
                </div>
              )}
              {me.data?.user.role === 'COMMITTEE' && c.committee.chair.id === me.data.user.id && !c.committee.decision && (
                <form className="mt-3 space-y-3" noValidate onSubmit={submitCommitteeDecision}>
                  <RadioGroup
                    id="committee-outcome"
                    label="Decision"
                    labelSize="normal"
                    value={committeeOutcome}
                    onChange={(value) => setCommitteeOutcome(value as typeof committeeOutcome)}
                    options={[
                      { value: 'RESOLVED', label: 'Resolved' },
                      { value: 'ESCALATED', label: 'Escalate' },
                      { value: 'NEEDS_FOLLOWUP', label: 'Needs follow-up' },
                      { value: 'DISMISSED', label: 'Dismiss' },
                    ]}
                  />
                  <TextField
                    id="committee-decision-text"
                    label="Chairman decision"
                    value={committeeDecision}
                    onChange={setCommitteeDecision}
                    multiline
                    rows={4}
                  />
                  <SmallButton type="submit" variant="primary" isDisabled={!committeeOutcome || committeeDecision.trim().length === 0 || committeeDecisionMutation.isPending}>
                    Submit decision
                  </SmallButton>
                </form>
              )}
            </section>
          )}

          <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
            <h2 className="mb-2 text-sm font-bold">{t('caseView.complainant')}</h2>
            {c.complainant ? (
              <dl className="space-y-2">
                <div>
                  <dt className="text-ink-muted text-sm">{t('caseView.name')}</dt>
                  <dd className="break-words">{c.complainant.name ?? t('caseView.notGiven')}</dd>
                </div>
                {c.complainant.phone && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('caseView.phone')}</dt>
                    <dd>
                      <a href={`tel:${c.complainant.phone}`}>{c.complainant.phone}</a>
                    </dd>
                  </div>
                )}
                {c.complainant.email && (
                  <div>
                    <dt className="text-ink-muted text-sm">{t('caseView.email')}</dt>
                    <dd className="break-all">
                      <a href={`mailto:${c.complainant.email}`}>{c.complainant.email}</a>
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p>{t('caseView.anonymousBody')}</p>
            )}
            {c.complainant && (
              <p className="mt-3 text-sm font-semibold">{t('caseView.confidentialNote')}</p>
            )}
            <p className="text-ink-muted mt-3 text-sm">{t('caseView.viewAudited')}</p>
          </section>

          <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
            <h2 className="mb-3 text-sm font-bold">{t('caseView.investigatorEvidence')}</h2>
            {c.investigatorAttachments.length === 0 ? (
              <p className="text-ink-muted mb-4 text-sm">{t('caseView.investigatorEvidenceEmpty')}</p>
            ) : (
              <ul className="mb-4 space-y-2">
                {c.investigatorAttachments.map((file) => (
                  <li key={file.id} className="bg-surface-muted rounded-[var(--radius-control)] p-3">
                    <a
                      href={investigatorAttachmentUrl(c.id, file.id)}
                      download={file.name}
                      className="font-semibold break-words"
                    >
                      {file.name}
                    </a>
                    <p className="text-ink-muted mt-1 text-xs">
                      {formatFileSize(file.sizeBytes, i18n.language)} · {file.uploadedBy.name} ·{' '}
                      {formatDateTime(file.createdAt, i18n.language)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <FileUpload
              id="investigator-evidence"
              label={t('caseView.investigatorEvidenceLabel')}
              hint={t('caseView.investigatorEvidenceHint')}
              files={investigatorFiles}
              onChange={setInvestigatorFiles}
              accept=".pdf,.jpg,.jpeg,.png,.docx"
              maxFiles={5}
            />
            {addAttachments.isError && (
              <p role="alert" className="text-error mt-3 text-sm">{t('common.serverError')}</p>
            )}
            <SmallButton
              type="button"
              variant="primary"
              isDisabled={investigatorFiles.length === 0 || addAttachments.isPending}
              onPress={submitInvestigatorAttachments}
              className="mt-3"
            >
              {addAttachments.isPending ? t('common.loading') : t('caseView.investigatorEvidenceUpload')}
            </SmallButton>
          </section>

          <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
            <h2 className="mb-3 text-sm font-bold">{t('caseView.internalNotes')}</h2>
            <div className="mb-4">
              {c.internalNotes.length === 0 ? (
                <p className="text-ink-muted mb-4 text-sm">{t('caseView.internalNoteEmpty')}</p>
              ) : (
                <ol className="mb-4 space-y-3">
                  {c.internalNotes.map((entry) => (
                    <li key={entry.id} className="bg-surface-muted rounded-[var(--radius-control)] p-3">
                      <p className="text-sm whitespace-pre-wrap break-words">{entry.note}</p>
                      <p className="text-ink-muted mt-2 text-xs">
                        {entry.author.name} · {entry.author.role.charAt(0) + entry.author.role.slice(1).toLowerCase()} ·{' '}
                        {formatDateTime(entry.createdAt, i18n.language)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
              <form noValidate onSubmit={submitNote}>
                <TextField
                  id="internal-investigation-note"
                  label={t('caseView.internalNoteLabel')}
                  value={note}
                  onChange={setNote}
                  hint={t('caseView.internalNotePlaceholder')}
                  multiline
                  rows={4}
                  maxLength={5000}
                  error={noteError}
                />
                {addNote.isError && (
                  <p role="alert" className="text-error mb-3 text-sm">
                    {t('common.serverError')}
                  </p>
                )}
                <SmallButton type="submit" variant="primary" isDisabled={addNote.isPending}>
                  {addNote.isPending ? t('common.loading') : t('caseView.internalNoteAdd')}
                </SmallButton>
              </form>
            </div>
          </section>

          <section className="border-line-soft rounded-[var(--radius-card)] border bg-white p-3">
            <h2 className="mb-3 text-sm font-bold">{t('caseView.history')}</h2>
            <HistoryList entries={c.history} />
          </section>
        </div>
      </div>
    </>
  );
}
