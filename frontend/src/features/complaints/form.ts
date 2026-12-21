import type { TFunction } from 'i18next';
import {
  EVIDENCE_LIMITS,
  limitsText,
  type UploadLimits,
  type EvidenceOption,
  type IncidentStatus,
  type ReportKind,
  type SubmitComplaintRequest,
} from '@/api/complaints';
import { isOneOf } from '@/lib/guards';

type YesNo = 'yes' | 'no' | null;

/** Form state. Text fields hold what was typed; choices are null until made. */
export interface ComplaintForm {
  /** A complaint about a service (ቅሬታ), or a whistleblower tip (ጥቆማ). */
  kind: ReportKind;
  /** "Would you like to give more details?" Only 'yes' opens the optional questions. */
  wantsMore: YesNo;
  // 1.1 Basic information
  tipTypeIds: string[];
  otherSelected: boolean;
  otherTipType: string;
  workUnitId: string | null;
  /** YYYY-MM-DD from the date input, or empty. */
  occurredOn: string;
  incidentStatus: IncidentStatus | null;
  // 1.2 Details
  description: string;
  suspectNames: string;
  suspectWorkUnitId: string | null;
  estimatedLoss: string;
  harmToInstitution: boolean;
  harmToPeople: boolean;
  otherHarm: string;
  // 1.3 Evidence and witnesses
  evidence: EvidenceOption | null;
  evidenceNote: string;
  files: File[];
  hasWitnesses: YesNo;
  // 1.4 Earlier reporting and conflict of interest
  reportedElsewhere: YesNo;
  reportedElsewhereTo: string;
  hasConflictOfInterest: YesNo;
  // 1.5 The reporter
  /** Tips only: 'no' = in confidence, with name and phone. Unanswered means anonymous. */
  anonymous: YesNo;
  complainantName: string;
  complainantPhone: string;
  complainantEmail: string;
  declaredTruthful: boolean;
}

export const emptyForm = (kind: ReportKind): ComplaintForm => ({
  kind,
  wantsMore: null,
  tipTypeIds: [],
  otherSelected: false,
  otherTipType: '',
  workUnitId: null,
  occurredOn: '',
  incidentStatus: null,
  description: '',
  suspectNames: '',
  suspectWorkUnitId: null,
  estimatedLoss: '',
  harmToInstitution: false,
  harmToPeople: false,
  otherHarm: '',
  evidence: null,
  evidenceNote: '',
  files: [],
  hasWitnesses: null,
  reportedElsewhere: null,
  reportedElsewhereTo: '',
  hasConflictOfInterest: null,
  anonymous: null,
  complainantName: '',
  complainantPhone: '',
  complainantEmail: '',
  declaredTruthful: false,
});

/**
 * Field ids in the order they appear on the form; the error summary follows this order. They are
 * the API's field names, so its errors land on the right field.
 */
export const FIELD_ORDER = [
  'tipTypeIds',
  'otherTipType',
  'workUnitId',
  'occurredOn',
  'incidentStatus',
  'description',
  'suspectNames',
  'suspectWorkUnitId',
  'estimatedLossBirr',
  'otherHarm',
  'evidence',
  'evidenceNote',
  'files',
  'hasWitnesses',
  'reportedElsewhere',
  'reportedElsewhereTo',
  'hasConflictOfInterest',
  'isAnonymous',
  'complainantName',
  'complainantPhone',
  'complainantEmail',
  'declaredTruthful',
] as const;
export type FieldId = (typeof FIELD_ORDER)[number];
export type FormErrors = Partial<Record<FieldId, string>>;

/**
 * The form's pages. A complaint asks what it is about and how to reach the complainant; a tip
 * needs only what happened. Saying yes to "more details" adds the optional pages.
 */
export const STEP_FIELDS = {
  complaint: ['tipTypeIds', 'otherTipType', 'workUnitId', 'description'],
  complaintMore: ['occurredOn', 'files', 'reportedElsewhere', 'reportedElsewhereTo'],
  contact: ['complainantName', 'complainantPhone', 'complainantEmail'],
  tipDescribe: ['description'],
  tipDetails: [
    'tipTypeIds',
    'otherTipType',
    'workUnitId',
    'occurredOn',
    'incidentStatus',
    'suspectNames',
    'suspectWorkUnitId',
    'estimatedLossBirr',
    'otherHarm',
  ],
  tipEvidence: [
    'evidence',
    'evidenceNote',
    'files',
    'hasWitnesses',
    'reportedElsewhere',
    'reportedElsewhereTo',
    'hasConflictOfInterest',
  ],
  tipYou: ['isAnonymous', 'complainantName', 'complainantPhone', 'complainantEmail'],
  review: ['declaredTruthful'],
} as const satisfies Record<string, readonly FieldId[]>;
export type StepId = keyof typeof STEP_FIELDS;

/** The pages this form has now, in order. */
export function stepsFor(form: Pick<ComplaintForm, 'kind' | 'wantsMore'>): StepId[] {
  const more = form.wantsMore === 'yes';
  if (form.kind === 'COMPLAINT') {
    return ['complaint', ...(more ? (['complaintMore'] as const) : []), 'contact', 'review'];
  }
  return [
    'tipDescribe',
    ...(more ? (['tipDetails', 'tipEvidence', 'tipYou'] as const) : []),
    'review',
  ];
}

/** The errors that belong on one page. */
export function errorsOn(step: StepId, errors: FormErrors): FormErrors {
  const fields: readonly FieldId[] = STEP_FIELDS[step];
  return Object.fromEntries(Object.entries(errors).filter(([id]) => isOneOf(fields, id)));
}

/** The first page with an error, if any. */
export function firstStepWithErrors(steps: StepId[], errors: FormErrors): StepId | undefined {
  return steps.find((step) => Object.keys(errorsOn(step, errors)).length > 0);
}

export const LIMITS = {
  otherTipType: 200,
  description: 5000,
  suspectNames: 500,
  otherHarm: 300,
  evidenceNote: 1000,
  reportedElsewhereTo: 300,
};

/** Same rule as the API (backend/src/complaints/phone.ts). */
export const isEthiopianMobile = (value: string) =>
  /^(?:\+?251|0)?[79]\d{8}$/.test(value.replace(/[\s().-]/g, ''));

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** "1,250,000 ብር" -> "1250000"; null when it is not an amount (same rule as the API). */
export function birrAmount(value: string): string | null {
  const cleaned = value.replace(/ብር|birr|etb/giu, '').replace(/[\s,]/gu, '');
  return /^\d{1,12}(\.\d{1,2})?$/.test(cleaned) ? cleaned : null;
}

/** Today in Addis Ababa, as YYYY-MM-DD (the API uses the same calendar). */
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa' }).format(now);
}

const extensionOf = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();

/** The first problem with the chosen files, if any. The API checks the content again. */
export function fileProblem(
  files: File[],
  t: TFunction,
  limits: UploadLimits = EVIDENCE_LIMITS,
): string | undefined {
  const text = limitsText(limits);
  if (files.length > limits.files) return t('errors.filesTooMany', text);
  for (const file of files) {
    if (!isOneOf(limits.extensions, extensionOf(file.name)))
      return t('errors.fileType', { ...text, name: file.name });
    if (file.size === 0) return t('errors.fileEmpty', { name: file.name });
    if (file.size > limits.bytes) return t('errors.fileTooBig', { ...text, name: file.name });
  }
  return undefined;
}

const tooLong = (value: string, limit: number) => value.trim().length > limit;

/** Who the person is: needed for a complaint, and for a tip given in confidence. */
const givesIdentity = (form: ComplaintForm) =>
  form.kind === 'COMPLAINT' || (form.wantsMore === 'yes' && form.anonymous === 'no');

/** Files go with a complaint's extra details, or with a tip whose reporter has evidence. */
const sendsFiles = (form: ComplaintForm) =>
  form.wantsMore === 'yes' && (form.kind === 'COMPLAINT' || form.evidence === 'HAS_EVIDENCE');

/**
 * Every problem with the questions this form asks. A tip needs only its description and the
 * declaration; its other questions, once opened, are optional but must make sense.
 */
export function validate(
  form: ComplaintForm,
  t: TFunction,
  now = new Date(),
  limits: UploadLimits = EVIDENCE_LIMITS,
): FormErrors {
  const errors: FormErrors = {};
  const complaint = form.kind === 'COMPLAINT';
  const more = form.wantsMore === 'yes';

  const description = form.description.trim();
  if (!description) errors.description = t('errors.descriptionRequired');
  else if (description.length < 20 || description.length > LIMITS.description)
    errors.description = t('errors.descriptionLength');

  if (complaint || more) {
    if (complaint && form.tipTypeIds.length === 0 && !form.otherSelected)
      errors.tipTypeIds = t('errors.complaintTypes');
    if (form.otherSelected) {
      const other = form.otherTipType.trim();
      if (other.length < 2 || other.length > LIMITS.otherTipType)
        errors.otherTipType = t(complaint ? 'errors.otherComplaintType' : 'errors.otherTipType');
    }
    if (complaint && !form.workUnitId) errors.workUnitId = t('errors.complaintWorkUnit');
  }

  if (more) {
    if (form.occurredOn) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(form.occurredOn)) errors.occurredOn = t('errors.occurredOn');
      else if (form.occurredOn > today(now)) errors.occurredOn = t('errors.occurredOnFuture');
    }
    if (tooLong(form.suspectNames, LIMITS.suspectNames))
      errors.suspectNames = t('errors.suspectNames');
    if (form.estimatedLoss.trim() && birrAmount(form.estimatedLoss) === null)
      errors.estimatedLossBirr = t('errors.estimatedLoss');
    if (tooLong(form.otherHarm, LIMITS.otherHarm)) errors.otherHarm = t('errors.otherHarm');
    if (form.evidence !== 'NO_EVIDENCE' && tooLong(form.evidenceNote, LIMITS.evidenceNote))
      errors.evidenceNote = t('errors.evidenceNote');
    if (sendsFiles(form)) {
      const problem = fileProblem(form.files, t, limits);
      if (problem) errors.files = problem;
    }
    if (
      form.reportedElsewhere === 'yes' &&
      tooLong(form.reportedElsewhereTo, LIMITS.reportedElsewhereTo)
    )
      errors.reportedElsewhereTo = t('errors.reportedElsewhereTo');
  }

  if (givesIdentity(form)) {
    const name = form.complainantName.trim();
    if (name.length < 2 || name.length > 150) errors.complainantName = t('errors.complainantName');
    if (!isEthiopianMobile(form.complainantPhone))
      errors.complainantPhone = t('errors.complainantPhone');
    const email = form.complainantEmail.trim();
    if (email && !isEmail(email)) errors.complainantEmail = t('errors.complainantEmail');
  }
  if (!form.declaredTruthful) errors.declaredTruthful = t('errors.declaredTruthful');
  return errors;
}

const optional = (value: string) => value.trim() || undefined;
const answer = (value: YesNo) => (value === null ? undefined : value === 'yes');

/**
 * The API request for a valid form, and the files to send with it. Questions the person did not
 * open, or did not answer, are left out, so they are recorded as not answered.
 */
export function toRequest(
  form: ComplaintForm,
  language: string,
): { report: SubmitComplaintRequest; files: File[] } {
  const complaint = form.kind === 'COMPLAINT';
  const more = form.wantsMore === 'yes';
  const files = sendsFiles(form) ? form.files : [];
  const report: SubmitComplaintRequest = {
    kind: form.kind,
    description: form.description.trim(),
    declaredTruthful: true,
    preferredLanguage: language === 'am' ? 'am' : 'en',
  };
  if (complaint || more) {
    report.tipTypeIds = form.tipTypeIds;
    report.otherTipType = form.otherSelected ? optional(form.otherTipType) : undefined;
    report.workUnitId = form.workUnitId ?? undefined;
  }
  if (more) {
    report.occurredOn = form.occurredOn || undefined;
    report.reportedElsewhere = answer(form.reportedElsewhere);
    report.reportedElsewhereTo =
      form.reportedElsewhere === 'yes' ? optional(form.reportedElsewhereTo) : undefined;
    if (complaint) {
      if (files.length > 0) report.evidence = 'HAS_EVIDENCE';
    } else {
      report.incidentStatus = form.incidentStatus ?? undefined;
      report.suspectNames = optional(form.suspectNames);
      report.suspectWorkUnitId = form.suspectWorkUnitId ?? undefined;
      report.estimatedLossBirr = birrAmount(form.estimatedLoss) ?? undefined;
      report.harmToInstitution = form.harmToInstitution;
      report.harmToPeople = form.harmToPeople;
      report.otherHarm = optional(form.otherHarm);
      report.evidence = form.evidence ?? undefined;
      report.evidenceNote =
        form.evidence === 'NO_EVIDENCE' ? undefined : optional(form.evidenceNote);
      report.hasWitnesses = answer(form.hasWitnesses);
      report.hasConflictOfInterest = answer(form.hasConflictOfInterest);
    }
  }
  if (!complaint) report.isAnonymous = !givesIdentity(form);
  if (givesIdentity(form)) {
    report.complainantName = form.complainantName.trim();
    report.complainantPhone = form.complainantPhone.trim();
    report.complainantEmail = optional(form.complainantEmail);
  }
  return { report, files };
}

/** Maps API field errors onto form fields; "tipTypeIds.0" style keys go to their list. */
export function fromServerErrors(serverErrors: Record<string, string[]>): FormErrors {
  const errors: FormErrors = {};
  for (const [field, messages] of Object.entries(serverErrors)) {
    const id = field.split('.')[0];
    if (isOneOf(FIELD_ORDER, id) && messages[0] && !errors[id]) errors[id] = messages[0];
  }
  return errors;
}
